#!/usr/bin/env bash
# `pnpm install --frozen-lockfile` with this machine's toolchain. sluicy runs it after a merge that changes
# pnpm-lock.yaml ([deps]) and at `sluicy init`, both with a bare PATH.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/toolchain.sh
pnpm install --frozen-lockfile
