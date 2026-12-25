# Routing

Pick the cheapest route that fits. Subagents are the default; everything else needs a reason.

| Route | Use when | Boundary |
| --- | --- | --- |
| Direct | Shared decision, unclear behavior, or work cheaper to do than to brief | Keep discussing, or execute as authorized |
| Subagent (default) | A bounded question, check, search, or edit inside one active concern | Retain the subagent/task ID; no overlapping writers |
| Herdr / isolated CLI worker | User explicitly asks for Herdr, panes, or a separate agent session, and the concern can run without current uncommitted changes | Own branch, worktree, pane, and CLI session; see `herdr.md` |

## Subagent selection (Claude Code)

Use the Agent tool for delegated work. Pick `subagent_type` by fit:

- `Explore` or `codebase-locator`: read-only fan-out search.
- `general-purpose`: multi-step research or an edit inside an approved file set.
- `reviewer-*`, `security-reviewer`, `adjudicator`: review roles. Do not alter their restricted inputs or output formats.
- `fixer`, `hardener` and `cleanup-editor`: edit code, one at a time. See the [full pipeline](../../commit-review/references/full-pipeline.md) for order and the [agent models table](#review-and-cleanup-agent-models) for models.

Set an explicit `model` per the token-saver tiering: haiku for mechanical run-and-report work, sonnet for search, reading, and test runs, opus for implementation, debugging, review, and synthesis. Escalate on weak results; do not start high by default.

## Review and cleanup agent models

This table overrides the general tiers above. Set the model and effort on each dispatch when the app supports it. In Claude Code, pass `model: sonnet` with `effort: medium`, or `model: opus` with `effort: low`. If a name does not resolve to the version below, tell the user before dispatching. In Pi, the installed agents already set both, so do not pass a model. When this table changes, update the [Pi copies](../../../adapters/pi/README.md) too.

| Model | Agents | Why |
| --- | --- | --- |
| Sonnet 5.6, medium effort | `reviewer-simplicity`, `reviewer-clarity`, `reviewer-tests`, `reviewer-accessibility`, `commit-pr-reviewer` | Narrow questions with evidence the main session can check quickly |
| Opus 5.6, low effort | `reviewer-design`, `reviewer-behavioral`, `reviewer-contract`, `security-reviewer`, specialists, `adjudicator`, `hardener`, `cleanup-editor`, `fixer` | Judgment across files, or editing code |

## Concurrency

- Parallel subagents are fine when their file sets are disjoint and none consumes another's unfinished output.
- Serialize when a later task needs a finalized interface, schema, audit result, or artifact.
- Separate worktrees do not isolate shared databases, ports, or generated files. Serialize those or agree on separate resources.

## When to escalate to Herdr

Only when the user names it. A subagent that needs a separate long-lived session, or a worker that must survive the main conversation, is still a subagent unless the user asks for Herdr or a CLI pane. If unsure, propose the subagent route and ask.
