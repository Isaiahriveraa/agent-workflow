# Full pipeline

Use when the user asks for the full pipeline, or asks to clean, review and commit in one request. It edits code. Otherwise use the read-only [review gate](review-gate.md).

**Agents that only read run together. Agents that edit run one at a time.** After every edit, regenerate the patch so the next step sees current code.

```text
1. Baseline and triage     main session
2. Cleanup scan            together:  reviewer-simplicity, reviewer-clarity, reviewer-tests, reviewer-design
3. Accept or decline       main session
4. Apply cleanup           alone:     cleanup-editor
5. Try to break it         alone:     hardener
6. Bug review              together:  reviewer-behavioral, reviewer-contract, security-reviewer, specialists
7. Check the findings      alone:     adjudicator
8. Fix                     alone:     fixer
9. Recheck the edits       alone:     one fresh reviewer
10. Plan, check, commit    main session, then commit-pr-reviewer
```

## Pick the steps

Name the steps you will run and skip before starting. Honor explicit skips.

| Change | Steps |
| --- | --- |
| Docs or formatting only | 1, 10 |
| Small local logic change | 1, 2 with `reviewer-simplicity`, 3, 4, 6 with `reviewer-behavioral` plus any triggered specialist, including `security-reviewer`, 7, 8, 9, 10 |
| Larger, shared or risky change | All. Pick cleanup reviewers with [code-judgment's table](../../code-judgment/SKILL.md#2-pick-the-questions-this-diff-needs) and bug reviewers with [code-review's triage](../../code-review/references/triage.md) |

Skip any step with no input: 4 when nothing was accepted, 7 when there are no findings, 8 when none were verified, 9 when a reviewer has already seen every edit.

## Run it

**1. Baseline and triage.** Confirm the intended files and leave unrelated user changes alone. Use the `modified` scope in [review setup](../../code-review/references/setup.md), which covers tracked files only, and list untracked files separately for every agent. Save a copy of the starting diff in the session's temporary folder so the user can compare. Stop and report if checks already fail. Choose bug reviewers with [triage](../../code-review/references/triage.md).

**2-4. Clean.** Follow [code-judgment](../../code-judgment/SKILL.md).

**5. Harden.** Follow [hardening](../../code-review/references/hardening.md) when executable logic changed and tests can exercise it.

**6-7. Review.** Follow [review process](../../code-review/references/review-process.md). Do not rerun the four cleanup reviewers: step 2 covered them.

**8. Fix.** Show the user the verified findings, most serious first. A bug fix changes behavior, so wait for approval of each behavior change unless they already approved it. Then follow [fixes](../../code-review/references/complexity-revision.md#1-fix-defects).

**9. Recheck.** Give one fresh `reviewer-behavioral` only the edits no reviewer has seen, without the reasons for them. If it finds a new Critical or Important problem, allow one more fix and recheck. Then stop and report what remains.

**10. Commit.** Rerun the checks, then return to [step 2 of the commit workflow](../SKILL.md#workflow). Never commit with an unresolved Critical or Important finding unless the user accepts it by name.

## Models

Set the model and effort on each dispatch from the [agent models table](../../orchestration/references/routing.md#review-and-cleanup-agent-models).

## Approval

Asking for the full pipeline authorizes the agents and behavior-preserving cleanup in the named scope. Test deletions, behavior changes, push and PR creation each keep their own approval. Commit only if the request included it.
