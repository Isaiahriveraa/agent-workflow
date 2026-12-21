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
  local -a patterns
  read -r -a patterns <<< "$WORKTREE_DEFAULT_DISPOSABLE"
  for p in "${patterns[@]}"; do printf '%s\n' "$p"; done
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
  local pending
  pending=$(git -C "$1" rev-list -n1 "$2" --not $refs 2>/dev/null) || return 1
  [ -z "$pending" ]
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

# Manual rmr only. Keep unattended cleanup conservative, including for older checkouts.
iuga_review_changes() (
  set -o pipefail
  local gitdir record line
  gitdir=$(git -C "$1" rev-parse --absolute-git-dir) || return 1
  record=$gitdir/iuga-context-target
  if [[ ! -e $record && ! -L $record ]]; then
    worktree_local_changes "$1"
    return $?
  fi
  cd "$1" || return 1
  [[ -f $record && ! -L $record && ! -L docs ]] || return 1
  [[ -L context && -L AGENTS.md && -L docs/system-map ]] || return 1
  readlink context | cmp -s - "$record" || return 1
  readlink AGENTS.md | cmp -s - <(echo context/AGENTS.md) || return 1
  readlink docs/system-map | cmp -s - <(echo ../context/system-map) || return 1
  worktree_local_changes . | while IFS= read -r line; do
    case "$line" in
      '!! context'|'!! AGENTS.md'|'!! docs/system-map') ;;
      *) printf '%s\n' "$line" ;;
    esac
  done
)

# worktree_local_changes <worktree-path> — porcelain lines for local work that cleanup would lose.
worktree_local_changes() (
  set -o pipefail
  git -C "$1" status --porcelain --ignored=matching --untracked-files=normal --ignore-submodules=none \
    | worktree_filter_disposable "$1"
)

# Bind evidence to origin, not gh's ambient repository or a fork with the same branch name.
worktree_pr_evidence() {
  local repo=$1 branch=$2 default=$3 origin slug expected rows name state oid base fork url extra
  origin=$(git -C "$repo" remote get-url origin) || return 1
  case "$origin" in
    https://github.com/*|ssh://git@github.com/*) slug=${origin#*github.com/} ;;
    git@github.com:*) slug=${origin#git@github.com:} ;;
    *) return 1 ;;
  esac
  slug=${slug%.git}
  [[ $slug =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || return 1
  expected=$(git -C "$repo" config --get "branch.$branch.gh-merge-base") || {
    [[ $? == 1 ]] || return 1
    expected=${default#refs/remotes/origin/}
  }
  [[ -n $expected && $branch != "$expected" ]] || return 1
  rows=$(gh pr list --repo "github.com/$slug" --head "$branch" --state all --limit 2 \
    --json headRefName,state,headRefOid,baseRefName,isCrossRepository,url \
    --jq '.[] | [.headRefName,.state,.headRefOid,.baseRefName,.isCrossRepository,.url] | @tsv') || return 1
  if [[ -z $rows ]]; then WT_STATE=no-pr; return 1; fi
  [[ $rows != *$'\n'* ]] || return 1
  IFS=$'\t' read -r name state oid base fork url extra <<< "$rows"
  [[ $name == "$branch" && $fork == false && $base == "$expected" && -z $extra ]] || return 1
  [[ $url == "https://github.com/$slug/pull/${url##*/}" && ${url##*/} =~ ^[1-9][0-9]*$ ]] || return 1
  case "$state" in
    OPEN) WT_STATE=open; return 1 ;;
    CLOSED) WT_STATE=closed; return 1 ;;
    MERGED) WT_STATE=merged ;;
    *) return 1 ;;
  esac
  if [[ $oid != "$WT_HEAD" ]]; then WT_ACTION=keep-unpushed; return 1; fi
}

# Require a unique linked checkout in this repository. Reject ambiguous paths and stale registrations.
worktree_registered() {
  local repo=$1 branch=$2 listing line path='' count=0 locked=0
  listing=$(git -C "$repo" worktree list --porcelain) || return 1
  WT_MAIN=${listing%%$'\n'*}; WT_MAIN=${WT_MAIN#worktree }
  WT_PATH=''
  while IFS= read -r line; do
    case "$line" in
      'worktree '*) path=${line#worktree } ;;
      "branch refs/heads/$branch") WT_PATH=$path; count=$((count+1)) ;;
      locked*|prunable*) if [[ $path == "$WT_PATH" ]]; then locked=1; fi ;;
    esac
  done <<< "$listing"
  [[ $count == 1 && $locked == 0 && $WT_PATH == /* && $WT_PATH != "$WT_MAIN" && -d $WT_PATH ]] || return 1
  [[ $(git -C "$WT_PATH" rev-parse --show-toplevel) == "$WT_PATH" ]] || return 1
  [[ $(git -C "$WT_PATH" symbolic-ref HEAD) == "refs/heads/$branch" ]] || return 1
  local common
  common=$(git -C "$repo" rev-parse --path-format=absolute --git-common-dir) || return 1
  [[ $(git -C "$WT_PATH" rev-parse --path-format=absolute --git-common-dir) == "$common" ]]
}

# Results are scoped to one call. Only success authorizes automatic local removal.
worktree_cleanup_eligible() {
  local repo=$1 branch=$2 expected_path=${3:-} force=${4:-0} modules default hidden
  WT_STATE=unknown WT_ACTION=keep WT_DETAIL='' WT_HEAD='' WT_PATH=''
  git check-ref-format "refs/heads/$branch" || return 1
  worktree_is_base "$repo" "$branch" && return 1
  worktree_registered "$repo" "$branch" || return 1
  [[ -z $expected_path || $WT_PATH == "$expected_path" ]] || return 1
  default=$(git -C "$repo" symbolic-ref refs/remotes/origin/HEAD) || return 1
  [[ $default == refs/remotes/origin/* && $default != "refs/remotes/origin/$branch" ]] || return 1
  WT_HEAD=$(git -C "$repo" rev-parse --verify "refs/heads/$branch^{commit}") || return 1
  local verified=0
  if worktree_pr_evidence "$repo" "$branch" "$default"; then verified=1; fi
  WT_DETAIL=$(worktree_local_changes "$WT_PATH") || { WT_DETAIL='Local status unavailable'; return 1; }
  [[ $verified == 1 ]] || return 1
  if [[ $force != 1 ]]; then
    # Git status can silently omit edits with assume-unchanged or skip-worktree bits.
    hidden=$(set -o pipefail; git -C "$WT_PATH" ls-files -v | awk '/^[a-zS] / {print}') || return 1
    if [[ -n $hidden ]]; then
      WT_DETAIL="Hidden index entries require manual inspection: $hidden"
      WT_ACTION=keep-dirty
      return 1
    fi
    modules=$(git -C "$WT_PATH" submodule foreach --quiet --recursive '
      printf "Initialized submodule: %s\n" "$displaypath"
      git status --porcelain --ignored=matching --ignore-submodules=none') || return 1
    if [[ -n $modules ]]; then WT_DETAIL="${WT_DETAIL:+$WT_DETAIL$'\n'}$modules"; fi
    if [[ -n $WT_DETAIL ]]; then WT_ACTION=keep-dirty; return 1; fi
  fi
  [[ $(git -C "$WT_PATH" rev-parse HEAD) == "$WT_HEAD" ]] || return 1
  WT_ACTION=cleanup
}

worktree_explain_retention() {
  printf 'Keeping %s: %s (%s). Require a unique matching merged PR and safe linked checkout.\n' "$1" "$WT_STATE" "$WT_ACTION" >&2
  if [[ -n $WT_DETAIL ]]; then printf '%s\n' "$WT_DETAIL" >&2; fi
}
