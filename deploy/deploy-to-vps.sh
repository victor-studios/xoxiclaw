#!/usr/bin/env bash
# Deploy the XoxiClaw Promotion Hub to an Ubuntu VPS.
#
# Strategy: BUILD LOCALLY, SHIP THE PREBUILT BUNDLE. We do NOT run `pnpm install`
# on the VPS — this package self-imports `openclaw/*` which resolves to the
# bundled `node_modules/openclaw`; a fresh install would rename it and break.
# So we rsync the already-working tree (dist + node_modules + entry).
#
# Usage:
#   ./deploy/deploy-to-vps.sh user@vps-host [/opt/xoxiclaw]
set -euo pipefail

REMOTE="${1:?Usage: deploy-to-vps.sh user@host [remote_dir]}"
REMOTE_DIR="${2:-/opt/xoxiclaw}"
LOCAL_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "==> Building locally (so the VPS never needs pnpm install)…"
cd "$LOCAL_DIR"
node scripts/build-all.mjs

echo "==> Creating remote dir + service user…"
ssh "$REMOTE" "sudo mkdir -p $REMOTE_DIR /var/log/xoxiclaw && \
  (id xoxiclaw >/dev/null 2>&1 || sudo useradd -r -m -d /home/xoxiclaw -s /usr/sbin/nologin xoxiclaw) && \
  command -v node >/dev/null 2>&1 || (curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs)"

echo "==> Syncing prebuilt bundle (this includes node_modules; first sync is large)…"
rsync -az --delete \
  --exclude '.git' --exclude '.env' --exclude 'data/sessions.json' \
  --exclude '*.log' --exclude '.artifacts' \
  "$LOCAL_DIR/" "$REMOTE:$REMOTE_DIR/"

echo "==> Installing systemd service…"
ssh "$REMOTE" "sudo cp $REMOTE_DIR/deploy/xoxiclaw-hub.service /etc/systemd/system/ && \
  sudo sed -i 's#/opt/xoxiclaw#$REMOTE_DIR#g' /etc/systemd/system/xoxiclaw-hub.service && \
  sudo chown -R xoxiclaw:xoxiclaw $REMOTE_DIR /var/log/xoxiclaw && \
  sudo systemctl daemon-reload && sudo systemctl enable --now xoxiclaw-hub"

echo "==> Done. Check status:  ssh $REMOTE 'systemctl status xoxiclaw-hub'"
echo "    Dashboard is on 127.0.0.1:18789 (loopback). Reach it via SSH tunnel:"
echo "      ssh -L 18789:127.0.0.1:18789 $REMOTE   then open http://localhost:18789"
echo "    Add API keys in the dashboard → Integrations & AI → Secrets & APIs, then:"
echo "      ssh $REMOTE 'sudo systemctl restart xoxiclaw-hub'"
