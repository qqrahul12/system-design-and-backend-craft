#!/usr/bin/env bash
# Sets the password of an existing account: ./set-password.sh someone@example.com
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
COMPOSE="${COMPOSE:-sudo docker compose}"
email="${1:?Usage: ./set-password.sh <email of the account>}"
read -rsp "New password for $email (12 or more characters): " password; echo
[ "${#password}" -ge 12 ] && [ "$(printf %s "$password" | wc -c)" -le 72 ] || { echo "Please choose a password of 12 to 72 characters."; exit 1; }
hash="$(printf '%s\n' "$password" | $COMPOSE exec -T caddy caddy hash-password --algorithm bcrypt --bcrypt-cost 10 | tr -d '\r')"
[[ "$hash" == '$2'* ]] || { echo "The password could not be prepared."; exit 1; }
changed="$($COMPOSE exec -T postgres psql -U cinemind -d cinemind -qAt -v ON_ERROR_STOP=1 -v email="$email" -v hash="$hash" <<'SQL'
UPDATE user_profiles SET password_hash = :'hash', updated_at = NOW() WHERE email = LOWER(:'email') RETURNING email;
SQL
)"
[ -n "$changed" ] || { echo "There is no account with the email $email."; exit 1; }
echo "Done. $email can sign in now."
