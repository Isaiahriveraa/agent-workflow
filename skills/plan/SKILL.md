---
name: plan
description: "Use when the user says plan this or wants a feature direction. Recommend behavior, architecture and reuse before issues. Approval settles direction only."
argument-hint: "[idea, problem, or proposed change]"
---

# Plan

Help the user decide what should change. Reply in chat by default. Reuse an existing brief or overview rather than starting a second one. For deeper problem discovery, use [design](../design/SKILL.md). For a taken delivery issue or a direct Full build request, use [implementation-plan](../implementation-plan/SKILL.md) instead. Route Research issues to [research](../research/SKILL.md). Don't turn routine fixes into projects.

## Investigate before recommending

- Identify the audience, task, current friction and desired outcome from available evidence: user reports, existing flows, feedback or analytics. Label assumptions. Ask only if the answer changes the recommendation.
- Inspect what the project already provides. For new features, research comparable products and reusable solutions before proposing custom work. For UI, compare familiar interactions with the audience's needs, accessibility requirements and existing components. Adoption alone doesn't prove a pattern works here.
- Verify relevant external APIs and libraries against current official docs. Compare reuse with building or doing less. Consider maintenance, cost, privacy, licensing and dependency risk where they affect the choice. Cite the sources that changed the recommendation and explain how. If verification is blocked, say what's unknown and how it affects the decision. Skip external research for settled local changes with no external dependency or pattern question.

## Show the decision, not the investigation

Aim for one screen. Lead with the recommendation. Use only the parts that help:

- **Today → proposed:** who benefits, what changes and why.
- **Behavior:** walk through the main action and the edge case that matters most.
- **Architecture and reuse:** what stays, what changes ownership, external dependencies, and the main tradeoff. Link evidence beside the choice. Use a diagram only if clearer.
- **Success:** observable outcomes. Include a baseline, target and measurement method when useful and supported. Mark proposed targets as proposals. Never invent metrics.
- **Delivery:** independently useful slices in dependency order, if needed.
- **Your decision:** recommend an answer for up to three consequential open choices. Omit routine details.

Leave filenames, signatures, test matrices and migration steps for technical planning. Don't generate a technical artifact here.

## Stop at direction

Approval settles direction only. It does not authorize issue creation, implementation or publication. If requested, hand the agreed behavior and slices to [to-issues](../to-issues/SKILL.md) for a draft split. A direct build can skip issues. Follow the [workflow](../../references/workflow.md#the-flow) for subsequent approvals.
