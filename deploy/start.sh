#!/usr/bin/env bash
# Gets the current version and starts it. Used by setup.sh and update.sh; also run it after changing .env.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
if [ "$(uname -m)" = x86_64 ]; then
  sudo docker compose pull --quiet api ui # built by GitHub from the master branch
else # an ARM server, such as Oracle's VM.Standard.A1.Flex, builds the app itself, one part at a time to save memory
  sudo docker compose build api
  sudo docker compose build ui
fi
sudo docker compose build backup
sudo docker compose up -d --wait --wait-timeout 900
echo "Running: https://$(sed -n 's/^DOMAIN=//p' .env)"
