#!/usr/bin/env bash
# Prepares a fresh Ubuntu server and starts CineMind. Safe to run again: it keeps an existing deploy/.env.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
command -v apt-get >/dev/null || { echo "This script needs Ubuntu."; exit 1; }

echo "1/4 Docker"
if ! docker compose version >/dev/null 2>&1; then
  sudo apt-get update -q
  sudo apt-get install -y -q docker.io docker-compose-v2 docker-buildx
fi
sudo systemctl enable --now docker

echo "2/4 Swap, so that building does not run out of memory"
if [ -z "$(swapon --show)" ]; then
  sudo fallocate -l 3G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  sudo swapon /swapfile
  echo "/swapfile none swap sw 0 0" | sudo tee -a /etc/fstab >/dev/null
fi

echo "3/4 Settings"
if [ ! -f .env ]; then
  read -rp "Domain, without https:// (for example cinema.example.com): " domain
  [[ "$domain" =~ ^[a-z0-9.-]+\.[a-z]+$ ]] || { echo "That is not a domain name."; exit 1; }
  read -rp "Administrator email: " email
  read -rsp "Administrator password (12 or more characters, no single quotes): " password; echo
  [[ ${#password} -ge 12 && "$password" != *"'"* ]] || { echo "Please choose another password."; exit 1; }
  umask 077
  cat >.env <<SETTINGS
DOMAIN=$domain
ADMIN_EMAIL='$email'
ADMIN_PASSWORD='$password'
POSTGRES_PASSWORD=$(openssl rand -hex 24)
TICKET_HMAC_SECRET=$(openssl rand -hex 32)

# Optional: AI answers
GEMINI_API_KEY=
GROQ_API_KEY=

# Optional: copies every backup off this server. See README.md.
BACKUP_UPLOAD_URL=
SETTINGS
  echo "Wrote deploy/.env. Keep a copy of it somewhere safe."
fi

echo "4/4 Build and start (the first time takes several minutes)"
sudo docker compose build api # one at a time: a small server has little memory
sudo docker compose build ui backup
sudo docker compose up -d --wait --wait-timeout 300
echo "Running: https://$(sed -n 's/^DOMAIN=//p' .env)"
