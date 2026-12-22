# Syntax and availability

These are version cues from the Swift 6.3 baseline, not a statement about the newest release. Check the project's actual compiler, language mode, SDK, deployment targets, and package versions. A newer compiler alone doesn't guarantee that an API is available. Keep the compatible form if support is uncertain.

| Task | Option to check | Version cue |
| --- | --- | --- |
| Initialize a value from branches | `if` / `switch` expressions | 5.9 |
| Replace overloads that differ only by arity | Parameter packs (`each T`), then iteration over a pack | 5.9 packs, 6.0 iteration |
| Track changes to model properties | `@Observable` | 5.9 |
| Observe transactional updates without polling | `Observations { ... }` as an `AsyncSequence` | 6.2 |
| Replace stringly typed `NotificationCenter` payloads | `MainActorMessage` / `AsyncMessage` | 6.2 |
| Run subprocesses and read output by line | Subprocess package and `AsyncBufferSequence.strings()` | 6.2+, check the package release |
| Parse strings | Swift Regex literals or `RegexBuilder` | 5.7 |
| Store a fixed-size buffer in a hot path | `InlineArray<N, T>` | 6.2 |
| Access contiguous storage | `.span`, `.bytes` (`RawSpan`), `OutputSpan` | 6.2 |
| Disambiguate a name shared by a module and a type | Module selector `Rocket::SaturnV` | 6.3 |
| Parse binary data with checked bounds and overflow | Swift Binary Parsing and `ParserSpan` | 6.2, check the package |
| Name tests in plain language | Raw identifiers: `` @Test func `fruits have a tropical climate`() `` | 6.2 |

For Swift Regex, compose Foundation parsers such as `.date(...)` and `.currency(...)` instead of hand-rolling locale-sensitive parsing. Make the locale explicit. Use `NegativeLookahead` to exclude a match or `Local` to prevent backtracking into a group.

## Beyond the baseline

The following suggestions target Swift 6.4. Don't use them on 6.3 or earlier. Confirm availability on the exact target before recommending one, including any feature flags or SDK requirements.

| Task | Candidate |
| --- | --- |
| Finish protected work during cancellation | Task cancellation shield (SE-0504) |
| Transform dictionary values using the key | `mapKeyedValues` |
| Express availability across Apple operating systems | `@available(anyAppleOS ...)` |
| Control warnings for one declaration | `@diagnose` |
| Express ownership or non-sendability explicitly | `weak let` or `~Sendable` |
| Access large values without repeated copies | `borrow` / `mutate` accessors |
| Keep unique storage or reuse a lookup | `UniqueArray`, `UniqueBox`, `Ref`, `MutableRef` |
| Check single resumption at compile time | `Continuation` |

For newer ownership and storage options, see [performance and memory](performance-and-memory.md#choose-a-change-that-addresses-that-cost). Check [concurrency](concurrency.md#callbacks-and-streams) when adapting one-shot callbacks.
