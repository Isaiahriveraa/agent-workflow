#!/usr/bin/env bash
# Report only by default. --clean accepts only freshly verified local candidates.
set -euo pipefail
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$SCRIPT_DIR/worktree-lib.sh"

verbose=0 clean=0 yes=0
for arg in "$@"; do
  case "$arg" in
    -v|--verbose) verbose=1 ;;
    --clean) clean=1 ;;
    --yes) yes=1 ;;
    --delete-remote) echo 'Batch cleanup is local only. Request remote deletion separately.' >&2; exit 2 ;;
    *) echo 'usage: worktree-status.sh [-v] [--clean [--yes]]' >&2; exit 2 ;;
  esac
done

listing=$(git worktree list --porcelain)
main_path=${listing%%$'\n'*}; main_path=${main_path#worktree }
branches=() paths=() heads=()
report() {
  local state changes=- action=keep detail='' label=${branch:-'(detached)'}
  if [[ $path == "$main_path" ]]; then
    state=main; action=-
  elif [[ -z $branch ]]; then
    state=detached
  elif worktree_is_base "$main_path" "$branch"; then
    state=base; action=-
  else
    if worktree_cleanup_eligible "$main_path" "$branch" "$path" 0 2>/dev/null; then
      branches+=("$branch"); paths+=("$path"); heads+=("$WT_HEAD")
    fi
    state=$WT_STATE action=$WT_ACTION detail=$WT_DETAIL
    if [[ $state == no-pr ]] && worktree_in_base "$path" HEAD; then state=in-base; fi
    if [[ -n $detail ]]; then
      changes=$(printf '%s\n' "$detail" | wc -l | tr -d ' ')
    elif [[ -n $WT_HEAD ]]; then
      changes=clean
    fi
  fi
  printf '%-8s %-40s %-6s %-13s %s\n' "$state" "$label" "$changes" "$action" "$path"
  if [[ $verbose == 1 && -n $detail ]]; then printf '%s\n' "$detail" | sed 's/^/           /'; fi
}

path='' branch=''
while IFS= read -r line; do
  case "$line" in
    'worktree '*) path=${line#worktree } ;;
    'branch refs/heads/'*) branch=${line#branch refs/heads/} ;;
    '') if [[ -n $path ]]; then report; fi; path='' branch='' ;;
  esac
done <<< "$listing"$'\n'

[[ $clean == 1 ]] || exit 0
if [[ ${#branches[@]} == 0 ]]; then echo 'Nothing to clean up.'; exit 0; fi
printf 'Ready to remove %s worktree(s) and their local branches:\n' "${#branches[@]}"
printf '  %s\n' "${branches[@]}"
if [[ $yes != 1 ]]; then
  read -r -p 'Proceed? [y/N] ' answer </dev/tty || answer=''
  [[ $answer == [yY] ]] || { echo 'Nothing removed.'; exit 0; }
fi
failed=0
for i in "${!branches[@]}"; do
  branch=${branches[$i]}
  if (cd "$main_path" && bash "$SCRIPT_DIR/cleanup-worktree.sh" --no-remote \
      --expected "${paths[$i]}" "${heads[$i]}" "$branch" </dev/null); then
    printf 'removed  %s\n' "$branch"
  else
    printf 'FAILED   %s\n' "$branch" >&2
    failed=1
  fi
done
exit "$failed"
