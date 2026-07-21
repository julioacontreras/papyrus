#!/usr/bin/env bash
# Runs service-auth and service-api in dev mode (tsx watch).
# Usage: ./run-services.sh
set -euo pipefail
set -m # job control: each service gets its own process group

ROOT="$(cd "$(dirname "$0")" && pwd)"
PIDS=()

cleanup() {
  trap - EXIT INT TERM
  echo ""
  echo "Stopping services..."
  for pid in "${PIDS[@]}"; do
    kill -TERM -- "-$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

start() {
  local name="$1"
  local dir="$ROOT/$2"
  echo "Starting $name..."
  (cd "$dir" && npm run dev 2>&1 | sed "s/^/[$name] /") &
  PIDS+=($!)
}

start "auth" "service-auth"
start "api" "service-api"

echo "Services running. Press Ctrl+C to stop."
wait
