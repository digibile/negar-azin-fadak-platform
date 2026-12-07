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
chmod 700 backups
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dump="backups/sookar-db-$stamp.dump"
config="backups/sookar-config-$stamp.env"
media="backups/sookar-media-$stamp.tar.gz"
docker compose -f docker-compose.production.yml exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$dump"
chmod 600 "$dump"
cp .env "$config"
chmod 600 "$config"
if docker compose -f docker-compose.production.yml ps --status running api --format '{{.Name}}' | grep -q .; then
  docker compose -f docker-compose.production.yml exec -T api tar -C /app -czf - media > "$media"
  chmod 600 "$media"
else
  rm -f "$media"
  echo "WARNING: API is not running; media volume was not archived." >&2
fi
printf 'Database backup: %s\nConfiguration backup: %s\n' "$dump" "$config"
[[ ! -f "$media" ]] || printf 'Media backup: %s\n' "$media"
