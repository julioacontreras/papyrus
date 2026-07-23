#!/usr/bin/env bash
# Boots all four Node services on a single Render host. The gateway is the only
# public surface (it listens on Render's $PORT); the other three bind to their
# fixed localhost ports, which is exactly where the gateway's default
# *_SERVICE_URL values point — so no inter-service URLs need to be configured.
#
# Why one host: service-api runs @papyrus/auth in-process and opens auth.db, and
# service-auth opens the same auth.db. On separate hosts with ephemeral SQLite
# each would get its own file and the subscription tier would never line up.
#
# DATABASE_URL is set per process (never globally): auth and notes own different
# SQLite files. Paths are relative to each service's prisma/schema.prisma, both
# resolving to the repo-root *.db files.
set -euo pipefail

pids=()
cleanup() {
  trap - EXIT INT TERM
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
}
trap cleanup EXIT INT TERM

(cd service-auth     && DATABASE_URL="file:../../auth.db"  PORT=6010 node dist/server.js) &
pids+=($!)
(cd service-notes    && DATABASE_URL="file:../../notes.db" PORT=6020 node dist/server.js) &
pids+=($!)
(cd service-payments && PORT=6030 node dist/server.js) &
pids+=($!)

# The gateway runs in the foreground on Render's $PORT. Its in-process
# @papyrus/auth needs auth.db, so it gets the same DATABASE_URL as service-auth.
cd service-api
DATABASE_URL="file:../../auth.db" PORT="${PORT:-6000}" node dist/server.js
