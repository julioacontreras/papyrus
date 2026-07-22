#!/usr/bin/env bash
# Runs service-auth, service-api, service-payments, service-notes and service-analytics in dev mode (tsx watch).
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

# Stripe webhooks (run in another terminal, once per machine login):
#   stripe listen --forward-to localhost:6030/api/payments/webhook
# then paste the printed whsec_... into service-payments/.env.local as
# STRIPE_WEBHOOK_SECRET and restart payments. Without it the webhook returns
# 503 and PRO only activates via the 20s reconcile fallback on /billing/success.

start "auth" "service-auth"
start "api" "service-api"
start "payments" "service-payments"
start "notes" "service-notes"
start "analytics" "service-analytics"

echo "Services running. Press Ctrl+C to stop."
wait
