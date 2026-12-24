---
name: skill-index
description: "Use when no skill line clearly fits the request. Routes across this hub. Emil's UI family uses ask-emil."
disable-model-invocation: true
---

# Skill Index

Use this index only when the task doesn't already name its owner. Keep the [active profile](../../AGENTS.md#session-mode), including any pending learner attempt. Choose the skill for the current question, not every later step. Ask only when two routes would lead to materially different work.

Routing grants no permission to edit, delegate, or publish. Follow [approval boundaries](../../AGENTS.md#authority-and-conflict-resolution) and the [workflow](../../references/workflow.md) for delivery.

## Decide what to build

- Recommend a direction in chat → `/skill:plan` (`/plan`). Approval settles direction only.
- Frame an unsettled product problem or write its overview → `/skill:design` (`/design`).
- Interview against the codebase and record decisions → `/skill:grill-with-docs`.
- Try an uncertain flow or compare visual directions → `/skill:prototype`.
- Answer a factual question or investigate a Research issue → `/skill:research`. Standalone questions need no delivery queue.
- Capture an idea for later → `/skill:later`.

## Deliver a change

- `/skill:issues` — reuse a matching issue or track the work. Approve larger splits before publication.
- `/skill:to-issues` — split an approved overview into reviewable issues.
- `/skill:tackle` — take one issue or a direct build request. Track small fixes without a separate plan. Research ends with a decision.
- `/skill:implementation-plan` (`/implementation-plan [issue]`) — the internal technical plan for a tracked Full change.
- `/skill:implement` — build the selected scope under the [speed and review rules](../../AGENTS.md#pick-the-speed-before-coding).
- `/skill:ship` — check results and coordinate authorized delivery and outcome reporting.
- `/skill:orchestration` — propose background or parallel work for approval.

## Debug, test, or review

- Bug or slowdown with no agreed cause → `/skill:diagnose`.
- Build test-first → `/skill:tdd`. Browser test reliability → `/skill:e2e-testing-patterns`.
- Save a repeatable check for one app flow → `/skill:create-verification-skill`.
- Explain or discuss a branch without editing → `/skill:pair-reviewer <branch-or-worktree>`.
- Check a diff for defects → `/skill:code-review`. For findings only, stop at the report. In a full review, `cleanup-editor` applies the accepted cleanup.
- Simplify a diff before review → `/skill:code-judgment`. Audit security → `/skill:security-review`.
- Audit a codebase and propose work for others → `/skill:improve`.

## Design and implementation

- Choose module boundaries, interfaces, or data ownership → `/skill:codebase-design`.
- Organize workspace context or map a repository → `/skill:icm-architect`.
- Design or polish a screen → `/skill:ui-design`. For Emil's specialist skills → `/skill:ask-emil`.
- Motion or gestures → `/skill:animate`. Slow page loads → `/skill:performance`.
- Write, review, or migrate Swift → `/skill:write-swift`.
- Create a project launch video → `/skill:brag`.
- Draft or edit prose → `/skill:writing`. Instructions another agent must follow → `/skill:writing-for-agents`.

## Git and publication

- Group mixed uncommitted work into draft PRs → `/skill:split-dirty-worktree`.
- Commit work the user reviewed → `/skill:commit`. Agent work needing an independent check, or a full clean, review, fix and commit run → `/skill:commit-review`.
- Open or stack pull requests → `/skill:pr`. For an explicitly requested commit and PR, use `/wf` (user-reviewed) or `/wf-auto` (agent-produced).
- Update an old branch or PR → `/skill:modernize`. Conflict already in progress → `/skill:resolving-merge-conflicts`.

## Sessions and tools

- Write a handoff → `/skill:handoff` or `/skill:ch`.
- Resume from a handoff → `/skill:recall`. Inspect unfinished work without one → `/skill:recall-worktree` (`/rw [worktree-path]`).
- Keep a local decision trail → `/skill:show-me-your-work`. Compare instruction variants → `/skill:no-prose`.
- Learn from a repeated mistake → `/skill:retro`. Request a three-line answer → `wait-what`.
- Stop an active mode or workflow → `/skill:cancel`.
- Lay out a plan or design on an interactive board → `/skill:jnk-whiteboard`.
- Control Rex sessions, tabs or panes → `/skill:rex`.
- Control Herdr on request → `/skill:herdr`. For its tab board use the [board helper](../../herdr/scripts/board.mjs).
- Organize Jira work in Codex only → `jira-tpm` under `~/.codex/skills`.

## Practice on request

- Practice navigating an unfamiliar repository → `/skill:codebase-drill`.
- Reconstruct design decisions through guided problems → `/skill:rederive` (manual invocation only).
