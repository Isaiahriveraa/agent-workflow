---
name: retro
description: "Use when reviewing a coding session for one harness improvement. Proposes a single change for the next session."
disable-model-invocation: true
---
# Retro

Review the current session unless the user names another. For another session, use the log or handoff they provide; ask for it if you cannot locate it. Do not search unrelated sessions.

1. Find a concrete moment that caused rework, repeated correction, or a missed check. Cite the turn, command, or artifact. Leave secrets out.
2. Check the instruction or tool that should have helped. Distinguish a missing rule from an existing rule that was loaded too late or was not enforced.
3. Propose at most one change. Name where it belongs and how to tell whether it helped next time. Prefer fixing an existing instruction or check over adding a new one. If the evidence does not justify a change, say so.

For a recurring mistake, prefer a change that makes it impossible or catches it automatically: first consider the interface or types, then a focused lint or test, then prose if judgment is still required. Name a concrete past example and how to check that the proposed change rejects it while accepting the intended behavior.

Keep this read-only. Wait for approval before editing the workflow.

Adapted from [Matt Pocock's retro skill](https://github.com/mattpocock/skills/tree/main/skills/engineering/retro).
