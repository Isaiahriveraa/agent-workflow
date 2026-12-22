---
name: diagnose
description: "Use when the cause of a bug or slowdown is unclear. Reproduce the symptom, test explanations, and fix only when requested."
---

# Diagnosing Bugs

Start with the reported symptom. Reuse a failing test or a reliable reproduction if one exists. For a diagnosis-only request, report the evidence and remaining uncertainty; don't apply a fix. For a build, follow the existing [scope and approvals](../../AGENTS.md#pick-the-speed-before-coding).

## Phase 1 — Build a feedback loop

Find a repeatable check that fails on the user's exact symptom. A command that only confirms the process starts won't catch a wrong result.

### Ways to construct one — try them in roughly this order

1. **Failing test** at whatever seam reaches the bug — unit, integration, e2e.
2. **Curl / HTTP script** against a running dev server.
3. **CLI invocation** with a fixture input, diffing stdout against a known-good snapshot.
4. **Headless browser script** (Playwright / Puppeteer) — drives the UI, asserts on DOM/console/network.
5. **Replay a captured trace.** Save a real network request / payload / event log to disk; replay it through the code path in isolation.
6. **Throwaway harness.** Spin up a minimal subset of the system (one service, mocked deps) that exercises the bug code path with a single function call.
7. **Property / fuzz loop.** If the bug is "sometimes wrong output", run 1000 random inputs and look for the failure mode.
8. **Bisection harness.** If the bug appeared between two known states (commit, dataset, version), automate "boot at state X, check, repeat" so you can `git bisect run` it.
9. **Differential loop.** Run the same input through old-version vs new-version (or two configs) and diff outputs.
10. **HITL bash script.** Last resort. If a human must click, drive _them_ with `scripts/hitl-loop.template.sh` so the loop is still structured. Captured output feeds back to you.

### Tighten the loop

Treat the loop as a product. Once you have _a_ loop, **tighten** it:

- Can I make it faster? (Cache setup, skip unrelated init, narrow the test scope.)
- Can I make the signal sharper? (Assert on the specific symptom, not "didn't crash".)
- Can I make it more deterministic? (Pin time, seed RNG, isolate filesystem, freeze network.)

### Non-deterministic bugs

Record failures per attempt under repeatable conditions. Narrow the timing window or vary the load in an isolated environment. Check that stress still produces the same failure. Compare like runs before and after a change; one clean run isn't proof.

### When you genuinely cannot build a loop

Stop before claiming a cause or trying a fix. Report what you tried and the smallest missing piece of evidence, such as a redacted trace from the affected version. Request permission before adding production instrumentation.

### Completion criterion — a tight loop that goes red

Run the check. Record one rerunnable command, its inputs, and the relevant redacted output. Prefer a fast, unattended check. For a flaky bug, keep the conditions and failure count with the command. Code inspection can help build this check but doesn't replace it.

## Phase 2 — Reproduce + minimise

Run the loop. Watch it go red — the bug appears.

Confirm:

- [ ] The loop produces the failure mode the **user** described — not a different failure that happens to be nearby. Wrong bug = wrong fix.
- [ ] The failure is reproducible across multiple runs (or, for non-deterministic bugs, reproducible at a high enough rate to debug against).
- [ ] You have captured the exact symptom (error message, wrong output, slow timing) so later phases can verify the fix actually addresses it.

### Minimise

Remove one input, caller, or step at a time and rerun the check. Stop when the reproduction isolates the failure well enough to test the next prediction. Keep the original scenario for verification.

## Phase 3 — Hypothesise

Choose the next check by what it can rule out.

- **One explanation fits the evidence:** State its prediction and what would disprove it. Test that directly. Don't invent alternatives to fill a list.
- **Several explanations fit:** Rank them by the evidence. Start with the cheapest safe check that predicts different results for the leading causes.
- **The prediction fails:** Revisit the assumption it tested. If the result fits every explanation, it hasn't distinguished them. Choose a different check before trying a fix.

For example, a timeout that always fires at 10 seconds suggests a configured limit. Change only that limit in the reproduction. If the timeout stays at 10 seconds, look for another cause.

Share competing explanations when the user's knowledge could change the next check. Otherwise report the decisive observation, not the whole search.

### Attack the premise after repeated failed fixes

When two or more attempted fixes assume the same cause and fail the same feedback loop, stop before another fix. Write the shared assumption as one sentence. Design and run a probe whose result would differ if that assumption were false; use the existing repro where practical. Record the observation and whether the assumption survived. If it did not, return to Phase 3 with hypotheses that explain the new evidence. If it did, investigate the next causal step rather than treating confirmation as proof of the whole diagnosis.

For example, repeated UI-state fixes may assume duplicate records come from duplicate browser requests. Count requests and resulting writes for one concrete action before changing UI state again. Keep the distinguishing probe rerunnable; do not replace it with a persuasive explanation.

Adapted from pstack's [Attack the Premise](https://github.com/cursor/plugins/blob/main/pstack/skills/principle-attack-the-premise/SKILL.md).

## Phase 4 — Instrument

Use existing evidence first. Add instrumentation only if it can distinguish the predictions from Phase 3. **Change one variable at a time.**

Tool preference:

1. **Debugger / REPL inspection** if the env supports it. One breakpoint beats ten logs.
2. **Targeted logs** at the boundaries that distinguish hypotheses.
3. Never "log everything and grep".

**Tag every debug log** with a unique prefix, e.g. `[DEBUG-a4f2]`. Cleanup at the end becomes a single grep. Untagged logs survive; tagged logs die.

**Perf branch.** For performance regressions, logs are usually wrong. Instead: establish a baseline measurement (timing harness, `performance.now()`, profiler, query plan), then bisect. Measure first, fix second.

## Phase 5 — Fix + regression test

Proceed only for an authorized fix supported by the reproduction and probe. Use [TDD](../tdd/SKILL.md) to turn the reproduction into a failing regression test before the fix.

A correct seam is one where the test exercises the **real bug pattern** as it occurs at the call site. If the only available seam is too shallow (single-caller test when the bug needs multiple callers, unit test that can't replicate the chain that triggered the bug), a regression test there gives false confidence.

If no test can exercise the real failure, stop and report the coverage gap with the reproduction. Don't substitute a passing test for an unrelated path.

After the regression test passes, rerun the original, unminimised scenario. If the symptom persists, return to Phase 3.

## Phase 6 — Cleanup + post-mortem

Required before declaring done:

- [ ] Original repro no longer reproduces (re-run the Phase 1 loop)
- [ ] Regression test passes through the boundary that exposed the failure
- [ ] Temporary `[DEBUG-...]` instrumentation is gone (`grep` the prefix)
- [ ] Any leftover diagnostic files are identified for [authorized cleanup](../../AGENTS.md#safety-and-evidence-in-every-mode)
- [ ] The report names the cause, the evidence for it, and any limits on verification

**Then ask: what would have prevented this bug?** If the answer involves architectural change (no good test seam, tangled callers, hidden coupling) hand off to the `improve` skill (the codebase survey that produces implementation plans) with the specifics. Make the recommendation **after** the fix is in, not before — you have more information now than when you started.

## Secrets redaction

Anything you reproduce in this skill — repro scripts, logs, traces, HAR files, test fixtures — may contain secrets: tokens, API keys, passwords, connection strings, credentials in URLs, cookies, session ids. Before any of it is committed, pasted into a ticket, or shown to the user, scrub it:

- Never copy a real secret value into a comment, a finding, or a test.
- Replace values with placeholders like `sk-…`, `<token>`, `<password>`, `Bearer <redacted>`, or `user:****@host`.
- If a secret is already committed or exposed, do not just delete it from the copy — flag it for rotation, because it is compromised.
