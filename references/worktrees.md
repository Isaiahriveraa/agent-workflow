# Worktree procedure

Follow [placement authority](../AGENTS.md#choose-the-worktree-before-implementation) and repository restrictions. Recommend the current worktree when separation adds no useful benefit.

## Recommend placement

Include placement in the implementation plan. If undecided, ask: “Should we implement this in the current worktree or use separate worktrees?” For a split, describe each branch's outcome, shared files or dependencies, integration order, benefit and main cost. Don't separate frontend and backend when they must change together.

## Check the destination

After approval, check `git worktree list --porcelain -z` for an existing checkout. Stop on conflicting paths or lookup errors.

- For new worktrees, use [new-worktree.sh](../scripts/new-worktree.sh) as `~/.agents/scripts/new-worktree.sh <branch> <start>`. For UW-IUGA/iuga-web-app use [iuga-worktree.sh](../scripts/iuga-worktree.sh) instead. Omit the start for an existing branch. Let the script choose placement.
- For PR review, run `bash ~/.agents/scripts/worktree-path.sh review/<number>` from that repo and use the [helper's](../scripts/worktree-path.sh) explicit destination.

Confirm the checkout matches the requested branch and path. Never change `worktree.layout` or remove a worktree as a side effect of creation. Placement approval does not waive verification, other approvals or preservation of existing work. [Merge sync](workflow.md#keep-the-board-and-worktrees-current) is a separate operation.

## Verified local cleanup

Run [worktree-status.sh](../scripts/worktree-status.sh) from the repository. Only `cleanup` qualifies. `in-base` is informational. Neither ancestry, a cached result nor equivalent patches authorize deletion.

[Shared checks](../scripts/worktree-lib.sh) require one merged GitHub.com PR from the same origin repository and branch. Its head must match the local tip, including squash merges. The target is `branch.<name>.gh-merge-base` when set, otherwise the branch named by `origin/HEAD`. Missing `origin/HEAD`, ambiguous matches, unsupported origins or failed checks mean keep. Do not change configuration to make a candidate qualify.

Keep main, protected, detached, locked, stale and dirty checkouts. Keep hidden index entries and initialized submodules. Only ignored disposable entries (built-in patterns or `worktree.disposable`) are exempt. Modified and untracked files are never disposable.

Use [cleanup-worktree.sh](../scripts/cleanup-worktree.sh) with `--no-remote <branch>` from another checkout. It verifies again. Batch `--clean` is local only, even with `--yes`. Batch `--delete-remote` and direct `--yes` are rejected. If refused, report why and preserve the checkout. Never retry with force. A manual `--force` requires explicit permission to discard named changes and still requires merge proof. Remote deletion requires separate interactive confirmation.

The agent hooks block recognized raw Git deletion commands and force cleanup. They are not a shell sandbox. Use the checked scripts, not a raw command or bypass.
