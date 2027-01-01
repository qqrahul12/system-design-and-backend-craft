#!/bin/sh
# backup daily | now | restore <file name in /backups>
set -eu
DB=cinemind

now() {
  file="cinemind-$(date -u +%Y%m%d-%H%M%S).dump"
  # A dump that stops halfway never gets the name of a good one.
  pg_dump -Fc -d "$DB" -f "/backups/.partial"
  pg_restore --list /backups/.partial >/dev/null
  mv /backups/.partial "/backups/$file"
  if [ -n "${BACKUP_UPLOAD_URL:-}" ]; then
    curl -fsS --retry 3 -T "/backups/$file" "${BACKUP_UPLOAD_URL%/}/$file"
    echo "Uploaded $file"
  fi
  find /backups -name 'cinemind-*.dump' -mtime "+${BACKUP_KEEP_DAYS:-14}" -delete
  touch /backups/.last-success
  echo "Saved $file"
}

# Loads into a new database first, so a broken file leaves the live one alone. The replaced data stays in cinemind_before_restore.
restore() {
  file="/backups/$(basename "$1")"
  [ -f "$file" ] || { echo "Not found: $file"; exit 1; }
  dropdb --if-exists "${DB}_new"
  createdb "${DB}_new"
  pg_restore --exit-on-error --no-owner --no-privileges -d "${DB}_new" "$file"
  dropdb --if-exists --force "${DB}_before_restore"
  psql -q -v ON_ERROR_STOP=1 -d postgres \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB'" \
    -c "ALTER DATABASE $DB RENAME TO ${DB}_before_restore" \
    -c "ALTER DATABASE ${DB}_new RENAME TO $DB" >/dev/null
  echo "Restored $(basename "$file")"
}

case "${1:-}" in
  now) now ;;
  restore) restore "${2:?which file?}" ;;
  daily)
    trap 'exit 0' TERM INT
    while true; do
      # Skips a container restart's extra backup; retries a failed one after 10 minutes.
      if [ -z "$(find /backups/.last-success -mmin -1430 2>/dev/null)" ]; then
        # A separate process, because "set -e" is ignored inside an "if"
        if backup now; then :; else echo "BACKUP FAILED, will retry"; fi
      fi
      sleep 600 & wait $!
    done ;;
  *) echo "usage: backup daily | now | restore <file>"; exit 2 ;;
esac
