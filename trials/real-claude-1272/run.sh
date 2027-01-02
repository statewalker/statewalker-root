#!/usr/bin/env bash
# Tables from files with real Claude (statewalker-root#1272), in the kitchen sink application.
#   run.sh <work folder> <out folder>
# MODEL_ENDPOINT (http://127.0.0.1:8790/v1), MODEL (sonnet, the assistant), FAST_MODEL (haiku, fills tables),
# ONLY=<parts of step names, by commas> runs some steps.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1" "$2"
work=$(cd "$1" && pwd)
export OUT; OUT=$(cd "$2" && pwd)
export MODEL_ENDPOINT=${MODEL_ENDPOINT:-http://127.0.0.1:8790/v1} MODEL=${MODEL:-sonnet} FAST_MODEL=${FAST_MODEL:-haiku}
# the tables with their grid (PR 1244), on main 4bd9aa4d
COMMIT=${COMMIT:-e2a1e7757cdd5e7c5255c2950b6edcf59f4521ba}
at="$work/platform"
if [ ! -f "$at/.built" ]; then
  [ -d "$at/.git" ] || git init -q "$at"
  git -C "$at" fetch -q --depth 1 "${REPO:-https://github.com/statewalker/statewalker-platform}" "$COMMIT"
  git -C "$at" checkout -q FETCH_HEAD
  (cd "$at" && pnpm install --frozen-lockfile \
    && pnpm --filter "@statewalker/kitchen-sink.app^..." run build) > "$OUT/build.log" 2>&1
  touch "$at/.built"
fi
# the fixes this trial led to, applied once
if [ ! -f "$at/.patched" ] && ls "$here"/*.patch >/dev/null 2>&1; then
  (cd "$at" && git apply "$here"/*.patch \
    && pnpm --filter @statewalker/fragment.extractions --filter @statewalker/fragment.assistant run build) >> "$OUT/build.log" 2>&1
  touch "$at/.patched"
fi
mkdir -p "$at/apps/kitchen-sink/real"
cp "$here"/scripts/*.ts "$at/apps/kitchen-sink/real/"
cd "$at/apps/kitchen-sink" && node real/tables.ts 2>&1 | tee "$OUT/tables.log"
