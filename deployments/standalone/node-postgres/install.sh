#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$SCRIPT_DIR/../../.." && pwd)"
cd "$ROOT"

fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
command -v docker >/dev/null 2>&1 || fail "Docker is required. Install Docker Engine first."
docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 plugin is required."
command -v openssl >/dev/null 2>&1 || fail "OpenSSL is required."
[[ -f docker-compose.production.yml ]] || fail "Package root is invalid; extract the complete ZIP first."
[[ ! -e .env ]] || fail ".env already exists. Installer stopped to protect existing configuration."

read -r -p "دامنه اصلی با https (مثال https://example.com): " public_origin
[[ "$public_origin" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]] || fail "دامنه باید با https:// شروع شود و مسیر نداشته باشد."

read -r -p "ایمیل مدیر اصلی: " admin_email
[[ "$admin_email" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || fail "ایمیل معتبر نیست."

while true; do
  read -r -s -p "گذرواژه مدیر (حداقل 12 کاراکتر؛ فقط حروف انگلیسی، عدد و ._!@%-): " admin_password
  printf '\n'
  [[ "${#admin_password}" -ge 12 && "$admin_password" =~ ^[A-Za-z0-9._!@%-]+$ ]] && break
  printf 'گذرواژه شرایط را ندارد؛ دوباره وارد کنید.\n' >&2
done

db_password="$(openssl rand -hex 32)"
jwt_secret="$(openssl rand -hex 48)"
cat > .env <<EOF
POSTGRES_DB=negara_fadak
POSTGRES_USER=platform
POSTGRES_PASSWORD=$db_password
DATABASE_URL=postgresql://platform:$db_password@postgres:5432/negara_fadak
JWT_SECRET=$jwt_secret
ADMIN_EMAIL=$admin_email
ADMIN_PASSWORD=$admin_password
PUBLIC_ORIGIN=$public_origin
WEB_PORT=3000
NODE_ENV=production
EOF
chmod 600 .env
unset admin_password db_password jwt_secret

mkdir -p backups media
printf '\nConfiguration saved with mode 600. Building and starting Sookar...\n'
docker compose -f docker-compose.production.yml up -d --build
printf 'Waiting for API health check...\n'
for attempt in $(seq 1 60); do
  if curl --fail --silent http://127.0.0.1:4000/health >/dev/null; then
    printf '\nSookar API is healthy. Web interface: %s\n' "$public_origin"
    printf 'Configure your reverse proxy to send the domain to 127.0.0.1:%s\n' "$(grep '^WEB_PORT=' .env | cut -d= -f2)"
    exit 0
  fi
  sleep 5
done
printf 'Health check failed. Recent service logs:\n' >&2
docker compose -f docker-compose.production.yml logs --tail=120 >&2
exit 1
