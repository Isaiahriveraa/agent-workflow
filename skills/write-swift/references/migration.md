# Migrating a target to Swift 6

A compiler upgrade and a language-mode change are separate decisions. Check the compiler, the language mode of each target, and which configurations CI builds. For shared state, isolation, or sendability warnings, read [concurrency](concurrency.md) before proposing a fix.

1. Build with the new compiler in the existing Swift 5 language mode. Record any failures before changing concurrency settings.
2. Work one target at a time. Start with the UI or app target when the SDK already supplies main-actor annotations. Check whether Approachable Concurrency and main-actor default isolation fit that target. Don't carry app defaults into a general-purpose library.
3. Enable complete concurrency checking for that target in Swift 5 mode. Group warnings by cause: one mutable global, a missing isolation boundary, or a public value type crossing tasks can generate many diagnostics.
4. Fix the underlying causes and rerun the build and relevant tests. Don't silence diagnostics with an unsafe conformance. Keep unrelated refactoring separate.
5. Switch that target to Swift 6 language mode. Verify its callers and tests before repeating the process for the next target.

If migration stalls, distinguish fixes that already work in the original mode from changes that require the new mode. Report the remaining blocker rather than claiming the target migrated. Xcode's migration tools and the [Swift migration guide](https://www.swift.org/migration/) can help interpret diagnostics.
