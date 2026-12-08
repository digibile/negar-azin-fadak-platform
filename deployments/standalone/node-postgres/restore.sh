#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$SCRIPT_DIR/../../.." && pwd)"
cd "$ROOT"
fail(){ echo "ERROR: $*" >&2; exit 1; }
[[ -f .env ]] || fail ".env not found; restore requires the target installation configuration."
[[ $# -ge 1 && $# -le 2 ]] || fail "Usage: $0 backups/sookar-db-<timestamp>.dump [backups/sookar-media-<timestamp>.tar.gz]"
dump="$1"
media="${2:-}"
[[ -f "$dump" && -s "$dump" ]] || fail "Database dump does not exist or is empty."
if [[ -n "$media" ]]; then
  [[ -f "$media" && -s "$media" ]] || fail "Media archive does not exist or is empty."
  if tar -tzf "$media" | grep -Eq '(^/|(^|/)\.\.(/|$))'; then fail "Unsafe path found in media archive."; fi
fi
set -a
. ./.env
set +a
pg_restore -l "$dump" >/dev/null || fail "The selected file is not a valid PostgreSQL custom-format dump."
echo "DANGER: This replaces all data in database '$POSTGRES_DB'."
read -r -p "Type RESTORE-$POSTGRES_DB to continue: " confirm
[[ "$confirm" == "RESTORE-$POSTGRES_DB" ]] || fail "Confirmation did not match; nothing changed."
echo "Creating a safety backup of the current installation before restore..."
"$SCRIPT_DIR/backup.sh"
echo "Stopping application services..."
docker compose -f docker-compose.production.yml stop api notification-worker web
docker compose -f docker-compose.production.yml up -d postgres
until docker compose -f docker-compose.production.yml exec -T postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; do sleep 2; done
echo "Restoring PostgreSQL database..."
docker compose -f docker-compose.production.yml exec -T postgres pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges - < "$dump"
if [[ -n "$media" ]]; then
  echo "Restoring media volume..."
  docker compose -f docker-compose.production.yml run --rm -T --no-deps --entrypoint sh api -c 'mkdir -p /app/media && find /app/media -mindepth 1 -delete && tar -C /app -xzf -' < "$media"
fi
echo "Starting application services..."
docker compose -f docker-compose.production.yml up -d api notification-worker web
for attempt in $(seq 1 60); do
  if curl --fail --silent http://127.0.0.1:4000/health >/dev/null; then
    echo "Restore completed; API health check passed."
    exit 0
  fi
  sleep 5
done
docker compose -f docker-compose.production.yml logs --tail=120 >&2
fail "Restore finished but API health check failed. Review logs before further changes."
