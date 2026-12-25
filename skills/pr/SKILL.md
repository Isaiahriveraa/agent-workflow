---
name: pr
description: "Use when opening or stacking a pull request. Writes the description and chooses one PR, a stack, or worktrees."
---

# Pull requests

Before publishing maintained work, verify the [issue](../issues/SKILL.md). Reuse an existing PR when appropriate. Link with `Refs #<n>` unless closure on merge is authorized. Follow [ship](../ship/SKILL.md) steps 3–4 for outcomes without restarting delivery. Every runbook below ends with [Sync tracking](#sync-tracking); the PR is not reported as done until it has run.

Inspect the diff and propose one review decision per PR. For dependent PRs, the [stack procedure](#stack-procedure) is mandatory, even when branches already exist.

---

## Writing PR titles and descriptions

Before drafting or rewriting a PR title or description, read and apply the
[writing skill](../writing/SKILL.md). This applies to previews, new PRs, and edits
to existing PRs. Keep the template below, but write for a reviewer who missed
the discussion: say what changes, explain why with a concrete example when it
helps, and distinguish checks that ran from checks still pending.

Write a title that says what the change does for someone, not how it was built.
For example, write `perf(server): cut websocket frames by 70% with compression`,
not `perf(server): negotiate permessage-deflate on the websocket`.

## Choose a PR strategy

When invoked, the skill evaluates the current branch against the target base branch across three core dimensions: **Concern Cohesion**, **Dependency Relationship**, and **Diff Size/Reviewability**. It then auto-proposes one of three strategies:

```text
Inspect branch diff against base
  │
  ├─ Over review budget? (> 500 changed lines or > 10 files; formatting and data count)
  │    Yes → Strategy 1 is not allowed. Split along the branch's commits:
  │          dependent → Strategy 2 (stack), independent → Strategy 3 (worktrees)
  │
  └─ No → one concern?        → Strategy 1 (single PR)
          several, dependent  → Strategy 2 (stack)
          several, independent → Strategy 3 (worktrees)
```

Size is checked first, before judging what counts as one concern. The size limit applies whatever the concern is called.

### Strategy 1: Single PR — *Single Cohesive Concern*
- **When auto-detected**: The diff represents one clear, undivided concern (e.g. one feature, one bugfix, one refactor), fits the review budget (≤ 500 changed lines and ≤ 10 files, counting formatting and data), and is logically self-contained.
- **Reviewer experience**: Fast, comprehensive review in one pass. Reviewer reads the problem, understands the behavioral shift, verifies the tests, and approves.
- **Execution**: Uses the [PR template](#pr-template) and opens a single draft PR targeting the base branch.

### Strategy 2: Stacked PRs (`gh stack`) — *Sequentially Dependent Concerns*
- **When auto-detected**: The changes span multiple concerns that build sequentially on top of each other (e.g. Step 1: Schema/Database Migration → Step 2: Domain Logic/API Endpoints → Step 3: UI/Consumer Interface).
- **Why a stack**: Reviewers evaluate and approve foundational architecture first before reviewing dependent consumer code. Diffs stay small and focused without blocking downstream progress.
- **Execution**: Uses `gh stack` to create a bottom-up sequence of draft PRs, where each PR carries one concern and targets the branch immediately below it.

### Strategy 3: Parallel Worktrees / Independent PRs — *Mutually Independent Concerns*
- **When auto-detected**: The branch mixes multiple concerns that do *not* depend on each other (e.g. an unrelated bugfix noticed mid-task, a tooling/deps chore, and a new feature).
- **Why parallel worktrees**: Independent concerns should never be grouped together or block each other. Per AGENTS.md **Choose the worktree before implementation**, propose separate worktrees and create them only after the human chooses that split; each then gets its own isolated worktree (`~/.agents/scripts/new-worktree.sh <branch>`) targeting `main`/`development` directly.
- **Execution**: Extracts the independent concerns into dedicated worktrees/branches, allowing each to be reviewed, approved, and merged in parallel without coupling.

---

## Core Principle: Dual Discipline

Every PR proposal must pass **two levels of separation**:

### Level 1 — PR Concern Discipline

Check the budget first: **≤ 500 changed lines and ≤ 10 files**, including formatting and data. Within that limit, ask: **Could a reviewer reasonably accept one outcome and reject the other?** Inspect the diff, callers, and tests. A conjunction, a long description, or a change across layers is not evidence of a second outcome.

- **One decision:** Keep the behavior, its tests, and the documentation needed to use it together. “Reject expired links and explain how to recover” can describe one error path.
- **Separate decisions:** Split distinct outcomes even if a short title covers both. A retry policy and a dashboard redesign can ship independently. If one change needs another, name the dependency and stack them in that order.
- **One outcome over budget:** Propose a stack of independently testable layers. Say what each layer enables and what isn't usable yet. If no safe split exists, report the blocker rather than proposing an oversized PR.

### Level 2 — Commit Discipline

One PR may contain several commits. Keep each commit to one responsibility using the [commit grouping rules](../commit/references/grouping.md). Judge the PR as a whole by Level 1.

---

## Auto-Detection & Approval Gate

**Prepare the strategy read-only.** Follow [approval boundaries](../../AGENTS.md#authority-and-conflict-resolution). Push and PR creation require separate authorization. One explicit request can cover both. A planning request, skill invocation alone or reviewer PASS is not permission to publish. Respect placement and commit approvals for every strategy.

### Step 1: Discovery & Analysis

Run read-only inspection commands:

```bash
git branch --show-current
git status --short
git log --oneline <base>..HEAD
git diff --shortstat <base>...HEAD
git diff --stat <base>...HEAD
git diff <base>...HEAD
```

Apply Level 1 to the whole diff, then check each proposed PR against its own base. Use commit boundaries as candidates. Group adjacent commits only when they serve one decision and fit the budget. Give a formatting-only commit its own bottom PR. Include a data file with its first consumer and identify it as data.

### Step 2: Write the Proposed PR Plan

Write the proposal in this exact format:

```text
PROPOSED PR PLAN
================
Auto-Detected Strategy: [Strategy 1: Single PR | Strategy 2: Stacked PRs (gh stack) | Strategy 3: Parallel Worktrees]
Rationale: <What can ship independently, what must land first, and the diff evidence for that choice>

PR Breakdown:
1. PR: <type>(<scope>): <concise title>
   - Branch: <branch-name> -> Base: <base-branch>
   - Concern: <one-sentence description of the concern>
   - Files: <list of files or summary>
   - Commits:
     - <type>(<scope>): <unit 1>
     - <type>(<scope>): <unit 2>

2. PR: <type>(<scope>): <concise title> (if Strategy 2 or 3)
   - Branch: <branch-name> -> Base: <stacked parent or base-branch>
   - Concern: <one-sentence description of the concern>
   ...

Stack plan (dependent PRs only): <gh stack init with branches bottom-up or reuse verified registration; validate before gh stack submit --auto>
Draft PR descriptions: <render the complete PR template below for each PR>
Required before mutation: independent strategy PASS and user authorization for the proposed actions.
```

### Step 3: Approval Gate

If delegation is unauthorized or the reviewer is unavailable, stop at the proposal and report the missing check. Otherwise ask `commit-pr-reviewer` in pull request mode to check grouping, dependencies and budget, not to repeat code review. Supply `git diff --shortstat <base>...HEAD`. A single PR over budget requires revision. Reuse a PASS only for the same strategy and unchanged inputs. A code-review skip does not waive this check.

The final report gives the PR URL(s), the strategy used, and the reviewer's verdict.

---

## PR template

Read and apply the writing skill, then render the section template with `node ~/.agents/scripts/github-draft.cjs template pr`. Use the same body for preview and publication. Use the GitHub title field instead of repeating it as an H1. Always include `## Summary`, `## Changes`, and `## Verification`; use `###` for subsections only when they help a reviewer scan the PR. Omit unused sections, placeholders, file lists and repeated details. Follow the issue-link rule above. Before showing the preview or publishing, run `node ~/.agents/scripts/github-draft.cjs check pr '<title>' <body-file>` on the exact draft. Fix reported problems before proceeding; a pass does not authorize publication.

```markdown
> **Stack context**
> <What this layer builds on or enables.>

## Summary

<What changes and why it matters, in one or two sentences.>

## Changes

- <An effect or before/after distinction the summary doesn't cover.>

## Visuals

<Captioned screenshots or a short video showing the difference.>

## Verification

- <What you checked and what happened.>

## Review notes

<A risk, tradeoff or constraint worth a closer look.>

## Rollout

<Required migration, deployment order or compatibility step.>

Refs #<issue>
```

- **Stack context:** Only for stacked PRs. Describe the dependency, never the position, total, or a hand-maintained PR chain. Example: “Uses inventory reservations to reject orders that exceed available stock before checkout takes payment.”
- **Visuals:** Use screenshots for static changes or video for interactions, motion and multi-step flows. Label before and after when comparison helps. Use only shareable, non-sensitive evidence. If unavailable, omit the section and note any verification gap in Verification.
- **Verification:** Distinguish observed results from pending checks. If nothing ran, say why. Never infer a pass from a test name.


---

## Execution Runbooks (After Approval Only)

### Executing Strategy 1: Single PR
1. Confirm commits on the branch are clean and granular (`git log --oneline <base>..HEAD`).
2. If a push is needed and authorized, run `git push -u origin <branch>`. If needed but not authorized, stop before pushing.
3. Create draft PR:
   ```bash
   gh pr create --draft --base <base> --title "<type>(<scope>): <summary>" --body-file <temp-body-file>
   ```
4. Verify created PR: `gh pr view --json body,title,state,isDraft,baseRefName,headRefName`. Check the preview, branch pair and draft status.

### Stack procedure

For every dependent group, use `gh stack`. Never hand-chain `gh pr create --base` calls or treat Git branches alone as a registered stack.

1. Check `gh stack --version` before building layers. Stop if unavailable. For existing layers, inspect their PRs and run `gh stack view` from the proposed branches. Reuse a matching registration. An explicit unregistered result allows adoption; ambiguous membership, conflicting stacks or other inspection errors block submission.
2. For a new stack, build or adopt the approved branches bottom-up. Run `gh stack init --base <trunk> <bottom> <next> ...` with every layer in dependency order, even if the branches already exist. Do not reinitialize a registered stack.
3. Run `gh stack view --short`. Confirm the exact approved trunk, branches, order and ancestry. Stop on any warning, missing or extra layer, or mismatch. Never run `gh stack sync` automatically; get approval for any history rewrite and recheck before submitting.
4. Only with push and PR authorization for the whole group, run `gh stack submit --auto` once. It pushes branches, may retarget existing PRs and creates new drafts with generated titles. Never pass `--open`.
5. Apply each approved title and body to its new draft with `gh pr edit <pr> --title "<title>" --body-file <file>`. Preserve existing PR content unless edits were approved. Verify stack membership with `gh stack view` and check each PR with `gh pr view <pr> --json url,title,body,isDraft,headRefName,baseRefName`. Compare against the preview: bottom targets trunk, each other layer targets its immediate dependency. Report any mismatch or partial submission and reconcile remote state before retrying.

### Executing Strategy 3: Parallel Worktrees
1. For each independent concern, create an isolated Git worktree:
   ```bash
   ~/.agents/scripts/new-worktree.sh <branch-name>
   ```
2. In each worktree, stage and commit only that concern's files using atomic commit discipline.
3. Verify each worktree independently (`npm test`, `git diff --stat`).
4. Push each branch and open a draft PR targeting `<base>` directly.
5. Each PR is reviewed and merged independently. After merge, follow [verified local cleanup](../../references/worktrees.md#verified-local-cleanup). Report any checkout kept and why.

---

### Sync tracking

For each PR created or changed, run `node ~/.agents/scripts/sync-tracking.cjs <pr>`. It previews the issue comment and card move. Add `--apply` under [tracking authority](../../AGENTS.md#authority-and-conflict-resolution): directly on personal projects, after approval on shared ones. Report what it wrote and anything it could not check.

---

## When to revisit a split

If the diff or base changes, recheck the budget and dependencies. A new outcome or an exceeded limit needs a revised proposal. A wording change alone doesn't turn one outcome into two.
