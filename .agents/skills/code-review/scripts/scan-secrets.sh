#!/usr/bin/env bash
# Fails when a file git would publish contains something shaped like a credential.
# Scans the full content of every tracked and new file, not just the current diff,
# and prints locations only: never the matching text.
set -euo pipefail
cd "${1:-$(git rev-parse --show-toplevel)}"

PATTERN="AIza[0-9A-Za-z_-]{30,}|gsk_[0-9A-Za-z]{20,}|sk-[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|gh[pousr]_[0-9A-Za-z]{30,}|xox[baprs]-[0-9A-Za-z-]{10,}"
PATTERN="$PATTERN|-----BEGIN [A-Z ]*PRIVATE KEY-----|[a-z]+://[^:/@ \"'\$<{]+:[^@/ \"'\$<{]{6,}@"
PATTERN="$PATTERN|(password|passwd|secret|token|api[_-]?key)[\"']?[[:space:]]*[:=][[:space:]]*[\"'][^\"'\$<{ ]{12,}[\"']"

hits=$(git ls-files -co --exclude-standard -z -- . \
  ':!*.lock' ':!*lock.yaml' ':!*lock.json' ':!**/src/test/**' ':!**/__tests__/**' ':!**/*.test.*' \
  ':!.agents/skills/code-review/scripts/scan-secrets.sh' \
  | xargs -0 grep -InEi -e "$PATTERN" 2>/dev/null \
  | grep -vE "'new-password' : 'current-password'" | cut -d: -f1,2 || true) # an HTML autocomplete value

if [ -n "$hits" ]; then
  echo "Possible credentials (text withheld) at:"
  echo "$hits"
  exit 1
fi
echo "No credentials found."
