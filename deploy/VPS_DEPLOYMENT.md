# XoxiClaw — XOXI Promotion Hub: VPS Deployment

A complete, self-contained package. Everything the hub needs lives in this
`xoxiclaw/` folder; nothing depends on sibling folders.

## What runs
- **One process**: the XoxiClaw gateway (`node xoxiclaw.mjs gateway run`), which
  serves the Promotion Hub dashboard + the AI brain on **port 18789**.
- **State**: `~/.xoxiclaw/` (config + secrets) and `xoxiclaw/data/store.json`
  (leads, templates, campaigns).

## ⚠️ Important: do NOT run `pnpm install` on the VPS
This package self-imports `openclaw/*`, which resolves to the bundled
`node_modules/openclaw`. A fresh `pnpm install` would create `node_modules/xoxiclaw`
instead and break ~9,000 imports. **Deploy the prebuilt bundle** (the script does
this) rather than installing on the server.

## One-command deploy (from your dev machine)
```bash
./deploy/deploy-to-vps.sh user@your-vps        # defaults to /opt/xoxiclaw
```
This builds locally, rsyncs the prebuilt tree (incl. `node_modules` + `dist`),
installs a `systemd` service (`xoxiclaw-hub`) with auto-restart, and starts it.

## Manual deploy
1. **Build locally**: `node scripts/build-all.mjs`
2. **Copy the folder** (including `node_modules` and `dist`) to `/opt/xoxiclaw` on the VPS.
3. **Install Node 22** on the VPS.
4. **Install the service**:
   ```bash
   sudo cp /opt/xoxiclaw/deploy/xoxiclaw-hub.service /etc/systemd/system/
   sudo systemctl daemon-reload && sudo systemctl enable --now xoxiclaw-hub
   ```

## Accessing the dashboard (it binds loopback for safety)
The gateway binds `127.0.0.1:18789` only. Reach it one of two ways:

**SSH tunnel (simplest, secure):**
```bash
ssh -L 18789:127.0.0.1:18789 user@your-vps
# then open http://localhost:18789
```

**nginx reverse proxy + TLS (for a permanent URL):** proxy `https://hub.yourdomain`
→ `127.0.0.1:18789`, and keep HTTP basic-auth or the dashboard login in front.
Do **not** expose 18789 directly to the internet.

## Configuration (all from the dashboard)
1. Open the dashboard → **Integrations & AI**.
2. **Secrets & APIs**: add keys — AI provider (Gemini/Anthropic/OpenAI/xAI),
   lead sourcing (Google Places / Tavily / Serper / Brave), email (SMTP host/user/
   app-password, port 465), WhatsApp (Cloud API or Twilio), Telegram bot token.
3. **XoxiClaw Agent**: pick the brain model + add channels.
4. Restart to apply: `sudo systemctl restart xoxiclaw-hub`.

Keys are written to `xoxiclaw/.env` (git-ignored). The gateway auto-loads it.

## Login
- URL: `http://localhost:18789` (via tunnel)
- Email: `admin@xoxi.me`  ·  Password: set `ADMIN_PASSWORD` env (default is for local only)

## Operations
```bash
systemctl status xoxiclaw-hub          # health
journalctl -u xoxiclaw-hub -f          # logs (or /var/log/xoxiclaw/gateway.log)
sudo systemctl restart xoxiclaw-hub    # apply config/secret changes
```

## Updating
Re-run `./deploy/deploy-to-vps.sh user@your-vps` from your dev machine. It rebuilds
locally and rsyncs; `.env` and live data are preserved (excluded from sync).
