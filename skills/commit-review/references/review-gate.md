# Pre-commit review gate

This optional advisory check reports findings only. It never stages files, edits the worktree, writes markers or authorizes a commit. The independent grouping check in [commit-review](../SKILL.md#workflow) is separate.

## Decide whether to review

Apply [review and delegation rules](../../../AGENTS.md#pick-the-speed-before-coding). Honor explicit skips and default skips before asking for reviewers. Report skips as skips, not successful reviews. A request for a fresh review overrides reuse.

## Inspect the proposed scope without changing it

Use read-only evidence from this checkout. Keep filenames intact, including spaces and newlines.

- Identify the baseline commit and intended paths or hunks. Disable automatic index refresh for each comparison. Inspect the staged snapshot with `git -c diff.autoRefreshIndex=false diff --cached --no-ext-diff --no-textconv` and unstaged changes with `git -c diff.autoRefreshIndex=false diff --no-ext-diff --no-textconv`. A combined diff can hide changes that cancel each other. For partial staging, review the actual index version separately from later edits.
- Enumerate untracked candidates with `git ls-files --others --exclude-standard -z`. Inspect relevant new content directly without following links outside the repository or exposing secrets. A filename alone does not establish coverage.
- Compare the intended result, baseline, scope, relevant dependencies and review type against available evidence from the prior review. Reuse only proven matches. Self-review never counts as independent review. A prior verdict or legacy marker alone proves nothing.
- If some content changed, inspect the affected changes and interactions. If the prior state is unknown, review the whole intended scope when due. If current content cannot be inspected safely, report the coverage gap rather than claiming a pass.

## Report without acting

Use the [findings-only review route](../../code-review/SKILL.md#start-here-select-mode-and-load-references) on the inspected scope. No hardening, fixes, revision, automatic dispatch or persistent reports. Use authorized independent review only when available, otherwise label the result “self-review, not independent”. Report scope, type, evidence reused, findings and gaps in the proposal. Leave behavior decisions to the user. Advisory findings alone do not block grouping or waive safety requirements.
