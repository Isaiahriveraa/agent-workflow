---
name: issues
description: "Use when tracking a maintained change, finding an existing issue or turning an approved direction into GitHub issues. Check scope before writing."
---

# Track the work

Apply [tracking authority](../../AGENTS.md#authority-and-conflict-resolution) before editing a maintained project at any speed. Discussion, learning, standalone questions and disposable exploration do not create issues. Track a substantial investigation when its decision is the deliverable.

1. Verify the target repository, account, local rules and ownership. A fork, write access or a personal checkout does not establish a personal project. Treat organizations and collaborations as shared. Ask if unclear. Never post private local paths, credentials or sensitive reports.
2. Check the named issue, branch, linked PR and matching issues, including closed ones. Confirm repo, state, scope and dependencies. Reuse the open issue for related fixes and feedback. On conflicting matches or a closed issue, clarify rather than reopening or duplicating it.
3. For an explicit single change, create the missing issue under standing authority. Follow [issue writing](../writing/SKILL.md#github-issues). Read and apply the writing skill before drafting. Render the issue template with `node ~/.agents/scripts/github-draft.cjs template issue`. For larger initiatives, [draft the split](../to-issues/SKILL.md) and wait for approval before publishing. Direction approval alone never publishes.
   In any harness, preview title and body writes with `node ~/.agents/scripts/publish-issue.cjs <owner/repo> <new|issue-number> <title> <body-file|->`. Use `## Why`, `## What changes`, and `## Done when`; write observable checklist items under the last heading. Add `--publish` before the repository only when authorized. The helper checks structure, not whether the draft's claims are true. The hub’s before-command hooks block direct writes in Claude Code, Pi and OpenCode when installed. Codex CLI, Cursor CLI and Antigravity do not have a hub-managed bridge for this rule; using the helper there is guidance, not enforcement. GitHub connectors are outside the shell hooks.
4. Verify the resulting issue URL and body. Reconcile before retrying any uncertain write. If tracking is unavailable, leave a draft, report the blocker and **pause before implementation**. Missing board access alone need not block work on a verified issue.
5. On personal projects maintain the identified Project, dependencies and meaningful progress under the [workflow](../../references/workflow.md#keep-the-board-and-worktrees-current). For shared work maintain the issue within local conventions, proposing board, relationship and closing-summary changes until approved. Preserve others' text and work.

## Issue format

Use the GitHub title field instead of repeating it as an H1. Use `## Why`, `## What changes`, and `## Done when`, with checkboxes for observable outcomes. Use `###` for subsections only when they help someone scan the issue.

Include `## Out of scope` only when it answers a likely implementation or review question. Name what the developer should leave unchanged or which separate issue owns the adjacent work. If omitting the section would not change what someone builds, tests, or reviews, leave it out.

Return the issue link and next decision. An issues-only request stops here. For a build request continue with [tackle](../tackle/SKILL.md) without repeating the lookup.
