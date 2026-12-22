---
name: research
description: "Use when a factual question or a Research issue needs cited evidence. Investigates the missing facts and does not implement."
---

# Research

Start with the question and the decision it informs. Ask for clarification only if the answer would change what you investigate.

- **Standalone or in-mode question:** Follow the [research profile](../../profiles/research.md) and the evidence checks below. Give a short answer with sources and uncertainty, then stop. No delivery workflow, background agent, or automatic artifact. Return to the active mode without bypassing a pending learner attempt.
- **Named Research issue:** Follow the [workflow](../../references/workflow.md) and select the scope below before investigating. A recommendation is not the user's decision.

## When the evidence is enough

1. **Check what's already known.** Reuse relevant local behavior, tests, and prior findings if they still apply. Identify the missing fact that could change the answer. If there isn't one, skip the external search.
2. **Use the source that owns the claim.** Check the installed version for what this project does and the matching primary documentation for what it promises. Cite the source beside the claim. Separate observation, inference, and recommendation.
3. **Resolve conflicts by scope.** Compare versions, dates, platforms, and configuration before choosing between sources. A newer release note doesn't establish support in an older installed version. If two applicable sources still disagree, show both, explain what hinges on the difference, and name the check that could settle it.
4. **Stop when more evidence wouldn't change the answer.** If a decisive fact is unavailable, give the supported part of the answer and explain the limit. Don't present an unresolved choice as settled.

## Select the delivery research scope

Read `gh issue view <n> --json title,body,state,blockedBy,parent,comments`. If a dependency is open, report the blocker and stop. Stay with this question and its agreed timebox; don't research the backlog.

Check linked findings and relevant modules, callers, and tests first. Investigate remaining gaps in this session. Delegate only when [authorized](../../AGENTS.md#pick-the-speed-before-coding) and available, and only for a missing fact. Verify the returned evidence before relying on it.

Reuse the linked note when it covers the question. For a new topic, generate one note with `python3 ~/.agents/scripts/new-artifact.py --type research --topic "<topic>"`. Preserve its frontmatter and scaffold. Record the evidence, options, and recommendation there, following the repository's location convention or the generated path.

## External services

For a tracked integration decision, establish the details that could change the recommendation:

1. **SDK first** — whether a first-party SDK exists for our stack, and if so,
   prefer it over hand-rolled HTTP calls: name the package, version, and
   official docs. If there is no SDK, name the API surface we would call
   directly.
2. **Return shapes** — what the operations we need return: key fields and
   their types, pagination, and error shapes. Behavior and contracts, not
   line-by-line internals.
3. **How we would use it** — the smallest integration path: which SDK calls
   or endpoints map to our use case, the auth model, rate limits, and which
   response fields we actually consume.

Record these under **Key Evidence** and **Recommendation & System Impact**, so
the reader can work from the service's behavior and return shapes without
reading its documentation line by line.

## Architecture decisions

Research may list architecture options and suggest one, but it never chooses one. Architecture means a choice that changes module boundaries, public interfaces, data storage or shape, adds a dependency or external service, or is costly to reverse. State any suggestion in **Recommendation & System Impact** as a suggestion, not a decision.

- Record each open architecture choice under **Decision needed from you** with its options, the suggestion, and `**Status:** UNDECIDED`.
- Name each open choice in your reply as a question the user must answer, and say that planning and implementation wait for that answer.
- Write `**Chosen:** <option>` only from the user's own answer, never from an inferred preference.

## Completion

Refresh affected evidence, issue links, and open questions after feedback; distinguish verified facts from assumptions. For a tracked investigation, record the confirmed decision under [tracking authority](../../AGENTS.md#authority-and-conflict-resolution). Never post a private `context/` path, and do not infer approval to publish, implement, or merge. Research informs one later plan; it does not plan or start delivery.

For a tracked investigation, use the [Research report shape](../../references/communication.md#report-shapes), link the cited note in the private reply, and ask the user to choose. Leave the decision open until they answer.
