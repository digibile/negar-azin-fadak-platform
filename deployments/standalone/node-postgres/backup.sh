#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$SCRIPT_DIR/../../.." && pwd)"
cd "$ROOT"
[[ -f .env ]] || { echo ".env not found" >&2; exit 1; }
set -a
. ./.env
set +a
mkdir -p backups
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
docker compose -f docker-compose.production.yml exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "backups/sookar-db-$stamp.dump"
chmod 600 "backups/sookar-db-$stamp.dump"
echo "Database backup created: backups/sookar-db-$stamp.dump"
