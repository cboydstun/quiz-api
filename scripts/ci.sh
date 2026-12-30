#!/usr/bin/env bash
# Local CI. There is no GitHub Actions: this script, run by .githooks/pre-push on a push to main (and by
# sluicy's queued gate), is the only automated check between a commit and origin. It checks the working
# tree. It runs what .github/workflows/ci.yml ran before it was retired:
#   install (frozen lockfile), GraphQL codegen drift, drizzle migration drift, typecheck + lint + test, build
#
# Usage: scripts/ci.sh            SKIP_BUILD=1 skips `turbo run build` (a sluicy waiver)
set -uo pipefail
cd "$(dirname "$0")/.."

# A queued gate gets a bare PATH: find this machine's Node 24 and pnpm.
. scripts/toolchain.sh

# The version Vercel builds with. A pass on another major proves little: Node 26 is what broke deploys.
want="$(cat .nvmrc)"
have="$(node -p 'process.versions.node.split(".")[0]' 2> /dev/null || echo none)"
if [ "$have" != "$want" ]; then
  echo "✗ Node $want is required, found $have"
  exit 1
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
