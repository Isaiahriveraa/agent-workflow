#!/usr/bin/env bash
# Remove a verified linked checkout and its exact merged tip. Never prune other registrations.
set -euo pipefail
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$SCRIPT_DIR/worktree-lib.sh"

usage() { echo 'usage: cleanup-worktree.sh [--force] [--no-remote] <branch>' >&2; exit 2; }
force=0 no_remote=0 expected_path='' expected_head=''
while [[ $# -gt 1 ]]; do
  case $1 in
    --no-remote) no_remote=1 ;;
    --force) force=1 ;;
    --expected)
      [[ $# == 4 && $no_remote == 1 && $force == 0 && -n $2 && -n $3 ]] || usage
      expected_path=$2 expected_head=$3; shift 2 ;;
    *) usage ;;
  esac
  shift
done
[[ $# == 1 && $1 != -* ]] || usage
branch=$1
if ! worktree_cleanup_eligible . "$branch" "$expected_path" "$force"; then
  worktree_explain_retention "$branch"
  exit 1
fi
if [[ -n $expected_head && $WT_HEAD != "$expected_head" ]]; then
  echo 'Branch changed since the cleanup report. Keeping checkout.' >&2
  exit 1
fi
# Recheck registration after the network lookup. Never substitute a different checkout.
path=$WT_PATH
worktree_registered . "$branch" && [[ $path == "$WT_PATH" && $(git -C "$path" rev-parse HEAD) == "$WT_HEAD" ]] || exit 1
current=$(git rev-parse --show-toplevel)
[[ $current != "$path" ]] || { echo 'Run from another checkout.' >&2; exit 1; }
if [[ $force == 1 ]]; then
  git worktree remove --force "$path"
else
  git worktree remove "$path"
fi

# Compare-and-delete also handles squash merges without discarding a newly advanced ref.
checked_out=$(git for-each-ref --format='%(worktreepath)' "refs/heads/$branch")
if [[ -n $checked_out ]]; then
  echo 'Branch checked out again; retaining local ref.' >&2
  exit 1
fi
git update-ref --no-deref -d "refs/heads/$branch" "$WT_HEAD"

# Only remove empty group folders beneath the main checkout's parent.
stop=$(dirname "$WT_MAIN")
parent=$(dirname "$path")
while [[ $parent == "$stop"/* ]] && rmdir "$parent" 2>/dev/null; do parent=$(dirname "$parent"); done

# Remote deletion is a separate interactive action, never a batch option.
if [[ $no_remote == 0 && -t 0 ]] && git show-ref --verify --quiet "refs/remotes/origin/$branch"; then
  fetch_url=$(git remote get-url origin)
  push_urls=$(git remote get-url --push --all origin)
  [[ $push_urls == "$fetch_url" ]] || { echo 'Keeping remote: push target differs from origin.' >&2; exit 1; }
  read -r -p "Delete remote branch origin/$branch at $WT_HEAD? [y/N] " answer || answer=''
  if [[ $answer == [yY] ]]; then
    git push --force-with-lease="refs/heads/$branch:$WT_HEAD" origin ":refs/heads/$branch"
  fi
fi
