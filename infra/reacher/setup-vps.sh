#!/usr/bin/env bash
# One-shot setup for self-hosted Reacher on a fresh Ubuntu/Debian server.
#   scp -r infra/reacher user@SERVER:~/reacher && ssh user@SERVER 'cd ~/reacher && bash setup-vps.sh'
# Prints the REACHER_URL and REACHER_API_KEY to set as Cloudflare secrets.
set -euo pipefail

echo "1/4 Checking outbound port 25 (the whole point of this server)..."
if timeout 10 bash -c 'exec 3<>/dev/tcp/aspmx.l.google.com/25 && head -c 3 <&3' 2>/dev/null | grep -q 220; then
  echo "    OK: port 25 is open."
else
  echo "    BLOCKED: this provider blocks outbound port 25. Ask them to unblock it, or pick another provider."
  exit 1
fi

echo "2/4 Installing Docker (if missing)..."
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi

echo "3/4 Writing .env..."
IP="$(curl -fsS https://api.ipify.org)"
HOST="${REACHER_HOSTNAME:-$(echo "$IP" | tr . -).sslip.io}"
if [ ! -f .env ]; then
  SECRET="$(openssl rand -hex 24)"
  printf 'REACHER_SECRET=%s\nREACHER_HOSTNAME=%s\n' "$SECRET" "$HOST" > .env
  chmod 600 .env
fi
# shellcheck disable=SC1091
source .env

echo "4/4 Starting Reacher behind HTTPS..."
docker compose up -d
sleep 8

echo
echo "Test (should print is_reachable):"
curl -fsS -X POST "https://${REACHER_HOSTNAME}/v0/check_email" \
  -H "x-reacher-secret: ${REACHER_SECRET}" -H "Content-Type: application/json" \
  -d '{"to_email":"nobody-cg-test@gmail.com"}' | head -c 300 || echo "(HTTPS cert may need a minute; retry the curl)"
echo
echo "Done. Set these as Cloudflare secrets (on commonground-app and commonground-web):"
echo "  REACHER_URL=https://${REACHER_HOSTNAME}"
echo "  REACHER_API_KEY=${REACHER_SECRET}"
