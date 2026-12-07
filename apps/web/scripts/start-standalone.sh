#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STANDALONE_DIR="$APP_DIR/.next/standalone"

if [[ ! -d "$STANDALONE_DIR" ]]; then
  echo "ERROR: standalone output not found: $STANDALONE_DIR" >&2
  exit 1
fi

SERVER_FILE="$(find "$STANDALONE_DIR" -type f -path '*/apps/web/server.js' -print -quit)"
if [[ -z "$SERVER_FILE" && -f "$STANDALONE_DIR/server.js" ]]; then
  SERVER_FILE="$STANDALONE_DIR/server.js"
fi
if [[ -z "$SERVER_FILE" ]]; then
  echo "ERROR: Next.js standalone server.js not found under $STANDALONE_DIR" >&2
  find "$STANDALONE_DIR" -maxdepth 5 -type f -name server.js -print >&2 || true
  exit 1
fi

SERVER_DIR="$(dirname "$SERVER_FILE")"
mkdir -p "$SERVER_DIR/.next"
if [[ -d "$APP_DIR/.next/static" && ! -e "$SERVER_DIR/.next/static" ]]; then
  ln -s "$APP_DIR/.next/static" "$SERVER_DIR/.next/static"
fi
if [[ -d "$APP_DIR/public" && ! -e "$SERVER_DIR/public" ]]; then
  ln -s "$APP_DIR/public" "$SERVER_DIR/public"
fi

cd "$SERVER_DIR"
export HOSTNAME="${NAF_WEB_HOSTNAME:-127.0.0.1}"
export PORT="${PORT:-9260}"
export API_INTERNAL_URL="${API_INTERNAL_URL:-http://127.0.0.1:4000}"
exec node "$SERVER_FILE"
