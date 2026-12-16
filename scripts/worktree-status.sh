#!/usr/bin/env bash
# worktree-status.sh — one line per worktree: whether its work landed, its local changes, and the cleanup
# it qualifies for. Optionally removes every worktree that qualifies.
#
#   worktree-status.sh                  # report; run from any checkout of the repository
#   worktree-status.sh -v               # also list the files that make each worktree dirty
#   worktree-status.sh --clean          # report, then remove every "cleanup" worktree and its local branch
#   worktree-status.sh --clean --yes    # same, without the confirmation prompt
#   worktree-status.sh --clean --delete-remote   # also delete their origin branches
#
# Columns: STATE BRANCH CHANGES ACTION PATH
#   STATE    merged   GitHub reports the branch's PR as merged
#            in-base  every commit is already in a base branch (main, master, dev, develop, worktree.base)
#            open | closed | no-pr
#            unknown  gh is unavailable or failed
#            base | main | detached
#   CHANGES  "clean", or the number of entries that cleanup would lose. Ignored build output and
#            dependencies do not count (see worktree-lib.sh for the list and how to extend it).
#   ACTION   cleanup        landed, clean, nothing unpushed: safe to remove
#            keep-dirty     landed, but holds local changes: review them, do not force
#            keep-unpushed  PR merged, but the branch has commits that were never pushed or landed
#            keep           anything else

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/worktree-lib.sh"

VERBOSE=0
CLEAN=0
YES=0
DELETE_REMOTE=0
usage() { echo "usage: worktree-status.sh [-v] [--clean [--yes] [--delete-remote]]" >&2; exit 2; }
for arg in "$@"; do
  case "$arg" in
    -v|--verbose) VERBOSE=1 ;;
    --clean) CLEAN=1 ;;
    --yes) YES=1 ;;
    --delete-remote) DELETE_REMOTE=1 ;;
    *) usage ;;
  esac
done

main_path=""
path=""
branch=""
detached=0
cleanup_branches=""

prs=""
prs_ok=0
load_prs() {
  command -v gh >/dev/null 2>&1 || return 0
  if prs=$(cd "$main_path" && gh pr list --state all --limit 1000 \
      --json headRefName,state,headRefOid \
      --jq '.[] | [.headRefName, .state, .headRefOid] | @tsv' 2>/dev/null); then
    prs_ok=1
  fi
}

# Prints "<state> <head-oid>" for the branch's most recent PR.
pr_for() {
  if [ "$prs_ok" -ne 1 ]; then echo "unknown -"; return; fi
  local row
  row=$(printf '%s\n' "$prs" | awk -F'\t' -v h="$1" '$1 == h { print $2 " " $3; exit }')
  case "$row" in
    MERGED*) echo "merged ${row#* }" ;;
    OPEN*) echo "open ${row#* }" ;;
    CLOSED*) echo "closed ${row#* }" ;;
    "") echo "no-pr -" ;;
    *) echo "unknown -" ;;
  esac
}

# True when the worktree's HEAD holds commits that exist nowhere else: not in the merged PR, not on any
# remote, and with no matching change in a base branch.
has_unpushed() {
  local head oid=$2
  head=$(git -C "$1" rev-parse HEAD)
  [ "$head" = "$oid" ] && return 1
  if [ "$oid" != "-" ] && git -C "$1" merge-base --is-ancestor "$head" "$oid" 2>/dev/null; then return 1; fi
  [ -n "$(worktree_unlanded_commits "$1" HEAD "$oid")" ]
}

report() {
  local state="" label changes="-" action="keep" detail=""
  if [ "$path" = "$main_path" ]; then
    state=main; label=${branch:-"(detached)"}; action=-
  elif [ "$detached" -eq 1 ] || [ -z "$branch" ]; then
    state=detached; label="(detached)"
  elif worktree_is_base "$main_path" "$branch"; then
    state=base; label=$branch; action=-
  else
    label=$branch
    local pr oid
    pr=$(pr_for "$branch")
    state=${pr%% *}
    oid=${pr#* }
    if [ "$state" != merged ] && [ "$state" != open ] && worktree_in_base "$path" HEAD; then
      state=in-base
    fi
    detail=$(worktree_local_changes "$path")
    if [ -z "$detail" ]; then changes=clean; else changes=$(printf '%s\n' "$detail" | wc -l | tr -d ' '); fi
    case "$state" in
      merged|in-base)
        if [ "$state" = merged ] && has_unpushed "$path" "$oid"; then
          action=keep-unpushed
        elif [ "$changes" = clean ]; then
          action=cleanup
          cleanup_branches="$cleanup_branches$branch"$'\n'
        else
          action=keep-dirty
        fi
        ;;
    esac
  fi
  printf '%-8s %-40s %-6s %-13s %s\n' "$state" "$label" "$changes" "$action" "$path"
  if [ "$VERBOSE" -eq 1 ] && [ -n "$detail" ]; then
    printf '%s\n' "$detail" | sed 's/^/           /'
  fi
}

main_path=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
load_prs

while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in
    worktree\ *) path=${line#worktree } ;;
    branch\ refs/heads/*) branch=${line#branch refs/heads/} ;;
    detached) detached=1 ;;
    "")
      if [ -n "$path" ]; then report; fi
      path=""
      branch=""
      detached=0
      ;;
  esac
done < <(git worktree list --porcelain; echo)

[ "$CLEAN" -eq 1 ] || exit 0

if [ -z "$cleanup_branches" ]; then
  echo
  echo "Nothing to clean up."
  exit 0
fi

count=$(printf '%s' "$cleanup_branches" | grep -c .)
echo
echo "Ready to remove $count worktree(s) and their local branches:"
printf '%s' "$cleanup_branches" | sed 's/^/  /'
if [ "$DELETE_REMOTE" -eq 1 ]; then echo "Their origin branches will be deleted too."; fi
if [ "$YES" -ne 1 ]; then
  read -r -p "Proceed? [y/N] " answer </dev/tty || answer=""
  case "$answer" in
    y|Y) ;;
    *) echo "Nothing removed."; exit 0 ;;
  esac
fi

remote_flag=--no-remote
[ "$DELETE_REMOTE" -eq 1 ] && remote_flag=--yes
failed=0
while IFS= read -r b; do
  [ -n "$b" ] || continue
  if out=$(cd "$main_path" && bash "$SCRIPT_DIR/cleanup-worktree.sh" "$remote_flag" "$b" 2>&1 </dev/null); then
    echo "removed  $b"
  else
    echo "FAILED   $b" >&2
    printf '%s\n' "$out" | sed 's/^/         /' >&2
    failed=1
  fi
done <<< "$cleanup_branches"
exit "$failed"
