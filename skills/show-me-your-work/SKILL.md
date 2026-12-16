---
name: show-me-your-work
description: "Keep a local decision log for a long migration, investigation, or unattended run. Use when explicitly asked for an audit trail."
disable-model-invocation: true
---
# Show Me Your Work

Start a local TSV log in the repo's existing scratch location, or outside the worktree if no local scratch location exists. Use four columns: `decision`, `why`, `evidence`, and `result`. Keep each field on one line without tabs.

Record a row when a consequential hypothesis, design choice, or scope decision changes what happens next. Cite a path, command and observed result, or other inspectable artifact. Mark untested assumptions as such. If later evidence overturns a decision, append a correction rather than rewriting the record.

Do not log routine commands, secrets, or raw customer data. Keep the log local unless the user explicitly approves sharing it. At handoff, link the log and state what decisions are still open. The log does not replace approval gates or verification.

Adapted from [pstack’s show-me-your-work](https://github.com/cursor/plugins/tree/ff7fef59d8ac8536d08708e1478b23a7877165bb/pstack/skills/show-me-your-work) (MIT, Lauren Tan); this version follows local approval and tooling rules.
