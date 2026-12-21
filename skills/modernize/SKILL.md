---
name: modernize
description: "Use when updating an old PR or branch or when asked to modernize. Check relevance before rebasing. For active conflicts use resolving-merge-conflicts."
---

# Modernize

Bring an old PR or branch up to date by updating the idea, not just the commits. A clean rebase does not prove the change still belongs.

## Guardrails

- Use a disposable worktree if the active checkout is dirty or in use.
- Modernizing authorizes a rebase and a `--force-with-lease` push against the recorded pre-rebase head SHA. It does not authorize merging, closing, retargeting, or posting PR comments.

## 1. Check for drift

Fetch the latest base and PR head, and record the pre-rebase head SHA. Read the PR's goal, its reviews, and the full diff. Then read the commits and PRs that landed on the base since the branch diverged, and answer:

- Was the problem already solved or replaced?
- Did the APIs, types, schemas, or module ownership it touches change?
- Was the touched code deleted, moved, or deliberately simplified?
- Would landing it restore old behavior or create a second way to do the same thing?

## 2. Choose one outcome before pushing

- **MODERNIZE:** The goal and the shape still fit. Rebase onto the fetched base and resolve conflicts so that both the PR's intent and the newer rules on the base hold. If a conflict exposes a design clash, reassess before continuing. Inspect `git range-diff` and the final diff, run focused checks for the touched area, then push with `--force-with-lease`.
- **REWORK:** The goal still holds, but a mechanical rebase would keep the wrong design. Describe the smallest rewrite and stop before pushing unless the user asked for the rework.
- **CLOSE:** The change is superseded, obsolete, or not worth the cost. Cite the evidence and stop. Do not close anything without the user's approval.

## Report

Lead with `MODERNIZE`, `REWORK`, or `CLOSE` and the reason. Then give the PR link, any base-branch changes that conflict with the idea, the rebase, push, and check results, and the decision still open or anything left unverified.
