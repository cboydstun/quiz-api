#!/usr/bin/env bash
# Local CI. There is no GitHub Actions: this script, run by .githooks/pre-push on a push to main (and by
# sluicy's queued gate), is the only automated check between a commit and origin. It checks the working
# tree. It runs what .github/workflows/ci.yml ran before it was retired:
#   install (frozen lockfile), GraphQL codegen drift, drizzle migration drift, typecheck + lint + test, build
#
# Usage: scripts/ci.sh            SKIP_BUILD=1 skips `turbo run build` (a sluicy waiver)
set -uo pipefail
cd "$(dirname "$0")/.."

# A queued gate gets a bare PATH. Put this machine's Node 24 (fnm's default, then nvm's, then Homebrew) on it.
for d in /opt/homebrew/bin /usr/local/bin "$HOME/.nvm/versions/node/$(cat .nvmrc 2> /dev/null)/bin" \
         "$HOME/.local/share/fnm/aliases/default/bin"; do
  [ -d "$d" ] && PATH="$d:$PATH"
done
export PATH
# pnpm at the version package.json pins (packageManager), through corepack when it is there.
if command -v corepack > /dev/null; then
  pnpm() { COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm "$@"; }
fi

ERRORS=0
step() {
  local name="$1"
  shift
  echo "  \$ $*"
  local t0=$SECONDS
  if "$@"; then
    echo "✓ $name ($((SECONDS - t0))s)"
  else
    echo "✗ $name ($((SECONDS - t0))s)"
    ERRORS=$((ERRORS + 1))
  fi
}

# The generated resolver types and the drizzle migrations are committed: regenerating must change nothing.
drift() {
  local dir="$1"
  shift
  "$@" || return 1
  if ! git diff --quiet -- "$dir" || [ -n "$(git ls-files --others --exclude-standard -- "$dir")" ]; then
    git status --short -- "$dir"
    echo "  regenerate and commit $dir"
    return 1
  fi
}

echo "quiz-api local CI ($(node --version 2> /dev/null || echo 'no node'))"
step "pnpm install (frozen lockfile)" pnpm install --frozen-lockfile
step "GraphQL types are current" drift packages/graphql/src/generated pnpm --filter @quiz/graphql codegen
step "drizzle migrations are current" drift packages/db/drizzle pnpm --filter @quiz/db generate
step "typecheck, lint, test" pnpm exec turbo run typecheck lint test --output-logs=errors-only
if [ -z "${SKIP_BUILD:-}" ]; then
  # A valid URL that resolves to nothing: the pages' server reads catch their own errors, so the build
  # proves they render without a live database.
  step "build" env DATABASE_URL=postgres://ci:ci@127.0.0.1:5432/ci JWT_SECRET=ci-build-only-secret \
    pnpm exec turbo run build --output-logs=errors-only
fi

if [ "$ERRORS" -gt 0 ]; then
  echo "✗ $ERRORS check(s) failed"
  exit 1
fi
echo "✓ All checks passed"
