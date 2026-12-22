---
name: commit-review
description: "Use when committing agent-produced work that still needs an independent check. Same grouping as commit, plus a reviewer."
---

# Atomic Commit (reviewed)

Confirm the [issue](../issues/SKILL.md) for maintained work. After grouping approval and staging, run `node ~/.agents/scripts/agent-check.cjs staged` when available. Findings are advisory, not permission to change an approved group.

Same grouping as `commit`, plus an independent check, because no human has read
this work yet. The rules live in `../commit/references/`. This skill adds the
gates.

## Workflow

1. **Review gate (optional, advisory).** Follow the [read-only gate](references/review-gate.md) for the intended commit scope. If the proposal later changes scope, reassess only affected coverage. Advisory findings do not replace the required grouping check or grant permission to commit.
2. **Inspect and plan, read-only.** Inspect the full tree as in `commit`. Build
   the responsibility inventory and the plan using
   `../commit/references/grouping.md` and `../commit/references/messages.md`.
   Don't touch the index yet.
3. **Write the proposal** in the shape of `references/proposal.md`.
4. **Grouping check.** Confirm the user authorized this commit. A reviewer PASS cannot replace that permission. If independent review is unavailable or unauthorized, stop before staging and report the missing check. Otherwise send the proposal to `commit-pr-reviewer`. On
   REVISE, fix the plan and resend. Stage nothing until it says PASS on
   the exact plan.
5. **Execute.** For each commit: stage only its files or hunks, verify
   `git diff --cached` matches the approved story, then commit with the approved
   message. If grouping, files, messages, or the tree change unexpectedly, stop and reassess the affected scope and permissions before repeating steps 2–4.
6. **Report** commits (`<sha> <message>`), the reviewer verdict, whether the
   review gate ran or was skipped and why, and what's left.

## Never

Everything in `commit`'s Never list, plus: never stage or commit before PASS on
the exact plan.

## Load only when needed

- `references/review-gate.md`: running the advisory code-review gate.
- `references/proposal.md`: the exact proposal format the reviewer checks.
- `../commit/references/edge-cases.md`: a pre-staged index, untracked files,
  amending, or changes that belong on separate branches.
