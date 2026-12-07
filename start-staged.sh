#!/usr/bin/env bash
set -Eeuo pipefail

RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="${SOOKAR_ROOT:-/home/sookar/domains/sookar.ir/negar-platform}"
ENV_FILE="${ENV_FILE:-}"
MANIFEST="$RELEASE_DIR/RELEASE-MANIFEST.txt"

if [[ ! -f "$MANIFEST" ]]; then echo "ERROR: release manifest is missing"; exit 1; fi
if [[ -z "$ENV_FILE" || ! -f "$ENV_FILE" ]]; then echo "ERROR: set ENV_FILE to the existing production environment file"; exit 1; fi
RELEASE_ID="$(awk -F= '$1=="release_id"{print $2; exit}' "$MANIFEST")"
if [[ -z "$RELEASE_ID" || ! "$RELEASE_ID" =~ ^[A-Za-z0-9._-]+$ ]]; then echo "ERROR: invalid release id"; exit 1; fi

for port in 4001 9262; do
  if ss -lntH | grep -Eq ":${port}[[:space:]]"; then echo "ERROR: staging port $port is already occupied"; exit 1; fi
done

STANDALONE_SERVER="$(find "$RELEASE_DIR/apps/web/.next/standalone" -type f -path '*/apps/web/server.js' -print -quit)"
if [[ -z "$STANDALONE_SERVER" ]]; then echo "ERROR: standalone Next.js server is missing"; exit 1; fi

LOG_DIR="$ROOT/logs"
PID_DIR="$ROOT/staged-pids/$RELEASE_ID"
mkdir -p "$LOG_DIR" "$PID_DIR"
API_PID=""
WEB_PID=""
cleanup(){
  [[ -n "$WEB_PID" ]] && kill "$WEB_PID" 2>/dev/null || true
  [[ -n "$API_PID" ]] && kill "$API_PID" 2>/dev/null || true
}
trap cleanup ERR INT TERM

nohup env NODE_ENV=production DOTENV_CONFIG_PATH="$ENV_FILE" PORT=4001 HOST=127.0.0.1 node "$RELEASE_DIR/apps/api/dist/server.js" > "$LOG_DIR/${RELEASE_ID}-api.log" 2>&1 < /dev/null &
API_PID=$!

for attempt in $(seq 1 30); do
  if curl -fsS --max-time 2 http://127.0.0.1:4001/health >/dev/null 2>&1; then break; fi
  sleep 1
done
if ! curl -fsS --max-time 5 http://127.0.0.1:4001/health >/dev/null; then
  echo "ERROR: staged API health check failed; inspect $LOG_DIR/${RELEASE_ID}-api.log"
  exit 1
fi

nohup env NODE_ENV=production PORT=9262 HOSTNAME=127.0.0.1 API_INTERNAL_URL=http://127.0.0.1:4001 node "$STANDALONE_SERVER" > "$LOG_DIR/${RELEASE_ID}-web.log" 2>&1 < /dev/null &
WEB_PID=$!

for attempt in $(seq 1 30); do
  if curl -fsS --max-time 2 http://127.0.0.1:9262/ >/dev/null 2>&1; then break; fi
  sleep 1
done
if ! curl -fsS --max-time 5 http://127.0.0.1:9262/ >/dev/null; then
  echo "ERROR: staged web health check failed; inspect $LOG_DIR/${RELEASE_ID}-web.log"
  exit 1
fi

CAPTCHA="$(curl -fsS --max-time 10 http://127.0.0.1:9262/api/auth/human-check)"
node -e 'const d=JSON.parse(process.argv[1]);if(typeof d.challenge!=="string"||typeof d.question!=="string")process.exit(1);const p=JSON.parse(Buffer.from(d.challenge.split(".")[0],"base64url").toString("utf8"));if("a" in p||"b" in p)process.exit(2)' "$CAPTCHA"

printf '%s\n' "$API_PID" > "$PID_DIR/api.pid"
printf '%s\n' "$WEB_PID" > "$PID_DIR/web.pid"
trap - ERR INT TERM
echo "Staged API is healthy at http://127.0.0.1:4001"
echo "Staged web is healthy at http://127.0.0.1:9262"
echo "CAPTCHA generation through the web proxy succeeded."
echo "PID files: $PID_DIR"
echo "Logs: $LOG_DIR/${RELEASE_ID}-api.log and $LOG_DIR/${RELEASE_ID}-web.log"
echo "Nginx and the current production release were not changed."
