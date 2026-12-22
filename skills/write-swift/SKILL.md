---
name: write-swift
description: "Use when writing, reviewing, or migrating Swift. Check the target's toolchain and load only the guidance relevant to the change."
---

# Write Swift

For a bare invocation with no task or question, reply only: “I'm ready to help you write modern Swift, the way the language wants to be written.”

## Check the target first

Run `swift --version` in the project environment. Check the target's language mode, build settings, deployment target, and CI toolchain. A compiler upgrade doesn't switch a target to Swift 6 mode.

The examples use a Swift 6.3 baseline. Before recommending version-sensitive syntax, check support in the actual target, including enabled features and SDK availability. If you can't verify support, state the uncertainty and prefer the compatible form. Don't change build settings to make an example fit.

## Quick reference

- Prefer `let`, `struct`, and `enum`. Use a class when identity, shared ownership, inheritance, or resource lifetime matters. Check whether a copy shares mutable storage.
- Model mutually exclusive states with an enum. Throw recoverable errors with enough context for the caller to act.
- Start with concrete types. Use `some P` to preserve type relationships and `any P` for runtime variation. Read the API at its call site.
- Keep simple work synchronous. Use `async` for waiting, isolate shared mutable state, and check isolation settings before assuming where code runs.
- Prefer safe collections and APIs. Measure the bottleneck before changing storage or adding concurrency.

## Open only the relevant guides

For a simple value change, the defaults above may be enough. Follow more than one route when the problem crosses topics. For example, a Swift 6 migration involving shared state needs **both migration and concurrency** before choosing a fix.

| When the task involves | Read |
| --- | --- |
| Copies, ownership, errors, or optionals | [Values and errors](references/values-and-errors.md) |
| Actors, Sendable, tasks, cancellation, callbacks, or SwiftUI isolation | [Concurrency](references/concurrency.md) |
| Protocols, generics, naming, access control, wrappers, or macros | [API design](references/api-design.md) |
| Profiling, ARC, buffers, unsafe code, or C/C++ interop | [Performance and memory](references/performance-and-memory.md) |
| Swift Testing, XCTest, logging, or LLDB | [Testing and debugging](references/testing-and-debugging.md) |
| Modern syntax or feature availability | [Syntax by version](references/syntax.md) |
| Moving a target to Swift 6 | [Migration](references/migration.md) |

Verify changes with the affected target's build and relevant tests. Report what you couldn't check on the available toolchain.
