---
name: no-prose
description: "Use when explicitly asked whether a rule or skill earns its place. Compare two versions of the instructions in a small blinded evaluation."
disable-model-invocation: true
---
# No Prose

1. Pick one instruction or tightly related block and two representative repo tasks. Before running, write the rubric, observable checks, and what result would justify changing the text. If a rule can be enforced by a focused check, propose that option too.
2. Run both variants from equivalent starting states with the same tasks, model, tools, and budget. Use fresh contexts and isolated outputs. Get approval before delegation or worktree creation when required. If isolation is unavailable, report the limitation rather than calling the comparison blinded.
3. Remove variant labels and unrelated clues before grading. Grade the artifacts against the rubric and run the same checks on both. Keep the variant key separate until scoring is complete.
4. Report per-task results, failures, and any leaks or uncontrolled differences. Treat a small comparison as suggestive. Do not edit or remove instructions without approval.

Adapted from [pstack’s no-prose](https://github.com/cursor/plugins/tree/ff7fef59d8ac8536d08708e1478b23a7877165bb/pstack/skills/no-prose) (MIT, Lauren Tan); this version follows local approval and tooling rules.
