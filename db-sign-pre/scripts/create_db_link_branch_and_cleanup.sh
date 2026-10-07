#!/usr/bin/env bash
# Create branch, commit current state, then optionally cleanup workspace.
# Usage: ./create_db_link_branch_and_cleanup.sh [--dry-run] [--execute-cleanup]

set -euo pipefail

DRY_RUN=1
EXECUTE_CLEANUP=0
for arg in "$@"; do
  case "$arg" in
    --execute-cleanup) EXECUTE_CLEANUP=1; DRY_RUN=0 ;;
    --no-dry-run) DRY_RUN=0 ;;
    --dry-run) DRY_RUN=1 ;;
  esac
done

BRANCH=db_link

echo "Creating branch $BRANCH and committing current state..."
git fetch origin || true
git checkout -b "$BRANCH"
git add -A
git commit -m "chore: snapshot before project reset" || echo "no changes to commit"
echo "Pushing branch (remote push may require credentials)..."
git push -u origin "$BRANCH" || echo "git push failed or requires authentication"

if [ "$EXECUTE_CLEANUP" -eq 1 ]; then
  echo "Executing cleanup: removing all files except .github and kpt.md"
  # Safety: double-check
  read -p "Are you sure? This will delete files irreversibly in this checkout. Type YES to continue: " yn
  if [ "$yn" != "YES" ]; then
    echo "Aborted by user."; exit 1
  fi

  shopt -s extglob
  for entry in .* *; do
    if [ "$entry" = ".github" ] || [ "$entry" = "kpt.md" ] || [ "$entry" = "." ] || [ "$entry" = ".." ]; then
      continue
    fi
    echo "Removing: $entry"
    rm -rf -- "$entry"
  done

  echo "Cleanup complete. Commit the removal as needed."
  git add -A
  git commit -m "chore: remove all files except .github and kpt.md for new project" || echo "no changes to commit"
  echo "Push cleanup commit if desired: git push"
fi

echo "Done."
