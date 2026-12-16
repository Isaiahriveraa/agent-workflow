---
name: create-verification-skill
description: "Create a repo-local verification skill that drives one real app flow and saves inspectable evidence. Use when explicitly asked to create an app verification recipe."
disable-model-invocation: true
---
# Create a verification skill

1. In the target repo, read its instructions and find its documented start command, readiness signal, and existing test or control tools. Pick one important user flow. Use a local or isolated test environment and test data; do not use production systems or real accounts.
2. Write a repo-local `verify-<app>` skill in the location that repo's harness actually loads. Include prerequisites, startup and readiness, how to drive the flow through the real user surface, what observable result to assert, where evidence goes, and cleanup. Use stable handles and existing tooling. If the harness has no known repo-local skill location, ask rather than guessing.
3. Run the written recipe as-is, including cleanup. Stop only resources the recipe started. Check that the evidence is still readable afterward and does not contain secrets. If startup or a check fails, report the blocker rather than calling the recipe verified.
4. Report the flow checked, the evidence path, and what remains uncovered. Before expanding coverage, have a fresh session run the same recipe without coaching.

Adapted from [pstack’s create-verification-skill](https://github.com/cursor/plugins/tree/ff7fef59d8ac8536d08708e1478b23a7877165bb/pstack/skills/create-verification-skill) (MIT, Lauren Tan); this version follows local approval and tooling rules.
