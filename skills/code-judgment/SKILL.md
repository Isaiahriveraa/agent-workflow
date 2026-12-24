---
name: code-judgment
description: "Use when cleaning a diff before review. Removes dead code and tightens names without changing behavior."
---

# Code Judgment

Make the diff smaller and easier to read without changing what it does. Focused reviewers find problems, you decide which to accept, and one editor applies them. Finish before `code-review` starts, because every edit makes an earlier review stale.

Default scope is the current branch against the default branch. Accept `code-review`'s scope words (`working`, `staged`, `modified`, `commit`, a hash, `A..B`) to narrow it. Exclude unrelated user changes and generated or vendored files.

## 1. Check the baseline

Run the repo's checks. If they fail before any edit, report that first. Prepare the patch with [review setup](../code-review/references/setup.md). It covers tracked files only, so list relevant untracked files separately.

## 2. Pick the questions this diff needs

| Agent | Its one question | Run it when |
| --- | --- | --- |
| `reviewer-simplicity` | What can be deleted? | Any production code changed |
| `reviewer-clarity` | Can a newcomer follow it? | New names, comments, messages or branching logic |
| `reviewer-tests` | Does each test protect something unique? | Tests were added or changed |
| `reviewer-design` | Is each decision in the right module? | A new module, new abstraction or shared interface, or logic moved between modules |

A small local change usually needs only the first. A docs-only change needs none.

## 3. Scan in parallel

Start the chosen agents in one message, each with the patch path, changed-file list, untracked files and relevant repository rules. Do not share your reasoning or another agent's findings. They only read, so they cannot collide.

Set the model and effort for these agents and `cleanup-editor` from the [agent models table](../orchestration/references/routing.md#review-and-cleanup-agent-models).

Follow [delegation authority](../../AGENTS.md#pick-the-speed-before-coding). If agents are unavailable or not authorized, answer the same questions yourself, one at a time, using each chosen reviewer's file in `~/.agents/agents/` as the checklist. Label the result “self-review, not independent”.

## 4. Decide what to accept

Findings are suggestions. Open the cited code and check each one, especially those from the smaller model. Then:

- **Same code, two findings:** a deletion beats a rename. If simplicity and design disagree, choose the version where the likely next change touches fewer files. If it is close, keep the current code.
- **Changes what a user or caller observes:** ask the user first. This includes errors and messages.
- **Crosses modules:** compare the two designs in the finding against the callers before accepting. Ask the user if it goes beyond the approved scope.
- **Deletes a test:** apply [test cleanup](../../references/test-cleanup.md). With automatic cleanup authorized for this scope, proceed without per-test proposals or approval. Without that authorization, leave proposed test deletions intact and ask the user. Parent acceptance cannot replace that approval.
- **Bugs:** pass them to `code-review`. Do not fix them here.

If nothing is worth accepting, say “nothing to simplify” and stop.

## 5. Apply with one editor

Send the accepted findings to `cleanup-editor` with the scope, baseline output, authorized test deletions and any files it may not edit. For a few trivial edits, or when delegation is unavailable, make them yourself under the same rules in [its instructions](../../agents/cleanup-editor.md). Never run two editors at once.

Read the resulting diff yourself and rerun the checks. Its summary is not evidence.

## Report

- **Applied:** what changed, where and why
- **Declined or pending:** the finding and the reason
- **Tests:** Keep / Rewrite / Delete with coverage evidence, when tests changed
- **Checks:** results before and after, and the change in line count
- **Agents:** which ran, and which were skipped and why
