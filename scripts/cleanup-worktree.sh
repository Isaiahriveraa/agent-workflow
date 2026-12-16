#!/usr/bin/env bash
# cleanup-worktree.sh — tear down a merged feature branch: worktree, local branch, remote branch.
#
# Squash merges are invisible to `git branch -d`, so merged-ness is confirmed through the
# branch's GitHub PR state (when `gh` is available) instead of failing halfway.
#
#   cleanup-worktree.sh <branch>          # safe: refuses dirty worktrees, asks before remote delete
#   cleanup-worktree.sh --force <branch>  # allow dirty worktree (discards changes) + -D local delete
#   cleanup-worktree.sh --yes <branch>    # skip the remote-delete confirmation prompt
#   cleanup-worktree.sh --no-remote <branch>  # never touch the remote branch
#
# Ignored build output and dependencies (node_modules and the like) do not block removal; see
# worktree-lib.sh for the list and how a repository extends it.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/worktree-lib.sh"

FORCE=0
YES=0
NO_REMOTE=0
BRANCH=""

for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    --yes) YES=1 ;;
    --no-remote) NO_REMOTE=1 ;;
    -*) echo "unknown flag: $arg" >&2; echo "usage: cleanup-worktree.sh [--force] [--yes|--no-remote] <branch>" >&2; exit 2 ;;
    *) BRANCH="$arg" ;;
  esac
done

if [ -z "$BRANCH" ]; then
  echo "usage: cleanup-worktree.sh [--force] [--yes|--no-remote] <branch>" >&2
  exit 2
fi

if worktree_is_base . "$BRANCH"; then
  echo "ERROR: '$BRANCH' is a base branch; it is never cleaned up." >&2
  exit 1
fi

REPO_ROOT=$(git rev-parse --show-toplevel)

# locate the worktree for this branch, if any
WT_PATH=""
CURRENT_WT_PATH=""
while IFS= read -r -d '' field; do
  case "$field" in
    "worktree "*) CURRENT_WT_PATH=${field#worktree } ;;
    "branch refs/heads/$BRANCH") WT_PATH=$CURRENT_WT_PATH; break ;;
  esac
done < <(git worktree list --porcelain -z)

# Decide how the local branch may be deleted BEFORE removing anything: squash merges are
# invisible to `git branch -d`, so confirm merged-ness through the branch's PR instead of
# failing halfway (worktree already gone, branch still present).
BRANCH_FLAG=""
if git show-ref --verify --quiet "refs/heads/$BRANCH"; then
  if [ "$FORCE" -eq 1 ]; then
    BRANCH_FLAG=-D
  elif git merge-base --is-ancestor "$BRANCH" HEAD 2>/dev/null; then
    BRANCH_FLAG=-d
  elif worktree_in_base . "refs/heads/$BRANCH"; then
    BRANCH_FLAG=-D
  else
    PR_STATE=""
    if command -v gh >/dev/null 2>&1; then
      PR_STATE=$(gh pr view "$BRANCH" --json state --jq .state 2>/dev/null || true)
    fi
    if [ "$PR_STATE" = "MERGED" ]; then
      echo "== '$BRANCH' is not ancestor-merged (squash merge); its PR is MERGED — forcing local delete"
      BRANCH_FLAG=-D
    else
      echo "ERROR: '$BRANCH' is not recognized as merged (squash merges are invisible to git)." >&2
      echo "       Verify its PR is merged, then rerun with --force to delete it anyway." >&2
      exit 1
    fi
  fi
fi

if [ -n "$WT_PATH" ]; then
  if [ "$FORCE" -eq 0 ]; then
    LOCAL_CHANGES=$(worktree_local_changes "$WT_PATH")
    SUBMODULE_CHANGES=""
    while IFS= read -r sub; do
      [ -n "$sub" ] || continue
      changes=$(worktree_local_changes "$WT_PATH/$sub")
      if [ -n "$changes" ]; then
        SUBMODULE_CHANGES="${SUBMODULE_CHANGES}Submodule $sub:"$'\n'"$changes"$'\n'
      fi
    done < <(git -C "$WT_PATH" submodule foreach --quiet --recursive 'echo "$displaypath"')
    if [ -n "$LOCAL_CHANGES$SUBMODULE_CHANGES" ]; then
      echo "ERROR: worktree $WT_PATH has uncommitted changes or ignored local files — preserve them, or rerun with --force to discard." >&2
      printf '%s\n%s\n' "$LOCAL_CHANGES" "$SUBMODULE_CHANGES" >&2
      exit 1
    fi
  fi
  echo "== removing worktree: $WT_PATH"
  if [ "$FORCE" -eq 1 ]; then
    git worktree remove --force "$WT_PATH"
  elif ! REMOVE_ERR=$(git worktree remove "$WT_PATH" 2>&1); then
    # git refuses any worktree with initialized submodules unless forced; the dirty
    # checks above include ignored files and recursive submodule contents, so forcing
    # past that one guard doesn't skip safety.
    case "$REMOVE_ERR" in
      *"containing submodules"*)
        echo "== worktree contains submodules; retrying with --force"
        git worktree remove --force "$WT_PATH"
        ;;
      *)
        echo "$REMOVE_ERR" >&2
        exit 1
        ;;
    esac
  fi
  # Drop the grouping folders (feat/, fix/, ...) the removal left empty, stopping at the main checkout's parent.
  STOP_DIR=$(dirname "$(git worktree list --porcelain | sed -n '1s/^worktree //p')")
  PARENT_DIR=$(dirname "$WT_PATH")
  case "$PARENT_DIR" in
    "$STOP_DIR"/*)
      while [ "$PARENT_DIR" != "$STOP_DIR" ] && rmdir "$PARENT_DIR" 2>/dev/null; do
        PARENT_DIR=$(dirname "$PARENT_DIR")
      done
      ;;
  esac
fi

# delete the merged local branch
if [ -n "$BRANCH_FLAG" ]; then
  echo "== deleting local branch: $BRANCH ($BRANCH_FLAG)"
  git branch "$BRANCH_FLAG" "$BRANCH"
fi

# remote branch — ask first unless --yes
if [ "$NO_REMOTE" -eq 0 ] && git show-ref --verify --quiet "refs/remotes/origin/$BRANCH"; then
  if [ "$YES" -eq 1 ]; then
    echo "== deleting remote branch: origin/$BRANCH"
    git push origin --delete "$BRANCH"
  else
    read -r -p "Delete remote branch origin/$BRANCH? [y/N] " answer || answer=""
    case "$answer" in
      y|Y) git push origin --delete "$BRANCH" ;;
      *) echo "skipping remote branch deletion" ;;
    esac
  fi
fi

git worktree prune
echo "== done. worktree list:"
git worktree list
