# Performance, lifetime, and interop

## Measure before optimizing

Start with the algorithm. Repeated `Array.remove(at:)` calls can turn a linear pass into O(n²) work; `removeAll(where:)` removes matches in one pass. Check the cost of repeatedly slicing `Data` when consuming bytes. Prefer `popFirst()` when the collection supports efficient front removal. A chain of eager `map`, `flatMap`, and `filter` calls may allocate intermediate arrays. In a measured hot loop, size the result once and write into it.

Profile a representative test with Instruments' Time Profiler and Allocations. Use the same input after each change. Identify which cost dominates:

| Cost | What to inspect |
| --- | --- |
| Calls | Argument copies, dynamic dispatch, call frames, missed specialization or inlining |
| Memory layout | Inline versus indirect storage, dynamically sized values |
| Allocation | Stack or heap storage, transient arrays, allocation count and contention |
| Copies | `platform_memmove`, `swift_retain` and `swift_release`, nested value copies |
| Exclusivity | `swift_beginAccess` in repeated mutations of class storage |

## Choose a change that addresses that cost

- `final` on classes that don't support subclassing can enable direct calls and inlining. Whole-module optimization can also enable specialization. A class constraint (`T: AnyObject`) gives the compiler a known representation when that constraint is valid.
- Structs store their fields inline. Copying a struct with several reference fields can retain each one. For large, frequently copied values, consider [copy-on-write](values-and-errors.md#copies-that-share-storage). If exclusivity checks dominate instead, moving fields out of a nested class into the parent struct may help.
- An `any P` existential typically has a three-word inline buffer; larger values may require indirect allocation. Compare homogeneous `[MyModel]` storage with `[any Model]` when runtime variation isn't needed.
- For fixed-size storage, `InlineArray<N, T>` (Swift 6.2) stores elements inline with the size in the type. Consider the cost of copying a large inline value before choosing it.
- `Span`, `RawSpan`, and `OutputSpan` (Swift 6.2) give scoped access to contiguous storage. The compiler ties their lifetime to the container. Prefer them over `withUnsafeBufferPointer` when available and appropriate.
- Check toolchain support before using `@inline(always)` or `@specialized(where T == ...)` (SE-0460). The Swift 6.3 examples assume a measured benefit. Check [version support](syntax.md#beyond-the-baseline) before using newer accessors or unique storage.
- Async functions retain state across suspension points and split into partial functions. Don't make a synchronous operation `async` without a reason. Batch work in `loadArticles` or `updateUI` rather than hopping to and from the main actor per element.

## ARC and object lifetime

- An object's guaranteed lifetime can end at its last use, before the closing brace. Don't depend on the exact timing of `deinit`. Keep its effects local; use `defer` at the call site for work that must happen in sequence.
- Break a cycle by moving shared state into a third value or by changing ownership so only one side needs a strong reference. When a non-owning link is appropriate, choose `weak` if absence is valid and `unowned` only with a proven lifetime guarantee.
- Reading a weak reference after the last strong use can return `nil`. Silently ignoring that case can lose required work. Keep an owner alive explicitly where the operation requires it. Prefer a clear ownership contract to spreading `withExtendedLifetime` through callers.
- Xcode's Optimize Object Lifetimes setting can expose reliance on accidental lifetime extensions.

## Unsafe code and interop

Unsafe APIs cannot fully validate their preconditions. Violations may cause undefined behavior rather than a reliable trap. Prefer safe APIs, including `Span` on a supporting toolchain.

For required pointer access, keep the unsafe region small. Carry bounds with buffer pointers, never let a borrowed pointer escape the closure that vends it, and run Address Sanitizer. Check strict memory safety settings for security-critical modules. Verify support before using `@diagnose` for a specific declaration.

Adopt Swift incrementally at C, Objective-C, or C++ boundaries. Check how the imported types represent ownership: C++ values, containers, and move-only types can appear as values, collections, and `~Copyable` types. For a Swift function exposed to C, check support for `@c` and, when the declaration already exists in a header, `@implementation`.
