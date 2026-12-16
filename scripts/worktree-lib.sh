# worktree-lib.sh — shared rules for worktree-status.sh and cleanup-worktree.sh. Source it; do not run it.
#
# Disposable files: ignored entries that are rebuilt or re-provisioned on demand, so they never make a
# worktree count as dirty. Untracked and modified files always count, whatever their name.
#   A pattern without an inner "/" matches an entry's last path component (node_modules matches
#   frontend/node_modules/); a pattern with one matches the whole path (backend/env).
#   Add repository-specific patterns with:  git config --add worktree.disposable '<pattern>'
#
# Base branches: long-lived branches that are never cleaned up. Add more with:
#   git config --add worktree.base '<branch>'

WORKTREE_DEFAULT_DISPOSABLE='node_modules build dist .next .nuxt .turbo .cache .parcel-cache .vite coverage .pytest_cache __pycache__ *.pyc *.log .DS_Store'
WORKTREE_DEFAULT_BASES='main master dev develop'

# worktree_disposable_patterns <repo-path>
worktree_disposable_patterns() {
  local p
  for p in $WORKTREE_DEFAULT_DISPOSABLE; do printf '%s\n' "$p"; done
  git -C "$1" config --get-all worktree.disposable 2>/dev/null || true
}

# worktree_base_branches <repo-path>
worktree_base_branches() {
  local b
  for b in $WORKTREE_DEFAULT_BASES; do printf '%s\n' "$b"; done
  git -C "$1" config --get-all worktree.base 2>/dev/null || true
}

# worktree_is_base <repo-path> <branch>
worktree_is_base() {
  worktree_base_branches "$1" | grep -qxF -- "$2"
}

# worktree_base_refs <repo-path> — the local and origin refs of every base branch that exists.
worktree_base_refs() {
  local b
  while IFS= read -r b; do
    [ -n "$b" ] || continue
    git -C "$1" show-ref --verify --quiet "refs/heads/$b" && printf 'refs/heads/%s\n' "$b"
    git -C "$1" show-ref --verify --quiet "refs/remotes/origin/$b" && printf 'refs/remotes/origin/%s\n' "$b"
  done < <(worktree_base_branches "$1")
  return 0
}

# worktree_in_base <repo-path> <commit> — true when every commit of <commit> is already in a base branch.
worktree_in_base() {
  local refs
  refs=$(worktree_base_refs "$1")
  [ -n "$refs" ] || return 1
  # shellcheck disable=SC2086
  [ -z "$(git -C "$1" rev-list -n1 "$2" --not $refs 2>/dev/null)" ]
}

# worktree_unlanded_commits <repo-path> <commit> [<known-landed-commit>] — commits of <commit> that are
# on no remote, not part of <known-landed-commit> (a merged PR's head), and whose change is not already
# in a base branch (rebased or cherry-picked copies count as landed).
worktree_unlanded_commits() {
  local candidates refs ref c landed exclude=""
  if [ -n "${3:-}" ] && git -C "$1" cat-file -e "$3^{commit}" 2>/dev/null; then exclude=$3; fi
  # shellcheck disable=SC2086
  candidates=$(git -C "$1" rev-list "$2" --not --remotes $exclude 2>/dev/null) || return 0
  [ -n "$candidates" ] || return 0
  refs=$(worktree_base_refs "$1")
  if [ -z "$refs" ]; then printf '%s\n' "$candidates"; return 0; fi
  landed=""
  while IFS= read -r ref; do
    landed="$landed$(git -C "$1" cherry "$ref" "$2" 2>/dev/null | sed -n 's/^- //p')"$'\n'
  done <<< "$refs"
  while IFS= read -r c; do
    printf '%s\n' "$landed" | grep -qxF -- "$c" || printf '%s\n' "$c"
  done <<< "$candidates"
  return 0
}

# worktree_filter_disposable <repo-path> — reads `git status --porcelain --ignored` lines on stdin and
# prints only the ones that still need attention.
worktree_filter_disposable() {
  local patterns line entry name pat keep
  patterns=$(worktree_disposable_patterns "$1")
  while IFS= read -r line || [ -n "$line" ]; do
    [ -n "$line" ] || continue
    case "$line" in
      '!! '*) ;;
      *) printf '%s\n' "$line"; continue ;;
    esac
    entry=${line#!! }
    entry=${entry%/}
    name=${entry##*/}
    keep=1
    while IFS= read -r pat; do
      [ -n "$pat" ] || continue
      pat=${pat%/}
      case "$pat" in
        */*) [[ $entry == $pat ]] && { keep=0; break; } ;;
        *) [[ $name == $pat ]] && { keep=0; break; } ;;
      esac
    done <<< "$patterns"
    [ "$keep" -eq 1 ] && printf '%s\n' "$line"
  done
  return 0
}

# worktree_local_changes <worktree-path> — porcelain lines for local work that cleanup would lose.
worktree_local_changes() {
  git -C "$1" status --porcelain --ignored=matching --untracked-files=normal --ignore-submodules=none \
    | worktree_filter_disposable "$1"
}
