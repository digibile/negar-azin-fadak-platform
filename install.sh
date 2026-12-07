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

for required in "package.json" "pnpm-lock.yaml" "apps/api/dist/server.js" "database/migrations"; do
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
tar -C "$SOURCE_DIR" \
  --exclude=".env" --exclude="*/.env" --exclude="node_modules" --exclude=".git" \
  -cf - . | tar -C "$TARGET" -xf -

if [[ ! -f "$TARGET/apps/api/dist/server.js" ]] ||
   ! find "$TARGET/apps/web/.next/standalone" -type f -path '*/apps/web/server.js' -print -quit | grep -q .; then
  echo "ERROR: staged release validation failed; previous release was not touched"
  exit 1
fi

echo "Release staged successfully:"
echo "$TARGET"
echo
echo "No database migration, process restart, symlink switch, or Nginx change was performed."
echo "Keep the current production release active until the staged release is configured and health-tested."
