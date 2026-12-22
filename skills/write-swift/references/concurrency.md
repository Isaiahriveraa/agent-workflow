# Concurrency and shared state

## Check isolation before changing code

Check the target's Swift language mode, default actor isolation, and enabled concurrency features. In particular, the Swift 6.2 model below assumes `NonisolatedNonsendingByDefault`, enabled by Approachable Concurrency. Don't infer those settings from the installed compiler alone. For a language-mode change, also read [migration](migration.md).

For an app or UI module, check which declarations infer `@MainActor` from default isolation (`swiftSettings: [.defaultIsolation(MainActor.self)]` in a supporting package). A general-purpose library shouldn't require clients to use the main actor by default. Preserve the project's settings unless changing them is part of the work.

## Decide what needs to run concurrently

1. Start with synchronous, isolated state changes. A UI update may need to finish in the current frame.
2. Use `async`/`await` to wait for network or disk work. An API like `URLSession.data(from:)` can handle the work on your behalf.
3. Profile CPU work with Instruments (Time Profiler, hangs). First see whether the synchronous code can do less work. If it still blocks the main actor, consider `@concurrent` on a supported toolchain.
4. Use an actor when shared mutable state needs its own isolation. Keep ordered operations together rather than scheduling a separate task per step.

With the Swift 6.2 feature above, a `nonisolated` async function can stay on the caller's actor. Don't apply this rule on Swift 6.1 or earlier, or when the feature is off. Adding `async` alone isn't a way to offload CPU work. `@concurrent` explicitly switches to the concurrent executor. A `nonisolated` type (Swift 6.1+) opts out of inferred global-actor isolation.

```swift
nonisolated struct PhotoProcessor {          // decoupled from the main actor
  @concurrent                                // guaranteed to run in the background
  func process(_ data: Data) async -> ProcessedPhoto {
    async let sticker = extractSticker(data)  // two independent jobs, in parallel
    async let colors  = extractColors(data)
    return await ProcessedPhoto(sticker: sticker, colors: colors)
  }
}
```

Task allocation and scheduling have a cost. Don't spawn a task just to read a `UserDefaults` value.

## Actor reentrancy

Actor isolation protects synchronous access, not an entire operation across suspension points. At every `await`, leave state consistent and recheck any assumptions that may have changed on resumption. Never hold a lock across suspension or rely on thread-local storage afterward. Don't block a task with `DispatchSemaphore` or `NSCondition` to wait for async work.

For example, two tasks can both miss a cache, await a download, then overwrite each other. Deduplicate in-flight work or recheck the cache after the download. Put related state mutations in a synchronous actor method. Actors don't guarantee FIFO execution. If order matters, sequence work in one task or use an `AsyncStream` with an ordered producer.

## Sendable and sharing data

`Sendable` promises that a value can safely cross isolation domains. Value types can qualify when their storage does. Check the rules for public types before relying on inference: a public conformance is a client guarantee. Actors and main-actor-isolated classes have isolation protecting their state.

A model used in one isolation domain need not claim `Sendable`. A non-`Sendable` object can sometimes transfer to another domain when the compiler can prove the sender stops using it. Finish mutations before the handoff. Check the captures of `@Sendable` closures as well as the parameters.

For a data-race diagnostic, try these in order:

1. Avoid sharing. Move state into the operation so each job owns its instance.
2. Pass a `Sendable` value rather than a mutable reference.
3. Isolate the state to the main actor or an actor of its own.
4. If synchronous access is necessary, consider `Mutex` or `Atomic` from `Synchronization`, stored in a `let` property. Use `@unchecked Sendable` only when you can show how every access is synchronized.

For global or static state, prefer immutable, safe `let` values, then actor isolation or a lock. Thread-safe lazy initialization does not protect later mutations. `nonisolated(unsafe)` is a last resort, not a warning fix.

For older delegates, express a known main-actor requirement in a protocol you control. `MainActor.assumeIsolated` checks an existing execution guarantee; it does **not** hop to the main actor and can trap. Use `@preconcurrency` conformances only with a justified runtime guarantee. A temporary `@preconcurrency import` for an unmigrated module needs rechecking when the dependency changes.

## Structured concurrency

Prefer children scoped to their parent. They finish before the scope exits and participate in cancellation, priority, and task-local propagation.

- `async let` for a fixed number of independent jobs.
- `withTaskGroup` for a dynamic number. Iterate the group as an `AsyncSequence` to consume results as they arrive. For a long input, start a bounded number of children and replace each as it finishes.
- `withDiscardingTaskGroup` when results aren't needed. Completed children release resources promptly. `withThrowingDiscardingTaskGroup` cancels siblings on a thrown error.
- `Task { }` when work outlives the synchronous callback that starts it. It can inherit the surrounding actor and priority, but its owner must manage cancellation.
- `Task.detached` only for deliberately independent work. Don't rely on inherited actor isolation, priority, or task-local values. Prefer a group inside one root over repeatedly detaching tasks.

Cancellation is cooperative. Check `Task.isCancelled` or `try Task.checkCancellation()` before expensive work and during long synchronous operations. For suspended work, consider `withTaskCancellationHandler`. Its handler can run concurrently with the body; synchronize shared access without assuming actor scheduling order.

Use optional `@TaskLocal` values for a request ID or trace span, with a sensible unbound default.

## Callbacks and streams

For a one-shot callback, use `withCheckedContinuation` or `withCheckedThrowingContinuation`. Resume exactly once on every path: a missing resume hangs the caller, and a double resume can trap. Clear a stored continuation when resuming and protect competing completion paths. Check toolchain support before considering the newer `Continuation` type.

For repeated events, adapt the source with `AsyncStream` or `AsyncThrowingStream`. Set up the source in the builder, `yield` from the callback, and release resources in `onTermination`. Consume an `AsyncSequence` with `for await` or `for try await`.

## Concurrency in SwiftUI

Check the SDK's isolation annotations. A `View` and its `@State` can be main-actor isolated while callbacks or requirements such as `visualEffect`, `Shape.path(in:)`, `Layout`, and `onGeometryChange` run outside that isolation. Check for `@Sendable`. Capture the specific value rather than sending the view or its state across the boundary.

```swift
.visualEffect { [pulse] effect, proxy in    // copy the Bool, don't capture self
  effect.blur(radius: pulse ? 2 : 0)
}
```

Apply time-sensitive state changes, including `withAnimation`, in the synchronous action callback. Start a task only for the longer work. Have it publish the result through an isolated state change so the view can react and the async logic can be tested without SwiftUI.
