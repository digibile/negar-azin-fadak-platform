#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
COMPOSE_FILE="docker-compose.production.yml"
ENV_FILE="$ROOT/.env"
EXAMPLE="$ROOT/deploy/sookar/.env.production.example"
PROJECT_NAME="naf-sookar"

log(){ printf '\n[%s] %s\n' "$(date -u +%FT%TZ)" "$*"; }
die(){ printf '\nERROR: %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null 2>&1 || die "Docker is required."
docker compose version >/dev/null 2>&1 || die "Docker Compose v2 is required."
command -v openssl >/dev/null 2>&1 || die "openssl is required."
command -v python3 >/dev/null 2>&1 || die "python3 is required."
docker info >/dev/null 2>&1 || die "Docker daemon is unavailable."
[[ -f "$COMPOSE_FILE" && -f "$EXAMPLE" ]] || die "Run from repository root; compose file or environment template is missing."
[[ -s apps/api/Dockerfile && -s apps/web/Dockerfile && -s pnpm-lock.yaml ]] || die "Application source/build files are incomplete."

FREE_KB="$(df -Pk "$ROOT" | awk 'NR==2 {print $4}')"
(( FREE_KB >= 4*1024*1024 )) || die "At least 4 GiB free disk space is required."

if [[ ! -e "$ENV_FILE" ]]; then
  cp "$EXAMPLE" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  POSTGRES_PASSWORD="$(openssl rand -hex 32)"
  JWT_SECRET="$(openssl rand -hex 48)"
  ADMIN_PASSWORD="$(openssl rand -hex 20)"
  python3 - "$ENV_FILE" "$POSTGRES_PASSWORD" "$JWT_SECRET" "$ADMIN_PASSWORD" <<'PY'
import pathlib, sys
p=pathlib.Path(sys.argv[1])
s=p.read_text()
pg,jwt,admin=sys.argv[2:]
s=s.replace("CHANGE_ME_POSTGRES_PASSWORD", pg)
s=s.replace("CHANGE_ME_JWT_SECRET", jwt)
s=s.replace("CHANGE_ME_ADMIN_PASSWORD", admin)
s=s.replace("postgresql://platform:CHANGE_ME_POSTGRES_PASSWORD@postgres:5432/negara_fadak",
            f"postgresql://platform:{pg}@postgres:5432/negara_fadak")
p.write_text(s)
p.chmod(0o600)
PY
  log "Created .env with generated secrets. Initial admin password is stored only in this protected file."
  log "Retrieve it privately after installation with: awk -F= '/^ADMIN_PASSWORD=/{print \$2}' .env"
else
  log "Existing .env detected; it will not be overwritten."
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
for key in POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD JWT_SECRET ADMIN_EMAIL ADMIN_PASSWORD PUBLIC_ORIGIN DATABASE_URL WEB_PORT; do
  [[ -n "${!key:-}" ]] || die "Required .env value is empty: $key"
done
for key in POSTGRES_PASSWORD JWT_SECRET ADMIN_PASSWORD; do
  case "${!key}" in *CHANGE_ME*|*REPLACE_WITH*) die "Replace placeholder for $key in .env.";; esac
done
[[ "$PUBLIC_ORIGIN" == https://* ]] || die "PUBLIC_ORIGIN must use HTTPS."
[[ "$WEB_PORT" =~ ^[0-9]+$ ]] && (( WEB_PORT > 0 && WEB_PORT < 65536 )) || die "WEB_PORT is invalid."
[[ "$POSTGRES_PASSWORD" =~ ^[A-Za-z0-9._~-]+$ ]] || die "POSTGRES_PASSWORD must be URL-safe."
EXPECTED_DB="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}"
[[ "$DATABASE_URL" == "$EXPECTED_DB" ]] || die "DATABASE_URL does not match PostgreSQL credentials."

docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" config --quiet
log "Preflight passed. No database volume or existing container will be deleted."
log "Starting/rebuilding services. Existing named volumes are retained."
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --build
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" ps

log "Install command finished. Check logs and HTTP endpoints before changing the domain proxy."
log "Logs: docker compose -p $PROJECT_NAME -f $COMPOSE_FILE --env-file .env logs --tail=150"
log "Web: http://127.0.0.1:$WEB_PORT"
log "API: http://127.0.0.1:4000"
