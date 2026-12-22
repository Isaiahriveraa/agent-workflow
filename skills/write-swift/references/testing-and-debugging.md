# Testing and debugging

## Swift Testing and XCTest

Prefer Swift Testing for new tests on supported targets. Keep XCTest for UI automation (`XCUIApplication`), performance metrics (`XCTMetric`), Objective-C tests, and tests that catch Objective-C exceptions. The frameworks can coexist in one target; migrate incrementally.

- `@Test` works with global, static, and instance functions, including `async`, throwing, and global-actor-isolated tests.
- `#expect(...)` records a failure and can show the values of subexpressions. Use ordinary expressions like `#expect(a == b)` or `#expect(list.isEmpty)`.
- `try #require(...)` stops the test when a prerequisite fails. It can also unwrap an optional. Choose this per expectation rather than setting `continueAfterFailure = false` globally.
- Prefer a `struct` suite with setup in `init`. Tests get fresh instances. Nest suites to group behavior. Use a `class` or `actor` when teardown needs `deinit`.
- Use `@Test(arguments: [...])` for independently rerunnable cases with the failing input identified. Two argument collections produce a cross product. Use `zip()` for matched pairs.
- Tests normally run in parallel without guaranteed order. Isolate shared state before using `.serialized`. Use `.timeLimit`, `.tags(...)`, `.bug(url)`, and `.enabled(if:)` to express constraints. Use `@available` for platform availability.
- `withKnownIssue { }` keeps an acknowledged external failure running and flags when it no longer occurs. `.disabled("reason")` still compiles a test but doesn't run it. Neither is a way to hide a regression.
- Use `confirmation` for callbacks expected a given number of times, or `withCheckedContinuation` for a one-shot callback with no async alternative. Check [callback lifetime](concurrency.md#callbacks-and-streams) when completion can race with cancellation.
- Exit tests such as `#expect(processExitsWith: .failure) { ... }` exercise `precondition` or `fatalError` in a child process. Check platform support (macOS, Linux, FreeBSD, Windows).

For test helpers shared across frameworks, check Xcode support for Swift Testing interoperability (ST-0021). Prefer complete or strict checking so cross-framework calls such as `XCTFail` are diagnosed and can be replaced with `Issue.record` where needed.

## Logging and debugging

On supported platforms, use `Logger` from `os` rather than `print`. Give each logger a subsystem and category. Use a non-sensitive correlation ID to follow one request or task through a device log. Filter by subsystem in Console or collect a bounded window with `log collect --device --start ...`.

- Treat data as private. Don't log secrets. Non-numeric interpolations generally default to redaction; don't assume that protects numbers. Use `privacy: .public` only for genuinely public values. `.private(mask: .hash)` can support correlation without displaying a raw value.
- Choose a level by persistence and purpose: `debug` for development, `info` or `notice` for ordinary events, `error` or `fault` for failures worth retaining. Use `format:` and `align:` for readable output.
- LLDB can step through `await`. `swift task info` shows task priority and children. Named tasks are easier to trace in the debugger and Instruments' Swift Concurrency template.
