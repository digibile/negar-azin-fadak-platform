#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="${SOOKAR_ROOT:-/home/sookar/domains/sookar.ir/negar-platform}"
SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MANIFEST="$SOURCE_DIR/RELEASE-MANIFEST.txt"

if [[ ! -f "$MANIFEST" ]]; then
  echo "ERROR: RELEASE-MANIFEST.txt not found. Extract the full release ZIP first."
  exit 1
fi

RELEASE_ID="$(awk -F= '$1=="release_id"{print $2; exit}' "$MANIFEST")"
if [[ -z "$RELEASE_ID" || ! "$RELEASE_ID" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "ERROR: invalid release_id in manifest"
  exit 1
fi

for required in "package.json" "pnpm-lock.yaml" "apps/api/dist/server.js" "apps/api/dist/migrate.js" "database/migrations/168_one_time_human_check_challenges.sql" "database/migrations/169_human_check_answer_hash.sql" "start-staged.sh" "stop-staged.sh"; do
  if [[ ! -e "$SOURCE_DIR/$required" ]]; then
    echo "ERROR: required release file is missing: $required"
    exit 1
  fi
done

STANDALONE_SERVER="$(find "$SOURCE_DIR/apps/web/.next/standalone" -type f -path '*/apps/web/server.js' -print -quit 2>/dev/null || true)"
if [[ -z "$STANDALONE_SERVER" ]]; then
  echo "ERROR: Next.js standalone server was not found in the release package"
  exit 1
fi

TARGET="$ROOT/releases/$RELEASE_ID"
if [[ -e "$TARGET" ]]; then
  echo "ERROR: release already exists; refusing to overwrite: $TARGET"
  exit 1
fi

mkdir -p "$ROOT/releases" "$TARGET"
tar -C "$SOURCE_DIR" --exclude=".env" --exclude="*/.env" --exclude=".git" -cf - . | tar -C "$TARGET" -xf -

if [[ ! -f "$TARGET/apps/api/dist/server.js" ]] ||
   ! find "$TARGET/apps/web/.next/standalone" -type f -path '*/apps/web/server.js' -print -quit | grep -q .; then
  echo "ERROR: staged release validation failed; previous release was not touched"
  exit 1
fi

if ! command -v corepack >/dev/null 2>&1; then
  echo "ERROR: Corepack is required to install API production dependencies"
  exit 1
fi

(
  cd "$TARGET"
  corepack pnpm install --prod --frozen-lockfile
)

if [[ "${APPLY_MIGRATIONS:-0}" == "1" ]]; then
  if [[ "${DATABASE_BACKUP_CONFIRMED:-0}" != "1" ]]; then
    echo "ERROR: set DATABASE_BACKUP_CONFIRMED=1 only after taking a verified PostgreSQL backup"
    exit 1
  fi
  if [[ -z "${DATABASE_URL:-}" ]] && { [[ -z "${ENV_FILE:-}" ]] || [[ ! -f "$ENV_FILE" ]]; }; then
    echo "ERROR: provide DATABASE_URL or ENV_FILE when APPLY_MIGRATIONS=1"
    exit 1
  fi
  (
    cd "$TARGET"
    if [[ -n "${ENV_FILE:-}" ]]; then export DOTENV_CONFIG_PATH="$ENV_FILE"; fi
    if [[ -n "${DATABASE_URL:-}" ]]; then export DATABASE_URL; fi
    node apps/api/dist/migrate.js
  )
fi

echo "Release staged successfully:"
echo "$TARGET"
echo
echo "The active current symlink, old releases, API process, web process, and Nginx were not changed."
if [[ "${APPLY_MIGRATIONS:-0}" != "1" ]]; then
  echo "Database migrations were not run. Back up PostgreSQL, then rerun with APPLY_MIGRATIONS=1 and DATABASE_BACKUP_CONFIRMED=1."
fi
echo "Keep the old production release active until the staged release is configured and health-tested."
