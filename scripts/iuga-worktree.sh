#!/usr/bin/env bash
# iuga-worktree.sh — create and provision an IUGA development worktree.
#
# Usage:
#   iuga-worktree.sh <branch> [start-point] [dest-dir]
#
# Existing branches use the current checkout as their source. New branches
# require an explicit start-point and must follow <type>/<short-description>
# with lowercase words joined by hyphens (see branch-name-rules.sh; existing
# branches are not name-checked). Environment words (production, staging, prod)
# are allowed in IUGA branch names; artifact words (prototype, plan) are not.
# worktree-path.sh selects the default destination. Set IUGA_CONTEXT_REPO
# when the private context lives outside the expected sibling directory.
#
# Beyond `git worktree add`, the script provisions what the checkout needs to
# run immediately: dependencies, links to the private iuga-context checkout,
# and a copy of the source checkout's backend env files
# (backend/env/.env*) so the API boots without manual env setup.

set -euo pipefail

BRANCH="${1:-}"
START="${2:-}"
DEST="${3:-}"

usage() {
  echo "usage: iuga-worktree.sh <branch> [start-point] [dest-dir]" >&2
  exit 2
}

[ -n "$BRANCH" ] || usage

command -v git >/dev/null 2>&1 || { echo "ERROR: git is required" >&2; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "ERROR: npm is required" >&2; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "ERROR: python3 is required" >&2; exit 1; }

# shared branch-name convention (scripts/branch-name-rules.sh)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/branch-name-rules.sh"

# IUGA branches legitimately reference deployment environments (production,
# staging, prod), so only artifact words stay banned here: a branch must not be
# named after the process around the work (a prototype run, a plan).
BRANCH_NAME_BANNED_WORDS='prototype|plan'

# main checkout root — resolves correctly even when run from inside a linked worktree
# (git-common-dir always points at the main checkout's .git), so every worktree lands in the same home
REPO_ROOT="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
[ -f "$REPO_ROOT/frontend/package-lock.json" ] && [ -f "$REPO_ROOT/backend/package-lock.json" ] || {
  echo "ERROR: this is not an IUGA checkout: package lockfiles are missing" >&2
  exit 1
}

REPO_PARENT="$(dirname "$REPO_ROOT")"
CONTEXT_PARENT="$REPO_PARENT"
case "$(basename "$REPO_PARENT")" in
  *-worktrees) CONTEXT_PARENT="$(dirname "$REPO_PARENT")" ;;
esac
CONTEXT_REPO="${IUGA_CONTEXT_REPO:-$CONTEXT_PARENT/iuga-context}"
[ -r "$CONTEXT_REPO/AGENTS.md" ] && [ -d "$CONTEXT_REPO/system-map" ] || {
  echo "ERROR: expected AGENTS.md and system-map/ in $CONTEXT_REPO" >&2
  echo "       clone iuga-context there or set IUGA_CONTEXT_REPO" >&2
  exit 1
}
CONTEXT_REPO="$(cd "$CONTEXT_REPO" && pwd -P)"

if [ -z "$DEST" ]; then
  DEST=$(bash "$SCRIPT_DIR/worktree-path.sh" "$BRANCH")
fi
DEST="$(python3 -c 'import os,sys; print(os.path.abspath(sys.argv[1]))' "$DEST")"

[ ! -e "$DEST" ] || {
  echo "ERROR: $DEST already exists" >&2
  exit 1
}

if git show-ref --verify --quiet "refs/heads/$BRANCH"; then
  WORKTREE_ARGS=(git worktree add "$DEST" "$BRANCH")
else
  [ -n "$START" ] || {
    echo "ERROR: branch '$BRANCH' does not exist; pass a start-point" >&2
    exit 2
  }
  validate_new_branch_name "$BRANCH" || exit 2
  WORKTREE_ARGS=(git worktree add -b "$BRANCH" "$DEST" "$START")
fi

echo "== creating IUGA worktree: $DEST"
"${WORKTREE_ARGS[@]}"

for path in context AGENTS.md docs/system-map; do
  if [ -e "$DEST/$path" ] || [ -L "$DEST/$path" ]; then
    echo "ERROR: refusing to replace $DEST/$path" >&2
    exit 1
  fi
done

if [ "${IUGA_SKIP_INSTALL:-0}" != "1" ]; then
  echo "== installing root dependencies"
  npm ci --prefix "$DEST"
  echo "== installing backend dependencies"
  npm ci --prefix "$DEST/backend"
  echo "== installing frontend dependencies"
  npm ci --prefix "$DEST/frontend"
fi

if [ "${IUGA_SKIP_ENV:-0}" != "1" ]; then
  echo "== copying backend env"
  SRC_ENV_DIR="$REPO_ROOT/backend/env"
  DEST_ENV_DIR="$DEST/backend/env"
  if [ -d "$SRC_ENV_DIR" ]; then
    mkdir -p "$DEST_ENV_DIR"
    copied_env=0
    for src_env in "$SRC_ENV_DIR"/.env*; do
      [ -e "$src_env" ] || continue
      base="$(basename "$src_env")"
      case "$base" in
        *.example) continue ;;
      esac
      cp "$src_env" "$DEST_ENV_DIR/$base"
      copied_env=1
    done
    if [ "$copied_env" -eq 0 ]; then
      echo "   WARNING: no backend env files in $SRC_ENV_DIR — copy backend/.env.example to backend/env/.env.dev" >&2
    fi
  else
    echo "   WARNING: $SRC_ENV_DIR not found — backend env was not copied" >&2
  fi
fi

echo "== linking private IUGA context"
EXCLUDE_FILE="$(git -C "$DEST" rev-parse --git-path info/exclude)"
case "$EXCLUDE_FILE" in
  /*) ;;
  *) EXCLUDE_FILE="$DEST/$EXCLUDE_FILE" ;;
esac
mkdir -p "$(dirname "$EXCLUDE_FILE")"
touch "$EXCLUDE_FILE"
if ! awk '$0 == "AGENTS.md" { found = 1 } END { exit !found }' "$EXCLUDE_FILE"; then
  printf '\n# Private IUGA agent instructions\nAGENTS.md\n' >> "$EXCLUDE_FILE"
fi
if ! awk '$0 == "context" { found = 1 } END { exit !found }' "$EXCLUDE_FILE"; then
  printf 'context\n' >> "$EXCLUDE_FILE"
fi

if ! grep -Fxq '/docs/system-map' "$EXCLUDE_FILE"; then
  printf '\n# Private IUGA system map\n/docs/system-map\n' >> "$EXCLUDE_FILE"
fi
mkdir -p "$DEST/docs"
ln -s "$CONTEXT_REPO" "$DEST/context"
ln -s context/AGENTS.md "$DEST/AGENTS.md"
ln -s ../context/system-map "$DEST/docs/system-map"

# Manual review removal needs the original target, not the current shell's context setting.
GIT_DIR_PATH=$(git -C "$DEST" rev-parse --absolute-git-dir)
( set -C; printf '%s\n' "$CONTEXT_REPO" > "$GIT_DIR_PATH/iuga-context-target" )

printf '\n== IUGA worktree ready: %s\n' "$DEST"
printf '   cd %q\n' "$DEST"
