#!/usr/bin/env bash
set -Eeuo pipefail
RELEASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="${SOOKAR_ROOT:-/home/sookar/domains/sookar.ir/negar-platform}"
RELEASE_ID="$(awk -F= '$1=="release_id"{print $2; exit}' "$RELEASE_DIR/RELEASE-MANIFEST.txt")"
PID_DIR="$ROOT/staged-pids/$RELEASE_ID"
for service in web api; do
  file="$PID_DIR/$service.pid"
  [[ -f "$file" ]] || continue
  pid="$(cat "$file")"
  if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
    cmd="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || true)"
    if [[ "$cmd" == *"$RELEASE_DIR"* ]]; then kill -TERM "$pid"; fi
  fi
  rm -f "$file"
done
rmdir "$PID_DIR" 2>/dev/null || true
echo "Staged services for $RELEASE_ID stopped. Production services were not touched."
