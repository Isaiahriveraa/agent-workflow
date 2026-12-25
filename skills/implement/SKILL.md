---
name: implement
description: "Use when the user says implement this, build the next issue, or approves an implementation plan. Builds that one approved slice."
---

Read `~/.agents/references/workflow.md` from the skill hub and follow it as the authoritative workflow contract, independent of the target repository's working directory.

## Start

- **All maintained changes:** [resolve the issue](../issues/SKILL.md) before editing, including direct requests. Follow AGENTS.md for speed and authority. Only update Project fields when authorized; otherwise propose the update.
- **Issue:** take an explicit issue, or the highest-priority Ready issue whose blocked-by issues are all closed:

  ```sh
  gh project item-list <number> --owner <owner> --format json --query "status:Ready"
  gh issue view <n> --json title,body,state,blockedBy,parent
  ```

  Never fall back to another issue when the requested one is blocked; say what blocks it. Move the card to In progress. If it is a Research issue, route to `/skill:research` for the bounded question and decision; do not create a coding plan or start implementation. For Full delivery work, if no approved technical plan exists, write one with `/skill:implementation-plan` and wait for approval; approval means build. Taking a Full issue alone does not approve implementation. Quick and Small follow the direct request without a written plan.

Run the merge sync in `references/workflow.md` first, so merged worktrees are cleaned up before new work starts. Place the work per AGENTS.md **Choose the worktree before implementation**. An open architecture choice inside the plan's scope (see `/skill:research`) stops work until the user answers it; if the answer changes the approach, return the plan for approval.

## Build

Use `/skill:tdd` for behavior changes. For refactors and text-only edits, follow the [coding contract](../../references/coding-contract.md#rules) instead. Work one behavior at a time: write one focused test through the public interface, watch it fail for the missing behavior, then make the smallest change that passes. Tests assert what a caller or user can observe: returned, saved, emitted, or displayed data and real errors. For UI, operate accessible controls the way a user would and assert the visible result; never pin markup, classes, styles, snapshots, or internal state.

Build the thinnest working path across the UI, application, and data that the issue needs. If the work reveals a product gap the issue does not cover, stop and bring it to the user instead of expanding scope.

Run focused tests and typechecking as you go. Keep the results with the scope and revision they exercised.

## Finish

Apply the [speed and review rules](../../AGENTS.md#pick-the-speed-before-coding) once to the final scope. Quick and Small keep their proportional checks. For Full work:

- **Clean:** run `/skill:code-judgment` once on the integrated task diff, excluding unrelated user changes.
- **Verify:** check the cleaned result through its callers. Cover interactions across units. Run the repo's tests, lint, typecheck and build. Reuse passing checks only when inputs, environment and scope still match. Report gaps and reasons.
- **Review:** follow `/skill:code-review` when due. Reuse verified coverage of unchanged work, not a worker's completion claim. Inspect integration risks and uncovered changes. If cleanup, review or a later fix changes the result, repeat affected verification and review before reporting. Widen checks when impact is uncertain.

Then hand off the result:

1. Record what was verified, reused or skipped and why. Distinguish self-review from independent review.
2. Present the behavior walkthrough and verification in the **Implementation** report shape from `references/communication.md`, mapped to the issue's Done when items (or acceptance criteria on older issues). Report actual changes, verification, limitations, and any approved deviations; do not retell the design or copy the plan.
3. Walkthrough approval accepts the result only. When the user explicitly authorizes a commit, use `/skill:commit` (`/skill:commit-review` only for unattended work). Open a PR through `/skill:pr` only when the user asks; it links the issue and briefly describes actual changes, checks, and remaining limitations, never a copied design, plan, or private `context/` file. Use `Closes #<n>` only with approval to close the issue on merge; otherwise use `Refs #<n>`.
4. Follow [ship](../ship/SKILL.md) for outcome reporting. When authorized, move the card to In review only after local review is complete and a PR is ready for review; a draft stays In progress. The merge sync in `references/workflow.md` moves it to Done once the merge is verified against the acceptance criteria. Never merge, close the issue, or start the next issue without the user.

On resume, keep the approved plan's baseline and review your own expected diff; do not reset intentional changes. A material change in scope or decisions returns the plan for approval.
