#!/usr/bin/env bash
# Every check that must pass before a push. CI runs the same checks. Needs Docker, Java 21, Maven and Node 20+.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
cd "$ROOT"
API=ai-assistant-service/src/main/java/com/skills/ai
LOGS="$(mktemp -d)"
export PATH="$PATH:$ROOT/node_bin"

fail() { echo "❌ $1"; exit 1; }
# Fails when the pattern is found: forbid "<message>" <grep arguments>
forbid() {
  local message="$1" hits; shift
  hits="$(grep -rnE "$@" || true)"
  [ -z "$hits" ] || { echo "$hits"; fail "$message"; }
  echo "✅ No violation: $message"
}

echo "Source rules"
bash .agents/skills/code-review/scripts/scan-secrets.sh "$ROOT"
forbid "instanceof in strategies or adapters" "instanceof +[A-Z]" "$API/patterns/strategy" "$API/patterns/adapter"
forbid "raw network calls in UI pages (use src/services)" "\b(fetch|new EventSource|new WebSocket)\(" ai-assistant-ui/src/app
forbid "schema changes in Java (add a Flyway migration)" "(CREATE|DROP|ALTER) +(TABLE|INDEX)" "$API" --exclude=SqlInjectionSecurityFilter.java
forbid "seat numbers in code (use the seats table)" "['\"][A-Z][0-9]{1,2}(, *[A-Z][0-9]{1,2})*['\"]" "$API" ai-assistant-ui/src --include=*.java --include=*.ts --include=*.tsx --exclude-dir=__tests__
forbid "seed data in Java" "void +seedInitial" "$API"
forbid "identity taken from a request header" "X-Role|X-User" "$API" ai-assistant-ui/src --exclude-dir=__tests__
forbid "money stored as double" "double +(price|amount|total|balance|totalPaid|totalAmount)\b" "$API/ticket" "$API/wallet" "$API/concessions" "$API/split"

# Released migrations are history: databases that already ran them will refuse to start if they change.
BASE="$(git rev-parse -q --verify origin/master || true)"
if [ -n "$BASE" ]; then
  changed="$(git diff --name-only --diff-filter=MDR "$BASE" -- 'ai-assistant-service/src/main/resources/db/migration' || true)"
  [ -z "$changed" ] || fail "a released migration was changed: $changed"
fi

# Testcontainers does not read the Docker CLI's context (Colima, Rancher Desktop).
if [ -z "${DOCKER_HOST:-}" ]; then
  socket="$(docker context inspect --format '{{.Endpoints.docker.Host}}' 2>/dev/null || true)"
  if [ -n "$socket" ] && [ "$socket" != "unix:///var/run/docker.sock" ]; then
    export DOCKER_HOST="$socket" TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock
  fi
fi
docker info >/dev/null 2>&1 || fail "Docker is not running"
[ -d ai-assistant-ui/node_modules ] || fail "run: cd ai-assistant-ui && pnpm install"

echo "Tests (in parallel)"
pids=() names=()
start() { local name="$1"; shift; ("$@") >"$LOGS/$name.log" 2>&1 & pids+=($!); names+=("$name"); }
service() { cd ai-assistant-service && mvn -B test && mvn -B -q package -DskipTests && cd .. && E2E_SKIP_BUILD=1 scripts/run-e2e.sh; }
modules() { mvn -B -T1C -pl '!ai-assistant-service' test; }
ui() { cd ai-assistant-ui && ./node_modules/.bin/tsc --noEmit && ./node_modules/.bin/vitest run && ./node_modules/.bin/eslint --quiet --ext .ts,.tsx src; }
start "ai-assistant-service-and-end-to-end" service
start "other-java-modules" modules
start "ai-assistant-ui" ui
start "database-scripts" node --test scripts/lib/db.test.cjs

failed=0
for i in "${!pids[@]}"; do
  if wait "${pids[$i]}"; then echo "✅ ${names[$i]}"; else
    failed=1
    echo "❌ ${names[$i]} (full log: $LOGS/${names[$i]}.log)"
    grep -E "ERROR|FAIL|❌|✖|error" "$LOGS/${names[$i]}.log" | head -25 || true
  fi
done
[ "$failed" = 0 ] || exit 1
echo "🎉 All checks passed."
