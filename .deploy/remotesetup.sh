#!/usr/bin/env bash
set -e
echo "=== enable swap ==="
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
free -h | grep -i swap || true

echo "=== mysql init ==="
mysql -e "CREATE DATABASE IF NOT EXISTS cstudy DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER IF NOT EXISTS 'cstudy'@'localhost' IDENTIFIED BY 'cstudy@2026Db!'; GRANT ALL PRIVILEGES ON cstudy.* TO 'cstudy'@'localhost'; FLUSH PRIVILEGES;"
echo "MySQL database+user ready"

echo "=== ensure mysql running ==="
systemctl enable mysql 2>/dev/null || true
systemctl start mysql 2>/dev/null || true
systemctl is-active mysql || service mysql start
echo "=== DONE remotesetup ==="