#!/usr/bin/env bash
# Starts the API with throwaway PostgreSQL and Redis containers, runs test-suite.mjs, and removes everything it started.
# Never reads .env, so it cannot reach a real database.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NODE="$(command -v node || echo "$ROOT/node_bin/node")"
WORK="$(mktemp -d)"
PG="" REDIS="" APP=""

cleanup() {
  [ -n "$APP" ] && kill "$APP" 2>/dev/null && wait "$APP" 2>/dev/null || true
  for c in $PG $REDIS; do docker rm -f "$c" >/dev/null 2>&1 || true; done
  rm -rf "$WORK"
}
trap cleanup EXIT

JAR="$(ls -t "$ROOT"/ai-assistant-service/target/ai-assistant-service-*.jar 2>/dev/null | head -1 || true)"
if [ "${E2E_SKIP_BUILD:-}" != "1" ] || [ -z "$JAR" ]; then
  (cd "$ROOT/ai-assistant-service" && mvn -q -B package -DskipTests)
  JAR="$(ls -t "$ROOT"/ai-assistant-service/target/ai-assistant-service-*.jar | head -1)"
fi

PG="$(docker run -d -e POSTGRES_USER=cinemind -e POSTGRES_PASSWORD=cinemind -e POSTGRES_DB=cinemind -p 127.0.0.1::5432 postgres:16-alpine)"
REDIS="$(docker run -d -p 127.0.0.1::6379 redis:7-alpine)"
port() { docker port "$1" "$2" | head -1 | sed 's/.*://'; }
for _ in $(seq 60); do docker exec "$PG" pg_isready -h 127.0.0.1 -U cinemind >/dev/null 2>&1 && break; sleep 0.5; done

export E2E_ADMIN_EMAIL="e2e-admin@example.test"
E2E_ADMIN_PASSWORD="$(openssl rand -hex 16)"
export E2E_ADMIN_PASSWORD
API_PORT="$("$NODE" -e 's=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
env PORT="$API_PORT" \
  SPRING_DATASOURCE_URL="jdbc:postgresql://127.0.0.1:$(port "$PG" 5432)/cinemind" SPRING_DATASOURCE_USERNAME=cinemind SPRING_DATASOURCE_PASSWORD=cinemind \
  SPRING_DATA_REDIS_HOST=127.0.0.1 SPRING_DATA_REDIS_PORT="$(port "$REDIS" 6379)" SPRING_DATA_REDIS_USERNAME= SPRING_DATA_REDIS_PASSWORD= SPRING_DATA_REDIS_SSL_ENABLED=false \
  TICKET_HMAC_SECRET="$(openssl rand -hex 32)" ADMIN_EMAIL="$E2E_ADMIN_EMAIL" ADMIN_PASSWORD="$E2E_ADMIN_PASSWORD" GEMINI_API_KEY= GROQ_API_KEY= \
  java -jar "$JAR" >"$WORK/app.log" 2>&1 &
APP=$!

export E2E_API_URL="http://localhost:$API_PORT"
for _ in $(seq 120); do
  curl -fs "$E2E_API_URL/actuator/health" >/dev/null 2>&1 && break
  kill -0 "$APP" 2>/dev/null || { echo "The API stopped during startup:"; tail -40 "$WORK/app.log"; exit 1; }
  sleep 0.5
done
"$NODE" "$ROOT/test-suite.mjs" || { echo "--- last errors from the API ---"; grep -A3 " ERROR " "$WORK/app.log" | tail -40; exit 1; }
