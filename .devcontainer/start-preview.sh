#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$ROOT_DIR"

ENV_FILE=".env.codespaces"
if [ ! -f "$ENV_FILE" ]; then
  command -v openssl >/dev/null 2>&1 || { echo "openssl is required to create local Codespaces secrets." >&2; exit 1; }
  POSTGRES_PASSWORD="$(openssl rand -hex 24)"
  JWT_SECRET="$(openssl rand -hex 32)"
  ADMIN_PASSWORD="$(openssl rand -hex 16)"
  umask 077
  cat > "$ENV_FILE" <<EOF
POSTGRES_DB=negara_fadak
POSTGRES_USER=platform
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
JWT_SECRET=$JWT_SECRET
ADMIN_EMAIL=admin@localhost
ADMIN_PASSWORD=$ADMIN_PASSWORD
PUBLIC_ORIGIN=http://localhost:3000
WEB_PORT=3000
EOF
  chmod 600 "$ENV_FILE"
  echo "Created a private .env.codespaces file with generated local credentials."
fi

# Existing local secrets must receive the same restrictive permissions.
chmod 600 "$ENV_FILE"

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not ready. Wait for the Codespace container engine, then run: pnpm codespaces:start" >&2
  exit 1
fi

COMPOSE=(docker compose --env-file "$ENV_FILE" -f docker-compose.production.yml -f docker-compose.codespaces.yml)
"${COMPOSE[@]}" config --quiet
# Compose builds an image only when it is missing. Reconnecting does not rebuild
# the application or restart healthy services merely because the Codespace attached.
"${COMPOSE[@]}" up -d --remove-orphans

echo
echo "Codespaces services:"
"${COMPOSE[@]}" ps
echo
if [ -n "${CODESPACE_NAME:-}" ]; then
  echo "Web preview: https://${CODESPACE_NAME}-3000.app.github.dev"
  echo "API endpoint: https://${CODESPACE_NAME}-4000.app.github.dev"
else
  echo "Web preview: http://localhost:3000"
  echo "API endpoint: http://localhost:4000"
fi
echo "Port visibility is left unchanged. Set it in the Codespaces Ports panel if sharing is needed."
