#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$SCRIPT_DIR/../../.." && pwd)"
cd "$ROOT"
[[ -f .env ]] || { echo ".env not found; run install.sh first." >&2; exit 1; }
echo "Creating database backup before upgrade..."
"$SCRIPT_DIR/backup.sh"
echo "Rebuilding services from the supplied package source..."
docker compose -f docker-compose.production.yml up -d --build
echo "Waiting for API health..."
for attempt in $(seq 1 60); do
  if curl --fail --silent http://127.0.0.1:4000/health >/dev/null; then
    echo "Upgrade health check passed."
    exit 0
  fi
  sleep 5
done
echo "Upgrade health check failed. Keep the database backup and previous package; inspect logs before attempting recovery." >&2
docker compose -f docker-compose.production.yml logs --tail=150 >&2
exit 1
