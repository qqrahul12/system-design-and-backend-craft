#!/usr/bin/env bash
# Runs the production setup in deploy/ on this computer: HTTPS, the end-to-end suite through it, a backup, and a restore.
# Uses free ports and its own volumes, and removes them afterwards. Needs Docker Compose and Node.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/deploy"
NODE="$(command -v node || echo "$ROOT/node_bin/node")"
export COMPOSE="${COMPOSE:-docker compose} -f docker-compose.yml -f docker-compose.test.yml" COMPOSE_PROJECT_NAME=cinemind-deploy-test
export DOMAIN=localhost BACKUP_UPLOAD_URL="" GEMINI_API_KEY="" GROQ_API_KEY=""
export E2E_ADMIN_EMAIL="e2e-admin@example.test" E2E_ADMIN_PASSWORD
E2E_ADMIN_PASSWORD="$(openssl rand -hex 16)"
POSTGRES_PASSWORD="$(openssl rand -hex 24)"
TICKET_HMAC_SECRET="$(openssl rand -hex 32)"
export POSTGRES_PASSWORD TICKET_HMAC_SECRET ADMIN_EMAIL="$E2E_ADMIN_EMAIL" ADMIN_PASSWORD="$E2E_ADMIN_PASSWORD"
WORK="$(mktemp -d)"
cleanup() {
  status=$?
  [ "$status" = 0 ] || $COMPOSE logs --tail 30 || true
  $COMPOSE down -v --rmi local >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT
# The commands piped into this may end early or time out (live streams): only their output counts.
has() { local text; text="$(cat)"; [[ "$text" =~ $1 ]]; }
check() { if (set +o pipefail; eval "$2"); then echo "  ✅ $1"; else echo "  ❌ $1"; exit 1; fi; }
sql() { $COMPOSE exec -T postgres psql -U cinemind -Atc "$1"; }

$COMPOSE build -q
$COMPOSE up -d --wait --wait-timeout 300
$COMPOSE exec -T caddy cat /data/caddy/pki/authorities/local/root.crt >"$WORK/ca.crt"
HTTP="$($COMPOSE port caddy 80 | tr -d '\r')" HTTPS="$($COMPOSE port caddy 443 | tr -d '\r')"
# Requests the normal addresses, and connects to the ports that Docker picked
web() { curl -sS --cacert "$WORK/ca.crt" --connect-to "localhost:80:$HTTP" --connect-to "localhost:443:$HTTPS" "$@"; }

echo "Website"
check "http:// goes to https://" '[ "$(web -o /dev/null -w "%{redirect_url}" http://localhost/booking)" = https://localhost/booking ]'
check "the booking page opens" 'web -f https://localhost/booking | has "<html"'
check "the website calls the domain it is opened on" '! $COMPOSE exec -T ui grep -rq "localhost:8080" .next/static'
check "internal pages are not public" '[ "$(web -o /dev/null -w "%{http_code}" https://localhost/actuator/health)" = 404 ]'
check "another website cannot call the API" '[ "$(web -o /dev/null -w "%{http_code}" -H "Origin: https://evil.example" https://localhost/api/v1/movies)" = 403 ]'
check "the session cookie needs HTTPS" 'web -D - -o /dev/null -H "Content-Type: application/json" -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" https://localhost/api/v1/auth/login | grep -i "^set-cookie" | grep -i secure | has HttpOnly'
check "live updates arrive without delay" 'web -N -m 3 "https://localhost/api/v1/tickets/seats/stream" 2>/dev/null | has heartbeat'
check "WebSockets reach the API" '[[ "$(web --http1.1 -m 5 -o /dev/null -w "%{http_code}" -H "Connection: Upgrade" -H "Upgrade: websocket" -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGVzdHRlc3R0ZXN0dGVzdA==" https://localhost/ws/agents)" =~ ^(101|401|403)$ ]]'
check "only Caddy has public ports" '[ "$($COMPOSE ps --format "{{.Service}} {{.Ports}}" | grep -- "->" | cut -d" " -f1)" = caddy ]'
NODE_EXTRA_CA_CERTS="$WORK/ca.crt" E2E_API_URL="https://localhost:${HTTPS##*:}" "$NODE" "$ROOT/test-suite.mjs"

echo "Starting data and passwords"
load() { $COMPOSE exec -T postgres psql -q -v ON_ERROR_STOP=1 -U cinemind <data/india-launch.sql >/dev/null; }
login() { web -o /dev/null -w "%{http_code}" -H "Content-Type: application/json" -d "{\"email\":\"priya.sharma@example.com\",\"password\":\"$1\"}" https://localhost/api/v1/auth/login; }
check "the starting data loads, and a second time changes nothing" 'load && before="$(sql "SELECT COUNT(*) FROM seats")" && load && [ "$(sql "SELECT COUNT(*) FROM seats")" = "$before" ]'
check "a sample account cannot sign in without a password" '[ "$(login "")" = 401 ]'
check "set-password.sh lets it sign in" './set-password.sh Priya.Sharma@example.com <<<"$POSTGRES_PASSWORD" >/dev/null && [ "$(login "$POSTGRES_PASSWORD")" = 200 ]'
check "an unknown account is reported" '! ./set-password.sh nobody@example.com <<<"$POSTGRES_PASSWORD" >/dev/null'

echo "Backup and restore"
check "the first backup already has the tables" '$COMPOSE exec -T backup sh -c "pg_restore --list /backups/cinemind-*.dump" | has "TABLE DATA public seats"'
$COMPOSE exec -T backup backup now
dump="$($COMPOSE exec -T backup sh -c 'ls -t /backups | grep dump | head -1' | tr -d '\r')"
tickets="$(sql 'SELECT COUNT(*) FROM tickets')"
check "there are tickets to lose" '[ "$tickets" -gt 0 ]'
sql "TRUNCATE tickets CASCADE" >/dev/null
$COMPOSE exec -T backup sh -c 'head -c 2000 "/backups/'"$dump"'" > /backups/broken.dump'
check "a broken backup is refused" '! ./restore.sh broken.dump >/dev/null 2>&1'
check "the site runs on after a refused restore" 'web -f https://localhost/api/v1/movies >/dev/null && [ "$(sql "SELECT COUNT(*) FROM tickets")" = 0 ]'
./restore.sh "$dump" >/dev/null 2>&1
check "a restore brings the tickets back" '[ "$(sql "SELECT COUNT(*) FROM tickets")" = "$tickets" ] && web -f https://localhost/api/v1/movies >/dev/null'
check "the backup container is healthy" '$COMPOSE exec -T backup find /backups/.last-success -mmin -5 | grep -q .'
echo "🎉 The production setup works."
