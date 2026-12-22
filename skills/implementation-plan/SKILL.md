---
name: implementation-plan
description: "Use when a tracked change requires Full delivery. Plan against current code. Technical approval authorizes implementation only."
argument-hint: "[issue number, or a description of the direct request]"
shell-timeout: 20
---

# Implementation plan

Read `~/.agents/references/workflow.md` from the skill hub and follow it as the authoritative workflow contract, independent of the target repository's working directory.

Plan how to deliver one issue, now that it has been taken, against today's code. The plan has one job: answer that issue. For direct requests, [resolve the issue](../issues/SKILL.md) first. Only Full work needs this step.

## When to use

- A Full issue was just taken.
- The user asks directly for Full-speed implementation. For early direction use [plan](../plan/SKILL.md) instead.

Never plan issues that have not been taken, a whole overview, or a backlog.

## Before planning

1. Read the issue with `gh issue view <n> --json title,body,state,blockedBy,parent,comments`, including its comments. Confirm its blocked-by issues are closed. A Research issue goes to `/skill:research` for its bounded question and decision, not an implementation plan.
2. Read today's code: the owning modules, callers, configuration, and tests. Cite real paths and symbols and separate verified facts from assumptions.
3. If the code contradicts the issue, an acceptance criterion is ambiguous, or a product or security decision is open, stop and bring the exact question to the user. Never rewrite the issue to fit the plan.
4. Read [Software Design](../../references/software-design.md). Use the [coding contract's design trigger](../../references/coding-contract.md#design) to decide whether to use [codebase-design](../codebase-design/SKILL.md). For routine work, confirm the current owner, preserved guarantee, and behavior test without loading specialist guides. Do not invent an alternative for a local fix that keeps the caller contract.
5. For a material choice about a boundary or its owner, use the design loop before drafting **Approach**, even if signatures stay the same. Compare two materially different designs on the same caller action, plausible change, and reachable failure. Name what each promises and hides, which modules would change, and who would handle the failure.

## Plan content

From the project worktree, create the plan with:

```sh
python3 ~/.agents/scripts/new-artifact.py --type plans "issue-<number>-<short-title>"
```

The writer uses the repository's `agent.contextRoot` setting, or the existing worktree `context/plans/` path when unset. Use the path it prints. Default to `<slug>.md`. Pass `--split` only for distinct responsibilities or when navigation becomes difficult. In a bundle, link numbered steps and dependencies from `00-index.md`. Preserve existing layouts; do not migrate or overwrite a plan on retry. If the writer fails, stop and report its instructions; do not create a fallback plan. Keep each section proportional. Lead with **Approach**, **Decisions**, and material **Failure / Security** risks after the issue reference; put the code baseline and implementation specifics below them. Link the issue instead of retelling its problem, user story, or flow. This plan owns the technical changes, not a second product specification.

- **Answers the issue** — reference each Done when item (acceptance criterion), including edge cases, by number and map it to the change that meets it. Do not copy the issue narrative. For older issues, use their existing acceptance criteria without forcing a rewrite. Anything the issue does not ask for is out.
- **Current behavior** — what the code does today, with locations.
- **Approach** — the smallest complete change through the existing modules. Use the relevant design checks above before settling on it. Name architecture changes and new dependencies with the reason. The first issue of an overview usually sets direction that later issues follow; say so when it does.
- **Data** — what is created, read, updated, or deleted; migrations; data dictionary entries added or changed, with exact validation (type, length, allowed values, case and characters, date formats); behavior with no data and as data grows.
- **Failure** — errors, timeouts, empty states, and a dependency that is down.
- **Security** — only the areas this issue touches (authentication, access control, input, logging), plus one to three misuse cases such as "a non-member calls the endpoint directly".
- **Tests** — cover each Done when item and relevant misuse case with behavior tests through the caller's interface. For a design choice, name the contract test and the failure it must catch. Refer to the checklist without copying it.
- **Decisions** — record the choice, reason, alternative, and tradeoff for decisions that are hard to reverse. For a material design decision, include the comparison above or point to it in the interface blocks below. Small reversible choices stay brief.
- **Interface impact** — declare `none`, `new`, or `changed` based on what callers can do, must supply, or can rely on. Ordering, effects, and failure behavior can change without changing the signature. Use the exact format `plan-lint.py` checks:

  ```markdown
  - **Interface impact:** none — <why the boundary does not change>
  ```

  For `new` or `changed`, add non-empty `**Interface sketch**` and `**Rejected alternative**` blocks. Show caller usage, the signature, and a caller-facing contract comment in the sketch. Show the other design and why it lost in the alternative. Keep minor changes brief. For `none`, record any material internal ownership comparison under **Decisions** instead.

Record these fields once, as standalone lines. `Ticket` means the GitHub issue. Keep `Issue` as an equivalent label in older plans. Omit unused template sections rather than filling them with boilerplate:

```markdown
**Ticket:** #<issue number>
**Planned at:** <full commit SHA inspected>
**In-scope files:** <comma-separated repo-relative paths>
**Plan status:** draft
```

An open architecture choice inside the issue's scope (see `/skill:research`) stops planning until the user answers it. If the issue is too large for one review, propose a split back to `/skill:to-issues` instead of a huge plan.

## Review and handoff

Set `PLAN_DIR` to the file itself for a single plan, or the index's parent directory for a split plan. Check only that target:

```sh
python3 ~/.agents/scripts/slop-lint.py "$PLAN_DIR"
python3 ~/.agents/scripts/plan-lint.py "$PLAN_DIR"
```

Use the **Implementation planning** shape in [communication](../../references/communication.md). Include the worktree recommendation in the same approval request. Honor an existing choice for this scope. On technical approval set `**Plan status:** approved`. Continue with `/skill:implement` only once placement is settled under `AGENTS.md`. Approval authorizes implementation, not commit or publication.

The plan is a private working file. Never mention, link, or quote it in the issue, a PR, a commit message, or code; published text describes the change on its own terms.

## Done when

- One tracked Full issue has a plan grounded in today's code.
- Every acceptance criterion and edge case maps to how it is met and how it is tested.
- `slop-lint.py` and `plan-lint.py` pass.
- The plan is approved only after the user approves it.
