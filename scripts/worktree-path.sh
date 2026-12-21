#!/usr/bin/env bash
# From any checkout, print the proposed destination without creating it.
# Usage: bash worktree-path.sh <branch-or-review/pr-N>
set -euo pipefail

[[ $# == 1 ]] || { echo 'Expected one worktree name' >&2; exit 2; }
name=${1#refs/heads/}
if [[ $name == -* ]] || ! git check-ref-format "refs/heads/$name"; then
  echo 'Invalid worktree name' >&2
  exit 2
fi

# Use the registered primary checkout, not the caller's working directory.
IFS= read -r -d '' first < <(git worktree list --porcelain -z)
main=${first#worktree }
[[ -e "$main/.git" ]] || { echo 'Missing primary checkout' >&2; exit 1; }
parent=${main%/*}
if layout=$(git config --local --get worktree.layout); then
  [[ $layout == normalized ]] || { echo 'Unknown worktree.layout' >&2; exit 2; }
  home=$parent/worktrees
elif [[ $? != 1 ]]; then
  echo 'Cannot read worktree.layout' >&2
  exit 1
elif [[ $parent == *-worktrees ]]; then
  home=$parent
else
  home=$main-worktrees
fi
printf '%s/%s\n' "$home" "$name"
