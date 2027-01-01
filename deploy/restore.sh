#!/usr/bin/env bash
# Replaces the live data with a backup: deploy/restore.sh cinemind-20270102-030000.dump
# The replaced data stays in the database "cinemind_before_restore" until the next restore.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
COMPOSE="${COMPOSE:-sudo docker compose}"
[ $# = 1 ] || { ls -1 backups/*.dump 2>/dev/null; echo "usage: $0 <backup file name>"; exit 2; }
$COMPOSE stop api
trap '$COMPOSE up -d --wait --wait-timeout 300 api' EXIT # also when the restore fails: the live data is then unchanged
$COMPOSE exec -T backup backup restore "$1"
