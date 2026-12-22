---
name: tackle
description: "Use when asked to tackle an issue, take the next ready item or build a maintained change. Track it first and match the engineering process to risk."
argument-hint: "[issue number, next, or change]"
---

# Tackle one issue

For `next`, select the highest-priority unblocked Ready issue in the intended Project. Never substitute another issue for a blocked request. [Resolve tracking](../issues/SKILL.md) unless already verified. Read the issue and comments, compare its promise with current code and stop on missing decisions. Follow [tracking permissions](../../AGENTS.md#authority-and-conflict-resolution) for all Project changes.

For a research issue, [investigate](../research/SKILL.md) and stop at the decision. Otherwise apply [speed by risk](../../AGENTS.md#pick-the-speed-before-coding), not by ticket size or mere presence of a ticket.

- Quick: make the narrow change and check it.
- Small: reproduce with a failing test, fix and verify.
- Full: reuse a still-applicable approved plan or [plan against today's code](../implementation-plan/SKILL.md). Settle placement and technical approval before building. One approval covers all named stages unless the scope or risk changes.

Use [implementation](../implement/SKILL.md) for the selected speed. Report the issue, observed change, evidence and limitations. Don't publish code, start the next issue or infer acceptance from passing checks.
