# Fixes and Cleanup

Read only in the original harness when Step 8 applies. Not run with `--review-only`. Shared approval, communication and ownership rules live in `../SKILL.md`. Include them in every editor's context.

### Step 8: Apply Accepted Findings

Run one editor at a time, defects first. Where the main agent owns implementation files, the editor returns exact changes and the main agent applies them.

#### 1. Fix defects

Only with `--fix` or the user's approval. Get approval for each behavior change first and include it in the prompt. Spawn the `fixer` subagent, whose instructions live in `~/.agents/agents/fixer.md`. If the runtime cannot resolve it by name, spawn a generic subagent with that file's content as its prompt and the same block:

```text
Findings (verified and weakened):
{adjudicated findings with adjudicator evidence}

Approved behavior changes:
{each approved change}

Task acceptance criteria:
{acceptance criteria}

Relevant repository rules:
{repository rules}

Baseline output:
{current baseline output}
```

#### 2. Apply cleanup

Runs by default in a full review that permits edits. Skip it only with `--no-revise`, or when there are no verified `Kind: DESIGN` findings from any reviewer.

The reviewers already supply the before/after, so there is no second proposal round. The main model decides:

1. **Check each remedy** against the actual code, its callers and the [codebase design](../../codebase-design/SKILL.md) principles. Look for missed callers, moved complexity and unsupported claims that behavior stays the same.
2. **Accept, decline or ask.** Decline weak findings with a reason. Ask the user when a remedy changes behavior, its effect is uncertain, or it goes beyond the approved scope.
3. **Handle test findings** with [test cleanup](../../../references/test-cleanup.md). When the user authorized automatic cleanup for this scope, accept them without per-test proposals or approval. Without that authorization, leave proposed test deletions intact and report them as pending. Parent acceptance cannot replace the user's approval.

Spawn the `cleanup-editor` subagent, whose instructions live in `~/.agents/agents/cleanup-editor.md`, with only the accepted findings. If the runtime cannot resolve it by name, spawn a generic subagent with that file's content as its prompt. If no subagent is available, report cleanup as blocked rather than calling your own edits independent work.

```text
Accepted findings:
{findings with evidence and before/after}

Diff scope and acceptance criteria:
{resolved scope and acceptance criteria}

Authorized test deletions:
{scope the user authorized, or none}

Files you may not edit:
{protected paths, or none}

Relevant repository rules:
{repository rules}

Baseline output:
{current baseline output}
```

#### 3. Check the result

1. Read the actual edits and affected callers and tests. Confirm they match what was accepted.
2. Run each new or updated regression test, then the relevant compiler, type, format and lint checks.
3. Regenerate the patch against the original review base.
4. Spawn one fresh blind adversarial reviewer on only the applied edits. Provide the repository rules and evidence requirements, not the editor's reasoning. Ask it to check that behavior is preserved and that removed tests left no gap. If independent dispatch is unavailable, report validation as blocked, not passed.
5. Send any new finding through the adjudicator.

Allow a second pass only for a new verified Critical or Important issue caused by these edits. Then stop and report what remains.
