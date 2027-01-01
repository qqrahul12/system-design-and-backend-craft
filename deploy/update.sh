#!/usr/bin/env bash
# Backs up the database, then installs the newest version.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
sudo docker compose exec -T backup backup now
git pull --ff-only
./start.sh
sudo docker image prune -f
