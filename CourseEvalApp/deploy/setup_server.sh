#!/bin/bash
# One-time base setup for a fresh Ubuntu 24.04 DigitalOcean Droplet that uses a DigitalOcean managed PostgreSQL
# database (no local database). Safe to re-run.
# Run as: sudo bash ~/courseeval-deploy/setup_server.sh
# Afterwards: put the database URL in place (see README, "Managed database"), then run install_app.sh.
set -euo pipefail
umask 022
cd /
export DEBIAN_FRONTEND=noninteractive

# 1. Packages: Python for the app, Caddy for HTTPS, and a PostgreSQL client new enough for the managed database's
#    version (from the PostgreSQL project's own apt repository) for backups and the data move.
apt-get -qq update
apt-get -qq install -y python3-venv python3-dev build-essential curl gnupg ca-certificates debian-keyring \
  debian-archive-keyring apt-transport-https >/dev/null
if [ ! -f /etc/apt/sources.list.d/pgdg.list ]; then
  install -d /usr/share/postgresql-common/pgdg
  curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
  echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(. /etc/os-release; echo "$VERSION_CODENAME")-pgdg main" \
    > /etc/apt/sources.list.d/pgdg.list
fi
if [ ! -f /etc/apt/sources.list.d/caddy-stable.list ]; then
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
fi
apt-get -qq update
apt-get -qq install -y caddy postgresql-client >/dev/null

# 2. Service account and folders: code owned by root (read-only for the service), data the only writable place
id courseeval >/dev/null 2>&1 || useradd --system --home /opt/courseeval --shell /usr/sbin/nologin courseeval
mkdir -p /opt/courseeval /var/lib/courseeval/storage /var/backups/courseeval /etc/courseeval
chown root:courseeval /opt/courseeval
chmod 750 /opt/courseeval
chown -hR courseeval:courseeval /var/lib/courseeval
chmod 750 /var/lib/courseeval
chown root:root /etc/courseeval /var/backups/courseeval
chmod 700 /etc/courseeval /var/backups/courseeval

# 3. Website folder served by Caddy
mkdir -p /var/www/course-eval-app
echo "base setup done: $(python3 --version), $(caddy version | cut -d' ' -f1), $(pg_dump --version)"
