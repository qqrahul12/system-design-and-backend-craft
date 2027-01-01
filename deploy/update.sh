#!/usr/bin/env bash
# Backs up the database, then builds and starts the newest version of the current branch.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
sudo docker compose exec -T backup backup now
git pull --ff-only
sudo docker compose build api # one at a time: a small server has little memory
sudo docker compose build ui backup
sudo docker compose up -d --wait --wait-timeout 300
sudo docker image prune -f
