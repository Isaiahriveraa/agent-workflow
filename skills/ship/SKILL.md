---
name: ship
description: "Use when preparing delivery or recording an issue outcome. Check evidence, respect separate publication permissions and reconcile the result after merge."
---

# Ship the result

1. Confirm the [tracked issue](../issues/SKILL.md), branch and intended diff. Compare the result with each promised outcome, including failures. Run the [quality checks](../../references/coding-contract.md) and required review. Report gaps before requesting delivery.
2. Follow [action authority](../../AGENTS.md#authority-and-conflict-resolution). Use [commit](../commit/SKILL.md) for reviewed work or [commit-review](../commit-review/SKILL.md) for unattended grouping. Push and [open a PR](../pr/SKILL.md) only when covered. Reference the issue without automatic closure unless explicitly approved. Never infer merge permission.
3. Record what changed for people, why the important decision was made, what was actually verified and what remains. Use a few sentences, not an activity log. Never invent metrics. Distinguish local work, an open PR, a verified merge and deployment.
4. Check the current issue, comments and PR before updating. Amend your own existing summary rather than duplicating it. After verified merge, confirm the acceptance criteria against the merged result before marking Done. On personal projects maintain the summary and board. On shared projects draft the summary and propose board changes until authorized. Manual closure requires approval. Follow [merge sync](../../references/workflow.md#merge-sync) for eligible local cleanup only.

Return links, outstanding actions and any uncertainty. An interrupted write needs reconciliation before retrying.
