#!/usr/bin/env bash
# Runs the CineMind API with the settings in .env. Without database settings it uses the local containers.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[ -f "$ROOT/.env" ] || { echo "Create .env first: cp .env.example .env"; exit 1; }

# Read as data, not as shell code: values may contain & ; or spaces.
while IFS= read -r line || [ -n "$line" ]; do
  line="${line%$'\r'}"
  [[ "$line" =~ ^[[:space:]]*(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]] || continue
  key="${BASH_REMATCH[2]}" value="${BASH_REMATCH[3]}"
  if [[ "$value" =~ ^\"(.*)\"$ || "$value" =~ ^\'(.*)\'$ ]]; then value="${BASH_REMATCH[1]}"; fi
  export "$key=$value"
done < "$ROOT/.env"

[ "${#TICKET_HMAC_SECRET}" -ge 32 ] 2>/dev/null || { echo "Set TICKET_HMAC_SECRET in .env (openssl rand -hex 32)."; exit 1; }

case "${SPRING_DATASOURCE_URL:-localhost}" in
  *localhost*|*127.0.0.1*)
    if [ -z "${SPRING_DATASOURCE_URL:-}" ]; then
      # Plain docker, so this works without the compose plugin.
      docker start cinemind-postgres >/dev/null 2>&1 || docker run -d --name cinemind-postgres -p 127.0.0.1:5432:5432 \
        -e POSTGRES_USER=cinemind -e POSTGRES_PASSWORD=cinemind -e POSTGRES_DB=cinemind -v cinemind-postgres-data:/var/lib/postgresql/data postgres:16-alpine
      docker start cinemind-redis >/dev/null 2>&1 || docker run -d --name cinemind-redis -p 127.0.0.1:6379:6379 redis:7-alpine
      until docker exec cinemind-postgres pg_isready -h 127.0.0.1 -U cinemind >/dev/null 2>&1; do sleep 0.5; done
    fi ;;
  *)
    echo "⚠️  .env points at a database that is not on this computer. Starting applies any new migrations to it."
    read -r -p "Continue? [y/N] " answer
    [[ "$answer" =~ ^[Yy]$ ]] || exit 1 ;;
esac

echo "API: http://localhost:${PORT:-8080}   UI, in another terminal: cd ai-assistant-ui && pnpm install && pnpm dev"
cd "$ROOT/ai-assistant-service"
exec mvn -q spring-boot:run
