#!/usr/bin/env bash
set -e
export DEBIAN_FRONTEND=noninteractive
echo "=== apt update ==="
apt-get update -y
echo "=== install base packages ==="
apt-get install -y curl git nginx mysql-server certbot python3-certbot-nginx ufw sudo
echo "=== install Node 22 (NodeSource) ==="
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
echo "=== install pm2 ==="
npm install -g pm2 --no-audit --no-fund
echo "=== versions ==="
node -v
npm -v
nginx -v 2>&1 || true
mysql --version || true
pm2 -v
echo "=== DONE STEP1 ==="