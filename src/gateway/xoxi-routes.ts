import http from "node:http";
import { promises as fs, existsSync, readFileSync, mkdirSync } from "node:fs";
import { initPromotionDb, loadStoreDb, saveStoreDb } from "./promotion-store.js";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { execSync, exec } from "node:child_process";
import { promisify } from "node:util";
import net from "node:net";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

const execAsync = promisify(exec);

const HOME_DIR = os.homedir();

// Resolve the package root from THIS bundle's location (walking up to package.json)
// so the hub's data + .env are found regardless of the working directory the
// gateway was launched from (e.g. `xoxiclaw gateway` run from ~).
function resolvePackageRoot(): string {
  try {
    let dir = path.dirname(fileURLToPath(import.meta.url));
    for (let i = 0; i < 5; i++) {
      if (existsSync(path.join(dir, "package.json"))) return dir;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  } catch { /* fall through */ }
  return process.cwd();
}
const PACKAGE_ROOT = resolvePackageRoot();
const OPENAI_CODEX_CLIENT_ID = 'app_EMoamEEZ73f0CkXaXp7hrann';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;
// Env-configurable for production/VPS; the defaults are for local use only.
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@xoxi.me";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "xoxi-admin-2026";

const dataDir = path.join(PACKAGE_ROOT, "data");
const storePath = path.join(dataDir, "store.json"); // legacy; migrated into SQLite on first run
const promotionDbPath = path.join(dataDir, "promotion.sqlite");
const sessionsPath = path.join(dataDir, "sessions.json");

const sessions = new Map<string, any>();
let sessionsLoaded = false;

// Promotion data now lives in a real SQLite DB (the gateway is the single writer).
// First run migrates the legacy data/store.json so nothing is lost.
let _dbReady = false;
function ensurePromotionDb() {
  if (_dbReady) return;
  mkdirSync(dataDir, { recursive: true });
  initPromotionDb(
    promotionDbPath,
    () => ({ version: 1, brand: {}, overview: {}, contacts: [], campaigns: [], templates: [], content: [], automations: [], tasks: [], agents: [], channels: [], researchQueues: [], settings: {}, auditLog: [] }),
    storePath,
  );
  _dbReady = true;
}

async function loadStore() {
  ensurePromotionDb();
  return loadStoreDb();
}

async function saveStore(store: any) {
  ensurePromotionDb();
  return saveStoreDb(store);
}

// XOXI product knowledge injected into AI prompts so research/copy/chat genuinely
// understand what XOXI is and who to invite. Cached; token-bounded.
let _xoxiContextCache: string | null = null;
async function loadXoxiContext(): Promise<string> {
  if (_xoxiContextCache !== null) return _xoxiContextCache;
  try {
    const raw = await fs.readFile(path.join(PACKAGE_ROOT, 'XOXI_PRODUCT_CONTEXT.md'), 'utf8');
    _xoxiContextCache = raw.length > 8000 ? `${raw.slice(0, 8000)}\n…(context truncated)` : raw;
  } catch { _xoxiContextCache = ''; }
  return _xoxiContextCache;
}

async function loadSessions() {
  if (sessionsLoaded) return;
  try {
    const raw = await fs.readFile(sessionsPath, "utf8");
    const parsed = JSON.parse(raw);
    for (const [key, val] of Object.entries(parsed)) {
      sessions.set(key, val);
    }
  } catch (e) {
    // ignore
  }
  sessionsLoaded = true;
}

async function saveSessions() {
  try {
    await fs.mkdir(dataDir, { recursive: true });
    const obj = Object.fromEntries(sessions.entries());
    await fs.writeFile(sessionsPath, JSON.stringify(obj, null, 2));
  } catch (e) {
    console.error("Failed to save sessions to disk:", e);
  }
}

async function setSession(token: string, data: any) {
  sessions.set(token, data);
  await saveSessions();
}

async function deleteSession(token: string) {
  sessions.delete(token);
  await saveSessions();
}

function parseCookies(req: http.IncomingMessage) {
  const cookieHeader = req.headers.cookie || "";
  return Object.fromEntries(
    cookieHeader
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const index = part.indexOf("=");
        if (index === -1) return [part, ""];
        return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
      })
  );
}

function timingSafeEqualText(a: string, b: string) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function json(res: http.ServerResponse, statusCode: number, payload: any, headers: Record<string, string> = {}) {
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...headers
  });
  res.end(JSON.stringify(payload));
}

function unauthorized(res: http.ServerResponse) {
  json(res, 401, { error: "Unauthorized" });
}

async function readBody(req: http.IncomingMessage) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 2_000_000) {
      throw new Error("Request body is too large");
    }
  }
  if (!body) return {};
  return JSON.parse(body);
}

function createSession() {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, {
    email: ADMIN_EMAIL,
    expiresAt: Date.now() + SESSION_TTL_MS
  });
  return token;
}

function getSession(req: http.IncomingMessage) {
  const { xoxi_session: token } = parseCookies(req);
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  session.expiresAt = Date.now() + SESSION_TTL_MS;
  return { token, ...session };
}

async function requireSession(req: http.IncomingMessage, res: http.ServerResponse) {
  await loadSessions();
  const session = getSession(req);
  if (!session) {
    unauthorized(res);
    return null;
  }
  
  let sessionModified = false;
  if (!session.providers) {
    session.providers = {};
  }

  // Migrate old format session providers if any
  if (session.provider && session.accessToken && !session.providers[session.provider]) {
    session.providers[session.provider] = {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken || null,
      authType: session.authType || 'apikey',
      tokenExpiresAt: session.tokenExpiresAt || null,
      connectionSource: session.connectionSource || 'unknown',
      providerEmail: session.providerEmail || null,
      connectedAt: new Date().toISOString()
    };
    sessionModified = true;
  }

  // 1. Google Gemini OAuth refresh
  const geminiProv = session.providers.gemini;
  if (geminiProv && geminiProv.authType === 'oauth' && geminiProv.refreshToken) {
    if (!geminiProv.tokenExpiresAt || geminiProv.tokenExpiresAt - Date.now() < 5 * 60 * 1000) {
      try {
        console.log('Refreshing Gemini access token...');
        const clientId = geminiProv.clientId || process.env.GOOGLE_CLIENT_ID;
        const clientSecret = geminiProv.clientSecret || process.env.GOOGLE_CLIENT_SECRET;
        if (clientId && clientSecret) {
          const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `client_id=${clientId}&client_secret=${clientSecret}&refresh_token=${geminiProv.refreshToken}&grant_type=refresh_token`
          });
          const tokenData = await tokenRes.json();
          if (tokenRes.ok) {
            geminiProv.accessToken = tokenData.access_token;
            if (tokenData.refresh_token) {
              geminiProv.refreshToken = tokenData.refresh_token;
            }
            geminiProv.tokenExpiresAt = tokenData.expires_in ? Date.now() + (tokenData.expires_in * 1000) : null;
            sessionModified = true;
            console.log('Gemini access token refreshed successfully.');
          }
        }
      } catch (err: any) {
        console.error("Failed to refresh Google token:", err);
      }
    }
  }

  // 2. OpenAI OAuth refresh
  const openaiProv = session.providers.openai;
  if (openaiProv && openaiProv.authType === 'oauth' && openaiProv.refreshToken) {
    if (!openaiProv.tokenExpiresAt || openaiProv.tokenExpiresAt - Date.now() < 5 * 60 * 1000) {
      try {
        console.log('Refreshing OpenAI access token...');
        const refreshed = await refreshOpenAiToken(openaiProv.refreshToken);
        if (refreshed) {
          openaiProv.accessToken = refreshed.accessToken;
          openaiProv.refreshToken = refreshed.refreshToken;
          openaiProv.tokenExpiresAt = Date.now() + (refreshed.expiresIn * 1000);
          sessionModified = true;
          console.log('OpenAI access token refreshed successfully.');
        }
      } catch (err: any) {
        console.error("Failed to refresh OpenAI token:", err);
      }
    }
  }

  if (sessionModified) {
    if (session.provider && session.providers[session.provider]) {
      const p = session.providers[session.provider];
      session.accessToken = p.accessToken;
      session.refreshToken = p.refreshToken;
      session.tokenExpiresAt = p.tokenExpiresAt;
    }
    await setSession(session.token, {
      email: session.email,
      provider: session.provider,
      authType: session.authType,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      tokenExpiresAt: session.tokenExpiresAt,
      connectionSource: session.connectionSource,
      providerEmail: session.providerEmail,
      connectedAt: session.connectedAt,
      providers: session.providers,
      expiresAt: session.expiresAt
    });
  }
  
  return session;
}

// Credentials helpers
async function readClaudeCredentials() {
  try {
    const keychainSecret = execSync(
      'security find-generic-password -s "Claude Code-credentials" -w 2>/dev/null',
      { encoding: 'utf8', timeout: 5000 }
    ).trim();
    if (keychainSecret) {
      const creds = JSON.parse(keychainSecret);
      const token = creds.claudeAiOauth?.accessToken || creds.oauthAccessToken || creds.accessToken;
      if (token) {
        return { accessToken: token, source: 'mac_keychain_claude_code', authType: 'oauth' };
      }
    }
  } catch { /* continue */ }

  const credPaths = [
    path.join(HOME_DIR, '.claude', '.credentials.json'),
    path.join(HOME_DIR, '.claude', 'credentials.json'),
    path.join(HOME_DIR, '.config', 'claude', 'credentials.json')
  ];
  
  for (const credPath of credPaths) {
    try {
      const raw = await fs.readFile(credPath, 'utf8');
      const creds = JSON.parse(raw);
      const token = creds.claudeAiOauth?.accessToken || creds.oauthAccessToken || creds.accessToken;
      if (token) {
        return { accessToken: token, source: 'claude_cli_file' };
      }
    } catch { /* try next */ }
  }

  if (process.env.ANTHROPIC_API_KEY) {
    return { accessToken: process.env.ANTHROPIC_API_KEY, source: 'env_var', authType: 'apikey' };
  }
  return null;
}

async function readCodexCredentials() {
  const codexAuthPath = path.join(HOME_DIR, '.codex', 'auth.json');
  try {
    const raw = await fs.readFile(codexAuthPath, 'utf8');
    const data = JSON.parse(raw);
    if (data.tokens?.access_token) {
      return {
        accessToken: data.tokens.access_token,
        refreshToken: data.tokens.refresh_token || null,
        accountId: data.tokens.account_id || null,
        idToken: data.tokens.id_token || null,
        authMode: data.auth_mode || 'chatgpt',
        lastRefresh: data.last_refresh || null,
        source: 'codex_cli'
      };
    }
    if (data.OPENAI_API_KEY) {
      return {
        accessToken: data.OPENAI_API_KEY,
        refreshToken: null,
        authMode: 'api_key',
        source: 'codex_cli_apikey'
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function refreshOpenAiToken(refreshToken: string) {
  try {
    const tokenRes = await fetch('https://auth0.openai.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: OPENAI_CODEX_CLIENT_ID,
        grant_type: 'refresh_token',
        refresh_token: refreshToken
      })
    });
    const tokenData: any = await tokenRes.json();
    if (!tokenRes.ok || tokenData.error) {
      console.warn('OpenAI token refresh failed:', tokenData.error_description || tokenData.error);
      return null;
    }
    try {
      const codexAuthPath = path.join(HOME_DIR, '.codex', 'auth.json');
      const raw = await fs.readFile(codexAuthPath, 'utf8');
      const data = JSON.parse(raw);
      data.tokens.access_token = tokenData.access_token;
      if (tokenData.refresh_token) data.tokens.refresh_token = tokenData.refresh_token;
      if (tokenData.id_token) data.tokens.id_token = tokenData.id_token;
      data.last_refresh = new Date().toISOString();
      await fs.writeFile(codexAuthPath, JSON.stringify(data, null, 2));
    } catch { /* ignored */ }
    return {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || refreshToken,
      idToken: tokenData.id_token || null,
      expiresIn: tokenData.expires_in
    };
  } catch (err) {
    console.error('OpenAI token refresh error:', err);
    return null;
  }
}

async function readGoogleAdcCredentials() {
  const adcPath = path.join(HOME_DIR, '.config', 'gcloud', 'application_default_credentials.json');
  try {
    const raw = await fs.readFile(adcPath, 'utf8');
    const data = JSON.parse(raw);
    if (data.type === 'authorized_user' && data.refresh_token) {
      return {
        clientId: data.client_id,
        clientSecret: data.client_secret,
        refreshToken: data.refresh_token,
        source: 'google_adc'
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function refreshGoogleAdcToken(clientId: string, clientSecret: string, refreshToken: string) {
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `client_id=${clientId}&client_secret=${clientSecret}&refresh_token=${refreshToken}&grant_type=refresh_token`
    });
    const tokenData: any = await tokenRes.json();
    if (tokenRes.ok) {
      return {
        accessToken: tokenData.access_token,
        expiresIn: tokenData.expires_in
      };
    }
    console.warn('Google ADC token refresh failed:', tokenData.error_description || tokenData.error);
    return null;
  } catch (err) {
    console.error('Google ADC token refresh error:', err);
    return null;
  }
}

async function resolveAllCredentials(session: any = null) {
  const creds: Record<string, any> = {
    claude: null,
    openai: null,
    gemini: null
  };

  if (session && session.providers?.claude) {
    creds.claude = { ...session.providers.claude };
  } else if (session && session.provider === 'claude') {
    creds.claude = { accessToken: session.accessToken, authType: session.authType, source: session.connectionSource };
  } else {
    const claudeCred = await readClaudeCredentials();
    if (claudeCred && claudeCred.accessToken) creds.claude = { ...claudeCred };
  }

  if (session && session.providers?.openai) {
    creds.openai = { ...session.providers.openai };
  } else if (session && session.provider === 'openai') {
    creds.openai = { accessToken: session.accessToken, authType: session.authType, source: session.connectionSource };
  } else {
    const openaiCred = await readCodexCredentials();
    if (openaiCred && (openaiCred.accessToken || openaiCred.refreshToken)) {
      if (openaiCred.authType === 'oauth' && openaiCred.refreshToken) {
        const refreshed = await refreshOpenAiToken(openaiCred.refreshToken);
        if (refreshed) openaiCred.accessToken = refreshed.accessToken;
      }
      if (openaiCred.accessToken) creds.openai = { ...openaiCred };
    }
  }

  if (session && session.providers?.gemini) {
    creds.gemini = { ...session.providers.gemini };
  } else if (session && session.provider === 'gemini') {
    creds.gemini = { accessToken: session.accessToken, authType: session.authType, source: session.connectionSource };
  } else {
    const geminiCred = await readGoogleAdcCredentials();
    if (geminiCred && (geminiCred.accessToken || geminiCred.refreshToken)) {
      if (geminiCred.authType === 'oauth' && geminiCred.refreshToken) {
        const refreshed = await refreshGoogleAdcToken(geminiCred.clientId, geminiCred.clientSecret, geminiCred.refreshToken);
        if (refreshed) geminiCred.accessToken = refreshed.accessToken;
      }
      if (geminiCred.accessToken) creds.gemini = { ...geminiCred };
    }
  }

  return creds;
}

function resolveCredentialForProvider(provider: string, session: any = null, allCreds: any = null, store: any = null) {
  if (allCreds && allCreds[provider]) {
    return {
      credential: allCreds[provider].accessToken,
      authType: allCreds[provider].authType,
      model: provider === 'openai' ? 'gpt-4o-mini' : provider === 'claude' ? 'claude-sonnet-4-6' : (store?.settings?.gemini?.model || 'gemini-2.5-flash')
    };
  }
  if (session && session.providers?.[provider]) {
    return {
      credential: session.providers[provider].accessToken,
      authType: session.providers[provider].authType,
      model: provider === 'openai' ? 'gpt-4o-mini' : provider === 'claude' ? 'claude-sonnet-4-6' : (store?.settings?.gemini?.model || 'gemini-2.5-flash')
    };
  }
  if (session && session.provider === provider) {
    return {
      credential: session.accessToken || session.apiKey,
      authType: session.authType || 'apikey',
      model: provider === 'openai' ? 'gpt-4o-mini' : provider === 'claude' ? 'claude-sonnet-4-6' : (store?.settings?.gemini?.model || 'gemini-2.5-flash')
    };
  }
  let credential = null;
  let authType = 'apikey';
  if (provider === 'gemini') {
    credential = store?.settings?.gemini?.apiKey || process.env.GEMINI_API_KEY;
  } else if (provider === 'claude') {
    credential = process.env.ANTHROPIC_API_KEY;
  } else if (provider === 'openai') {
    credential = process.env.OPENAI_API_KEY;
  }
  return {
    credential,
    authType,
    model: provider === 'openai' ? 'gpt-4o-mini' : provider === 'claude' ? 'claude-sonnet-4-6' : (store?.settings?.gemini?.model || 'gemini-2.5-flash')
  };
}

// Cache the gateway auth token so we don't read config on every AI call
let _gatewayAuthToken: string | null = null;
async function getGatewayAuthToken(): Promise<string | null> {
  if (_gatewayAuthToken) return _gatewayAuthToken;
  try {
    // Try multiple config locations
    const configPaths = [
      path.join(HOME_DIR, '.xoxiclaw', 'xoxiclaw.json'),
      path.join(HOME_DIR, '.openclaw', 'openclaw.json'),
    ];
    for (const cfgPath of configPaths) {
      try {
        const raw = await fs.readFile(cfgPath, 'utf8');
        const cfg = JSON.parse(raw);
        if (cfg.gateway?.auth?.token) {
          _gatewayAuthToken = cfg.gateway.auth.token;
          return _gatewayAuthToken;
        }
      } catch { /* try next */ }
    }
    // Also check env var
    const envToken = process.env.XOXICLAW_GATEWAY_TOKEN || process.env.OPENCLAW_GATEWAY_TOKEN;
    if (envToken) {
      _gatewayAuthToken = envToken;
      return _gatewayAuthToken;
    }
  } catch { /* no token available */ }
  return null;
}

// ---- XoxiClaw agent (gateway brain) config control ----
// Lets the dashboard edit the live agent model + messaging channels in
// ~/.xoxiclaw/xoxiclaw.json. Without this the brain's model/channels were not
// editable from the UI (only the dashboard's outreach providers were).
const xoxiclawConfigPath = path.join(HOME_DIR, '.xoxiclaw', 'xoxiclaw.json');

const AGENT_MODEL_CATALOG = [
  { id: 'xai/grok-build', label: 'Grok Build (xAI) — fast default' },
  { id: 'xai/grok-4.3', label: 'Grok 4.3 (xAI)' },
  { id: 'anthropic/claude-sonnet-4-6', label: 'Claude Sonnet 4.6 (Anthropic)' },
  { id: 'anthropic/claude-opus-4-8', label: 'Claude Opus 4.8 (Anthropic)' },
  { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash (Google)' },
  { id: 'openai/gpt-4o-mini', label: 'GPT-4o mini (OpenAI)' },
];

// tokenField must match each channel's config schema, or the gateway rejects the
// config on restart: telegram/discord use botToken, slack/whatsapp use token.
const AGENT_CHANNELS = [
  { id: 'telegram', label: 'Telegram', hint: 'Bot token from @BotFather', tokenField: 'botToken' },
  { id: 'discord', label: 'Discord', hint: 'Bot token from the Discord Developer Portal', tokenField: 'botToken' },
  { id: 'slack', label: 'Slack', hint: 'Bot token (xoxb-…)', tokenField: 'token' },
  { id: 'whatsapp', label: 'WhatsApp', hint: 'WhatsApp Cloud API token', tokenField: 'token' },
];

async function loadAgentConfig(): Promise<any> {
  const raw = await fs.readFile(xoxiclawConfigPath, 'utf8');
  return JSON.parse(raw);
}

async function saveAgentConfig(cfg: any): Promise<void> {
  await fs.writeFile(xoxiclawConfigPath, JSON.stringify(cfg, null, 2));
}

function readAgentModel(cfg: any): string {
  const m = cfg?.agents?.defaults?.model;
  return typeof m === 'string' ? m : (m?.primary || '');
}

// ---- Secrets / API-key management (xoxiclaw/.env) ----
// OpenClaw auto-loads ./.env, so keys set here reach both the agent (provider
// resolution) and the dashboard's own source integrations. The dashboard manages
// the file so the operator never edits it by hand. Full secrets are never
// returned to the client — only a masked hint + whether each key is set.
const envPath = path.join(PACKAGE_ROOT, '.env');

// Load the package-root .env into process.env once at startup, so secrets set via
// the dashboard are available even when the gateway is launched from another dir
// (OpenClaw's own loader only reads ./.env relative to cwd). Existing env wins.
(function loadHubEnv() {
  try {
    for (const line of readFileSync(envPath, 'utf8').split('\n')) {
      if (line.trimStart().startsWith('#')) continue;
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch { /* no .env yet */ }
})();

const SECRET_GROUPS: { id: string; label: string; keys: { key: string; label: string; plain?: boolean }[] }[] = [
  { id: 'ai', label: 'AI Providers (API key mode)', keys: [
    { key: 'ANTHROPIC_API_KEY', label: 'Anthropic (Claude)' },
    { key: 'OPENAI_API_KEY', label: 'OpenAI (GPT)' },
    { key: 'GEMINI_API_KEY', label: 'Google Gemini' },
    { key: 'XAI_API_KEY', label: 'xAI (Grok)' },
  ] },
  { id: 'leads', label: 'Lead Sourcing', keys: [
    { key: 'GOOGLE_PLACES_API_KEY', label: 'Google Places' },
    { key: 'TAVILY_API_KEY', label: 'Tavily Search' },
    { key: 'SERPER_API_KEY', label: 'Serper Search' },
    { key: 'BRAVE_API_KEY', label: 'Brave Search' },
    { key: 'HUNTER_API_KEY', label: 'Hunter (email enrichment)' },
  ] },
  { id: 'email', label: 'Outreach Email (Workspace / SMTP)', keys: [
    { key: 'OUTREACH_FROM_EMAIL', label: 'From Email', plain: true },
    { key: 'SMTP_HOST', label: 'SMTP Host', plain: true },
    { key: 'SMTP_PORT', label: 'SMTP Port', plain: true },
    { key: 'SMTP_USER', label: 'SMTP User', plain: true },
    { key: 'SMTP_PASS', label: 'SMTP Password' },
  ] },
  { id: 'whatsapp', label: 'WhatsApp Outreach', keys: [
    { key: 'WHATSAPP_CLOUD_TOKEN', label: 'Cloud API Token' },
    { key: 'WHATSAPP_PHONE_NUMBER_ID', label: 'Phone Number ID', plain: true },
    { key: 'TWILIO_ACCOUNT_SID', label: 'Twilio SID', plain: true },
    { key: 'TWILIO_AUTH_TOKEN', label: 'Twilio Auth Token' },
    { key: 'TWILIO_WHATSAPP_FROM', label: 'Twilio WhatsApp From', plain: true },
  ] },
  { id: 'telegram', label: 'Telegram (admin control)', keys: [
    { key: 'TELEGRAM_BOT_TOKEN', label: 'Bot Token' },
  ] },
];
const MANAGED_SECRET_KEYS = new Set(SECRET_GROUPS.flatMap((g) => g.keys.map((k) => k.key)));

async function readEnvFile(): Promise<Record<string, string>> {
  try {
    const raw = await fs.readFile(envPath, 'utf8');
    const out: Record<string, string> = {};
    for (const line of raw.split('\n')) {
      if (line.trimStart().startsWith('#')) continue;
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m) out[m[1]] = m[2];
    }
    return out;
  } catch { return {}; }
}

// Preserve unmanaged lines/comments; update matching keys in place, append new ones.
async function writeEnvKeys(updates: Record<string, string>): Promise<void> {
  let lines: string[] = [];
  try { lines = (await fs.readFile(envPath, 'utf8')).split('\n'); } catch { /* new file */ }
  const seen = new Set<string>();
  const next = lines.map((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=/);
    if (m && m[1] in updates) { seen.add(m[1]); return `${m[1]}=${updates[m[1]]}`; }
    return line;
  });
  for (const [k, v] of Object.entries(updates)) {
    if (!seen.has(k)) next.push(`${k}=${v}`);
  }
  await fs.writeFile(envPath, next.join('\n'));
}

function maskSecret(v: string, plain: boolean): string {
  if (!v) return '';
  if (plain) return v;
  return v.length <= 8 ? '••••' : `${v.slice(0, 3)}…${v.slice(-3)}`;
}

// ---- Real lead sourcing. The agent uses whatever source keys are configured
// (Places for businesses/institutions, web search for everyone); when none are
// set it falls back to LLM-only generation. Each source fails soft. ----
type RawLead = { name?: string; organization?: string; location?: string; website?: string; snippet?: string; source: string };

async function searchGooglePlaces(query: string): Promise<RawLead[]> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return [];
  try {
    const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&key=${key}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) return [];
    const data: any = await r.json();
    return (data.results || []).slice(0, 8).map((p: any) => ({
      organization: p.name,
      location: p.formatted_address,
      website: p.website,
      snippet: Array.isArray(p.types) ? p.types.join(', ') : '',
      source: 'Google Places',
    }));
  } catch { return []; }
}

async function searchWeb(query: string): Promise<RawLead[]> {
  if (process.env.TAVILY_API_KEY) {
    try {
      const r = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: process.env.TAVILY_API_KEY, query, max_results: 8 }),
        signal: AbortSignal.timeout(12000),
      });
      if (r.ok) {
        const d: any = await r.json();
        return (d.results || []).map((x: any) => ({ organization: x.title, website: x.url, snippet: x.content, source: 'Tavily Search' }));
      }
    } catch { /* fail soft */ }
  }
  if (process.env.SERPER_API_KEY) {
    try {
      const r = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: { 'X-API-KEY': process.env.SERPER_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: query, num: 8 }),
        signal: AbortSignal.timeout(12000),
      });
      if (r.ok) {
        const d: any = await r.json();
        return (d.organic || []).map((x: any) => ({ organization: x.title, website: x.link, snippet: x.snippet, source: 'Serper Search' }));
      }
    } catch { /* fail soft */ }
  }
  if (process.env.BRAVE_API_KEY) {
    try {
      const r = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=8`, {
        headers: { 'X-Subscription-Token': process.env.BRAVE_API_KEY, Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
      });
      if (r.ok) {
        const d: any = await r.json();
        return (d.web?.results || []).map((x: any) => ({ organization: x.title, website: x.url, snippet: x.description, source: 'Brave Search' }));
      }
    } catch { /* fail soft */ }
  }
  return [];
}

async function sourceRealLeads(query: string, category: string): Promise<RawLead[]> {
  const out: RawLead[] = [];
  if (category === 'Business' || category === 'Institution') {
    out.push(...(await searchGooglePlaces(query)));
  }
  out.push(...(await searchWeb(query)));
  return out.slice(0, 10);
}

// ---- Real outreach send (email + WhatsApp). No external deps. ----

// Fill {{placeholders}} from the contact so outreach works without an AI call.
function substituteVars(text: string, contact: any, brand: any): string {
  const firstName = String(contact?.name || '').trim().split(/\s+/)[0] || 'there';
  const map: Record<string, string> = {
    first_name: firstName,
    name: contact?.name || '',
    full_name: contact?.name || '',
    company_name: contact?.organization || '',
    organization: contact?.organization || '',
    segment: contact?.segment || '',
    location: contact?.location || '',
    portfolio_link: (brand?.website ? `https://${String(brand.website).replace(/^https?:\/\//, '')}` : 'https://xoxi.me'),
    link: 'https://xoxi.me',
    brand: brand?.name || 'XOXI',
  };
  return String(text || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) => (k in map ? map[k] : ''));
}

type SendResult = { ok: boolean; channel: string; error?: string };

async function sendWhatsApp(to: string, text: string): Promise<SendResult> {
  const cleanTo = to.replace(/[^\d+]/g, '');
  if (process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
    try {
      const r = await fetch(`https://graph.facebook.com/v18.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_CLOUD_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: cleanTo.replace(/^\+/, ''), type: 'text', text: { body: text } }),
        signal: AbortSignal.timeout(15000),
      });
      if (r.ok) return { ok: true, channel: 'WhatsApp (Cloud API)' };
      return { ok: false, channel: 'WhatsApp (Cloud API)', error: `${r.status}: ${(await r.text()).slice(0, 160)}` };
    } catch (e: any) { return { ok: false, channel: 'WhatsApp (Cloud API)', error: e.message }; }
  }
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM) {
    try {
      const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
      const form = new URLSearchParams({ From: `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`, To: `whatsapp:${cleanTo}`, Body: text });
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: AbortSignal.timeout(15000),
      });
      if (r.ok) return { ok: true, channel: 'WhatsApp (Twilio)' };
      return { ok: false, channel: 'WhatsApp (Twilio)', error: `${r.status}: ${(await r.text()).slice(0, 160)}` };
    } catch (e: any) { return { ok: false, channel: 'WhatsApp (Twilio)', error: e.message }; }
  }
  return { ok: false, channel: 'WhatsApp', error: 'WhatsApp not configured. Add Cloud API or Twilio keys in Secrets & APIs.' };
}

// Minimal SMTP-over-implicit-TLS sender (port 465). Works with Gmail / Google
// Workspace app passwords. No npm dependency.
function smtpSend(o: { host: string; port: number; user: string; pass: string; from: string; fromName?: string; to: string; subject: string; body: string }): Promise<void> {
  return new Promise((resolve, reject) => {
    const fromHeader = o.fromName ? `${o.fromName} <${o.from}>` : o.from;
    const data =
      `From: ${fromHeader}\r\nTo: ${o.to}\r\nSubject: ${o.subject}\r\n` +
      `MIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n` +
      o.body.replace(/\r?\n/g, '\r\n').replace(/(^|\r\n)\./g, '$1..');
    const steps = [
      { cmd: `EHLO xoxiclaw\r\n`, ok: [250] },
      { cmd: `AUTH LOGIN\r\n`, ok: [334] },
      { cmd: `${Buffer.from(o.user).toString('base64')}\r\n`, ok: [334] },
      { cmd: `${Buffer.from(o.pass).toString('base64')}\r\n`, ok: [235] },
      { cmd: `MAIL FROM:<${o.from}>\r\n`, ok: [250] },
      { cmd: `RCPT TO:<${o.to}>\r\n`, ok: [250, 251] },
      { cmd: `DATA\r\n`, ok: [354] },
      { cmd: `${data}\r\n.\r\n`, ok: [250] },
      { cmd: `QUIT\r\n`, ok: [221] },
    ];
    let idx = -1;
    let buf = '';
    const socket = tls.connect({ host: o.host, port: o.port, servername: o.host });
    const timer = setTimeout(() => { try { socket.destroy(); } catch {} reject(new Error('SMTP timeout')); }, 20000);
    const done = (err?: Error) => { clearTimeout(timer); try { socket.destroy(); } catch {} err ? reject(err) : resolve(); };
    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split('\r\n').filter(Boolean);
      const last = lines[lines.length - 1];
      if (!last || !/^\d{3} /.test(last)) return; // wait for final (non-continuation) line
      buf = '';
      const code = parseInt(last.slice(0, 3), 10);
      const expected = idx < 0 ? [220] : steps[idx].ok;
      if (!expected.includes(code)) return done(new Error(`SMTP ${last}`));
      idx++;
      if (idx >= steps.length) return done();
      socket.write(steps[idx].cmd);
    });
    socket.on('error', (e) => done(e));
  });
}

async function sendEmail(to: string, subject: string, body: string): Promise<SendResult> {
  const host = process.env.SMTP_HOST, user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
  const port = parseInt(process.env.SMTP_PORT || '465', 10);
  if (!host || !user || !pass) {
    return { ok: false, channel: 'Email', error: 'Email not configured. Add SMTP_HOST / SMTP_USER / SMTP_PASS (port 465) in Secrets & APIs.' };
  }
  try {
    await smtpSend({
      host, port, user, pass,
      from: process.env.OUTREACH_FROM_EMAIL || user,
      fromName: process.env.OUTREACH_FROM_NAME || 'XOXI Promotion Team',
      to, subject, body,
    });
    return { ok: true, channel: `Email (${host})` };
  } catch (e: any) { return { ok: false, channel: 'Email', error: e.message }; }
}

// Shared real-send: approval-gate → personalize → send via the template's channel
// → mark the contact Sent. Used by both /api/outreach/send and the copilot skills,
// so chat and the dashboard buttons behave identically. Mutates store.contacts.
async function sendOutreachToContact(store: any, contactId: string, templateId: string): Promise<{ ok: boolean; channel?: string; error?: string; contact?: any }> {
  const contact = (store.contacts || []).find((c: any) => c.id === contactId);
  const template = (store.templates || []).find((t: any) => t.id === templateId);
  if (!contact) return { ok: false, error: 'Contact not found' };
  if (!template) return { ok: false, error: 'Template not found' };
  if (String(template.status || '').toLowerCase() !== 'approved') return { ok: false, error: 'Template is not approved. Approve it before sending.' };

  const subject = substituteVars(template.subject || `A quick note from ${store.brand?.name || 'XOXI'}`, contact, store.brand);
  const message = substituteVars(template.body || '', contact, store.brand);
  const channel = String(template.type || '').toLowerCase();

  let result: SendResult;
  if (channel === 'whatsapp') {
    if (!contact.whatsapp) return { ok: false, error: 'Contact has no WhatsApp number' };
    result = await sendWhatsApp(contact.whatsapp, message);
  } else {
    if (!contact.email) return { ok: false, error: 'Contact has no email' };
    result = await sendEmail(contact.email, subject, message);
  }
  if (!result.ok) return { ok: false, channel: result.channel, error: result.error };

  const now = new Date().toISOString();
  store.contacts = (store.contacts || []).map((c: any) => (c.id === contactId
    ? { ...c, outreachStatus: 'Sent', status: 'contacted', stage: 'Follow-up', lastContacted: now, nextAction: 'Await reply (follow up in 3 days)' }
    : c));
  return { ok: true, channel: result.channel, contact: store.contacts.find((c: any) => c.id === contactId) };
}

async function callAi(provider: string, credential: string, prompt: string, jsonMode: boolean = false, authType: string = 'apikey', model: string | null = null, localPort: number = 18789) {
  // Strategy 1: XoxiClaw gateway chat completions (preferred — uses gateway's own auth pipeline)
  try {
    const gatewayToken = await getGatewayAuthToken();
    const gatewayHeaders: Record<string, string> = { "Content-Type": "application/json" };
    if (gatewayToken) {
      gatewayHeaders["Authorization"] = `Bearer ${gatewayToken}`;
    }
    const response = await fetch(`http://127.0.0.1:${localPort}/v1/chat/completions`, {
      method: "POST",
      headers: gatewayHeaders,
      body: JSON.stringify({
        model: "openclaw",
        messages: [{ role: "user", content: prompt }],
        response_format: jsonMode ? { type: "json_object" } : undefined
      }),
      signal: AbortSignal.timeout(60000)
    });
    if (response.ok) {
      const data: any = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (content) return content;
    } else {
      const errBody = await response.text().catch(() => '');
      console.log(`XoxiClaw gateway returned ${response.status}: ${errBody.slice(0, 200)}. Falling back...`);
    }
  } catch (gatewayErr: any) {
    console.log(`XoxiClaw local gateway call failed: ${gatewayErr.message}. Falling back to CLI/Direct API...`);
  }

  // Strategy 2: CLI fallback — async exec so it never blocks the gateway event
  // loop (the old execSync froze every request for up to its timeout).
  try {
    const escapedPrompt = prompt.replace(/'/g, "'\\''");
    const { stdout } = await execAsync(
      `xoxiclaw agent --message '${escapedPrompt}' --no-stream --thinking none 2>/dev/null`,
      { encoding: 'utf8', timeout: 60000, maxBuffer: 10 * 1024 * 1024 }
    );
    if (stdout && stdout.trim()) return stdout.trim();
  } catch (cliErr: any) {
    console.log(`XoxiClaw CLI fallback call failed: ${cliErr.message}. Falling back to Direct API...`);
  }

  // Strategy 3: Direct API calls
  if (!credential) {
    throw new Error("No AI credentials available. Start XoxiClaw gateway or add API keys in Settings.");
  }
  const activeModel = model || (provider === 'openai' ? 'gpt-4o-mini' : provider === 'claude' ? 'claude-sonnet-4-6' : 'gemini-2.5-flash');
  if (provider === 'openai') {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${credential}`
      },
      body: JSON.stringify({
        model: activeModel,
        messages: [{ role: "user", content: prompt }],
        response_format: jsonMode ? { type: "json_object" } : undefined
      })
    });
    if (!res.ok) {
      const err: any = await res.json().catch(()=>({}));
      throw new Error(err.error?.message || `OpenAI returned status ${res.status}`);
    }
    const data: any = await res.json();
    return data.choices?.[0]?.message?.content;
  } else if (provider === 'claude') {
    const headers: Record<string, string> = {
      "content-type": "application/json"
    };
    // Claude sk-ant-* tokens (including CLI OAuth tokens sk-ant-oat01-*)
    // must always use x-api-key header, not Authorization: Bearer
    headers["anthropic-version"] = "2023-06-01";
    if (authType === 'oauth' && !credential.startsWith('sk-ant-')) {
      headers["Authorization"] = `Bearer ${credential}`;
    } else {
      headers["x-api-key"] = credential;
    }
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: activeModel === 'claude-sonnet-4-6' ? 'claude-3-5-sonnet-20241022' : activeModel,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 4000
      })
    });
    if (!res.ok) {
      const err: any = await res.json().catch(()=>({}));
      throw new Error(err.error?.message || `Anthropic returned status ${res.status}`);
    }
    const data: any = await res.json();
    return data.content?.[0]?.text;
  } else {
    // gemini
    const url = authType === 'oauth' 
      ? `https://generativelanguage.googleapis.com/v1beta/models/${activeModel}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${activeModel}:generateContent?key=${credential}`;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (authType === 'oauth') {
      headers["Authorization"] = `Bearer ${credential}`;
    }
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: jsonMode ? { responseMimeType: "application/json" } : undefined
      })
    });
    if (!res.ok) {
      const err: any = await res.json().catch(()=>({}));
      throw new Error(err.error?.message || `Gemini returned status ${res.status}`);
    }
    const data: any = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text;
  }
}

async function runOutreachForContact(store: any, contactId: string, templateId: string, provider: string, credential: string, model: string | null, authType: string = 'apikey', localPort: number = 18789) {
  const contactIdx = store.contacts.findIndex((c: any) => c.id === contactId);
  const template = store.templates.find((t: any) => t.id === templateId);
  
  if (contactIdx === -1) throw new Error("Contact not found");
  if (!template) throw new Error("Template not found");
  
  const contact = store.contacts[contactIdx];
  const prompt = `We are XOXI, a portfolio-first professional hiring and discovery platform. We are executing an outreach campaign.
We have a target contact:
Name: ${contact.name}
Organization/Company: ${contact.organization}
Category: ${contact.category}
Segment: ${contact.segment}
Notes about them: ${contact.notes}

We are using this template (channel format is ${template.type}):
Subject: ${template.subject || "None"}
Body:
${template.body}

YOUR TASKS:
1. Personalize the template body for this contact. Replace placeholders like {{first_name}} or {{company_name}} and write a tailored message referencing their segment or organization naturally. Keep the tone professional and helpful.
2. Simulate the contact's response. Decide if they reply positively (outcome = "Replied"), negatively/decline (outcome = "Delivered"), or just receive it with no reply (outcome = "Delivered").
   Note: At least 40% of the time, make them reply positively ("Replied") with a realistic question or expression of interest, so we can test the human takeover workflow.
3. If they reply, write a realistic, brief reply from their perspective. For example: "This sounds interesting. We are actually looking to hire Web developers next month. Can we schedule a brief demo?" or "Thanks for reaching out, how does the education verification work?".

You MUST return a JSON object with this exact structure:
{
  "personalizedMessage": "string (the final sent message)",
  "outcome": "Replied" | "Delivered" | "Sent",
  "replyMessage": "string (the simulated reply from the contact, or null if outcome is Sent or Delivered)",
  "replyTime": "string (e.g. 2 mins ago, Just now, or null)"
}

Do not return any surrounding text or markdown wrappers, just the raw JSON object.`;

  const activeModel = model || (provider === 'openai' ? 'gpt-4o-mini' : provider === 'claude' ? 'claude-sonnet-4-6' : 'gemini-2.5-flash');
  const responseText = await callAi(provider, credential, prompt, true, authType, activeModel, localPort);
  const result = JSON.parse(responseText.trim());
  
  contact.outreachStatus = result.outcome;
  contact.aiOutreach = {
    personalizedMessage: result.personalizedMessage,
    replyMessage: result.replyMessage,
    replyTime: result.replyTime || "Just now",
    sentTime: new Date().toISOString(),
    templateId: templateId
  };
  
  if (result.outcome === 'Replied') {
    contact.status = 'qualified';
    contact.stage = 'Human Takeover';
  } else {
    contact.status = 'contacted';
    contact.stage = 'Follow-up';
  }
  
  const audienceKey = contact.category;
  const cIdx = store.campaigns.findIndex((cam: any) => cam.audience.includes(audienceKey) || cam.audience.includes(audienceKey + 's'));
  if (cIdx > -1) {
    store.campaigns[cIdx].sent = (store.campaigns[cIdx].sent || 0) + 1;
    if (result.outcome === 'Replied') {
      store.campaigns[cIdx].replies = (store.campaigns[cIdx].replies || 0) + 1;
    }
  }
  
  store.contacts[contactIdx] = contact;
  return contact;
}

export async function handleXoxiApiRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> {
  const urlRaw = req.url || "/";
  const url = new URL(urlRaw, "http://localhost");
  const pathname = url.pathname;
  
  if (!pathname.startsWith("/api/")) {
    return false;
  }
  // Exclude XoxiClaw media outgoing paths
  if (pathname.startsWith("/api/chat/media/outgoing/")) {
    return false;
  }

  const localPort = req.socket.localPort || 18789;

  // XoxiClaw Gateway health check. If this handler is executing, the gateway is
  // up and serving — report online directly. The old self-fetch to /v1/models (or
  // /health) used req.socket.localPort, which is the internal handler port, not the
  // public 18789, so it always missed and produced a false "Gateway Offline" banner.
  if (pathname === "/api/gateway/status" && req.method === "GET") {
    json(res, 200, { online: true, gateway: `http://127.0.0.1:${localPort}` });
    return true;
  }

  if (pathname === "/api/session" && req.method === "GET") {
    await loadSessions();
    const session = getSession(req);
    const store = await loadStore();
    const allCreds = await resolveAllCredentials(session);
    json(res, 200, {
      authenticated: Boolean(session),
      admin: session ? { email: session.email, role: "super_admin", provider: session.provider } : null,
      provider: session?.provider || null,
      providers: session?.providers || {},
      allCreds: {
        claude: Boolean(allCreds.claude),
        openai: Boolean(allCreds.openai),
        gemini: Boolean(allCreds.gemini)
      },
      mainAiProvider: store.settings?.aiConfig?.mainAiProvider || 'claude'
    });
    return true;
  }

  if (pathname === "/api/login" && req.method === "POST") {
    const body = await readBody(req);
    if (body.provider && body.apiKey) {
      const { provider, apiKey } = body;
      try {
        const testPrompt = "Say the word 'success'";
        const result = await callAi(provider, apiKey, testPrompt, false, 'apikey', null, localPort);
        if (!result || !result.toLowerCase().includes("success")) {
          throw new Error("Provider test call returned invalid content.");
        }
        const token = crypto.randomBytes(32).toString("hex");
        await setSession(token, {
          email: `${provider}_user@xoxi.me`,
          provider: provider,
          apiKey: apiKey,
          expiresAt: Date.now() + SESSION_TTL_MS
        });
        json(
          res,
          200,
          { authenticated: true, admin: { email: `${provider}_user@xoxi.me`, role: "super_admin", provider } },
          {
            "set-cookie": `xoxi_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`
          }
        );
      } catch (err: any) {
        json(res, 403, { error: `Authentication failed: ${err.message}` });
      }
      return true;
    }

    const emailOk = timingSafeEqualText(body.email || "", ADMIN_EMAIL);
    const passwordOk = timingSafeEqualText(body.password || "", ADMIN_PASSWORD);
    if (!emailOk || !passwordOk) {
      json(res, 403, { error: "Invalid email or password" });
      return true;
    }
    const token = createSession();
    json(
      res,
      200,
      { authenticated: true, admin: { email: ADMIN_EMAIL, role: "super_admin" } },
      {
        "set-cookie": `xoxi_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`
      }
    );
    return true;
  }

  if (pathname === "/api/logout" && req.method === "POST") {
    const { xoxi_session: token } = parseCookies(req);
    if (token) await deleteSession(token);
    json(res, 200, { authenticated: false }, {
      "set-cookie": "xoxi_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"
    });
    return true;
  }

  if (pathname === "/api/state" && req.method === "GET") {
    if (!await requireSession(req, res)) return true;
    const store = await loadStore();
    json(res, 200, store);
    return true;
  }

  if (pathname === "/api/state" && req.method === "PUT") {
    const session = await requireSession(req, res);
    if (!session) return true;
    const body = await readBody(req);
    const { auditMessage, ...incomingStore } = body;
    const store = await saveStore({
      ...incomingStore,
      auditLog: [
        {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          actor: session.email,
          action: "state_updated",
          detail: auditMessage || "Promotion state updated"
        },
        ...(Array.isArray(incomingStore.auditLog) ? incomingStore.auditLog : [])
      ].slice(0, 80)
    });
    json(res, 200, store);
    return true;
  }

  if (pathname === "/api/ai/research" && req.method === "POST") {
    const session = await requireSession(req, res);
    if (!session) return true;
    const body = await readBody(req);
    const { query, category } = body;
    if (!query || !category) {
      json(res, 400, { error: "Query and category are required parameters." });
      return true;
    }
    const store = await loadStore();
    const allCreds = await resolveAllCredentials(session);
    let researchProvider = 'gemini';
    let { credential: researchCredential, authType: researchAuthType, model: researchModel } = resolveCredentialForProvider('gemini', session, allCreds, store);

    if (!researchCredential) {
      const providersOrder = ['gemini', 'claude', 'openai'];
      for (const prov of providersOrder) {
        const resolved = resolveCredentialForProvider(prov, session, allCreds, store);
        if (resolved.credential) {
          researchProvider = prov;
          researchCredential = resolved.credential;
          researchAuthType = resolved.authType;
          researchModel = resolved.model;
          break;
        }
      }
    }
    
    const xoxiContext = await loadXoxiContext();
    // Pull REAL results from whatever lead sources are configured. The LLM then
    // qualifies/structures them. With no source keys, it generates leads (clearly
    // marked) so the feature still works before keys are added.
    const realLeads = await sourceRealLeads(query, category);
    const usedRealSources = realLeads.length > 0;
    const sourcesUsed = [...new Set(realLeads.map((l) => l.source))];

    const sharedSchema = `XOXI CONTEXT (use this to judge each lead's fit and to write a specific "notes" reason):
${xoxiContext}

Each contact object MUST have this structure:
{
  "id": "contact-${category.toLowerCase()}-${Date.now()}-" + index,
  "name": "string (person full name; infer a plausible contact person if unknown)",
  "organization": "string",
  "category": "${category}",
  "segment": "string (specific sub-niche)",
  "location": "string (City, Country)",
  "email": "string (professional email; infer from the org domain when not given)",
  "whatsapp": "string (international phone, or empty if unknown)",
  "status": "new",
  "stage": "Research",
  "priority": "High" | "Medium" | "Low",
  "score": number (60-99 fit),
  "owner": "Strategy Lead" | "Influencer Desk" (Influencer Desk for Influencers, else Strategy Lead),
  "tags": ["array","of","strings"],
  "source": "string",
  "lastContacted": "",
  "outreachStatus": "Discovered",
  "nextAction": "string",
  "notes": "string (why this lead fits XOXI: portfolio verification, AI candidate ranking, Europass CV, one-click apply, etc.)"
}
Return ONLY the raw JSON array, no markdown.`;

    const prompt = usedRealSources
      ? `You are a B2B lead qualifier for XOXI, a portfolio-first hiring and discovery platform.
Below are REAL search results for "${query}" (target category: ${category}). Turn them into up to ${realLeads.length} qualified XOXI leads.
RULES: use the REAL organization names, websites and locations from the data — do NOT invent organizations. Set each lead's "source" to the source it came from. Skip irrelevant results.

REAL RESULTS:
${JSON.stringify(realLeads, null, 2)}

${sharedSchema}`
      : `You are a professional B2B lead researcher for XOXI, a portfolio-first hiring and discovery platform.
No live lead-source API keys are configured, so generate exactly 5 realistic, target-fit leads for query "${query}" and category "${category}". Set each lead's "source" to "AI Suggested (add a lead-source key for real data)".

${sharedSchema}`;

    try {
      const responseText = await callAi(researchProvider, researchCredential || '', prompt, true, researchAuthType, researchModel, localPort);
      let parsedLeads = JSON.parse(responseText.trim());
      if (!Array.isArray(parsedLeads)) {
        if (parsedLeads.leads) parsedLeads = parsedLeads.leads;
        else if (parsedLeads.contacts) parsedLeads = parsedLeads.contacts;
        else throw new Error("Response JSON is not an array of leads.");
      }
      
      parsedLeads = parsedLeads.map((l: any, i: number) => ({
        ...l,
        id: l.id || `contact-${category.toLowerCase()}-${Date.now()}-${i}`,
        category: category,
        outreachStatus: "Discovered"
      }));

      store.contacts = [...parsedLeads, ...store.contacts];
      const updatedStore = await saveStore({
        ...store,
        auditLog: [
          {
            id: crypto.randomUUID(),
            at: new Date().toISOString(),
            actor: session.email,
            action: "leads_scraped",
            detail: usedRealSources
              ? `Researched ${parsedLeads.length} ${category} leads for "${query}" via ${sourcesUsed.join(', ')}.`
              : `Generated ${parsedLeads.length} ${category} leads for "${query}" (no lead-source key — AI suggested).`
          },
          ...(store.auditLog || [])
        ].slice(0, 80)
      });
      json(res, 200, { success: true, count: parsedLeads.length, sources: sourcesUsed, realData: usedRealSources, store: updatedStore });
    } catch (err: any) {
      console.error("AI lead generation failed:", err);
      json(res, 500, { error: `AI Research Failed: ${err.message}` });
    }
    return true;
  }

  // Real outreach send — personalizes the APPROVED template and sends via the
  // real channel (Email/WhatsApp). Requires the channel to be configured.
  if (pathname === '/api/outreach/send' && req.method === 'POST') {
    const session = await requireSession(req, res);
    if (!session) return true;
    const body = await readBody(req);
    const { contactId, templateId } = body;
    const store = await loadStore();
    const r = await sendOutreachToContact(store, contactId, templateId);
    if (!r.ok) {
      const code = r.error?.includes('not found') ? 404 : r.error?.includes('not approved') || r.error?.includes('no ') ? 400 : 502;
      json(res, code, { error: r.error, channel: r.channel });
      return true;
    }
    const updatedStore = await saveStore({
      ...store,
      auditLog: [
        { id: crypto.randomUUID(), at: new Date().toISOString(), actor: session.email, action: 'outreach_sent', detail: `Sent to ${r.contact.name || r.contact.email || r.contact.whatsapp} via ${r.channel}.` },
        ...(store.auditLog || []),
      ].slice(0, 80),
    });
    json(res, 200, { success: true, channel: r.channel, store: updatedStore });
    return true;
  }

  if (pathname === "/api/ai/simulate-outreach" && req.method === "POST") {
    const session = await requireSession(req, res);
    if (!session) return true;
    const body = await readBody(req);
    const { contactId, templateId } = body;
    if (!contactId || !templateId) {
      json(res, 400, { error: "Contact ID and Template ID are required." });
      return true;
    }
    const store = await loadStore();
    const allCreds = await resolveAllCredentials(session);
    let outreachProvider = 'openai';
    let { credential: outreachCredential, authType: outreachAuthType, model: outreachModel } = resolveCredentialForProvider('openai', session, allCreds, store);

    if (!outreachCredential) {
      const providersOrder = ['openai', 'claude', 'gemini'];
      for (const prov of providersOrder) {
        const resolved = resolveCredentialForProvider(prov, session, allCreds, store);
        if (resolved.credential) {
          outreachProvider = prov;
          outreachCredential = resolved.credential;
          outreachAuthType = resolved.authType;
          outreachModel = resolved.model;
          break;
        }
      }
    }

    try {
      const contact = await runOutreachForContact(store, contactId, templateId, outreachProvider, outreachCredential || '', outreachModel, outreachAuthType, localPort);
      const updatedStore = await saveStore({
        ...store,
        auditLog: [
          {
            id: crypto.randomUUID(),
            at: new Date().toISOString(),
            actor: session.email,
            action: "outreach_dispatched",
            detail: `AI personalized and sent outreach to ${contact.name} via ${outreachProvider}.`
          },
          ...(store.auditLog || [])
        ].slice(0, 80)
      });
      json(res, 200, { success: true, contact, store: updatedStore });
    } catch (err: any) {
      console.error("AI outreach simulation failed:", err);
      json(res, 500, { error: `Outreach Simulation Failed: ${err.message}` });
    }
    return true;
  }

  if (pathname === "/api/ai/chat" && req.method === "POST") {
    const session = await requireSession(req, res);
    if (!session) return true;
    const body = await readBody(req);
    const { message, chatHistory } = body;
    if (!message) {
      json(res, 400, { error: "Message is required" });
      return true;
    }
    const store = await loadStore();
    const allCreds = await resolveAllCredentials(session);
    const xoxiContext = await loadXoxiContext();

    const mainAiProviderSetting = store.settings?.aiConfig?.mainAiProvider || 'claude';
    let managerProvider = mainAiProviderSetting;
    let managerCredential = null;
    let managerAuthType = 'apikey';
    let managerModel = 'claude-sonnet-4-6';

    const resolvedManager = resolveCredentialForProvider(managerProvider, session, allCreds, store);
    if (resolvedManager.credential) {
      managerCredential = resolvedManager.credential;
      managerAuthType = resolvedManager.authType;
      managerModel = resolvedManager.model;
    } else {
      const providersOrder = [mainAiProviderSetting, 'claude', 'gemini', 'openai'];
      let found = false;
      for (const prov of providersOrder) {
        const resolved = resolveCredentialForProvider(prov, session, allCreds, store);
        if (resolved.credential) {
          managerProvider = prov;
          managerCredential = resolved.credential;
          managerAuthType = resolved.authType;
          managerModel = resolved.model;
          found = true;
          break;
        }
      }
      if (!found) {
        managerProvider = session.provider || store.settings?.gemini?.provider || 'gemini';
        if (session.provider === managerProvider) {
          managerCredential = session.accessToken || session.apiKey;
          managerAuthType = session.authType || 'apikey';
        } else {
          managerAuthType = 'apikey';
          if (managerProvider === 'openai') managerCredential = process.env.OPENAI_API_KEY;
          else if (managerProvider === 'claude') managerCredential = process.env.ANTHROPIC_API_KEY;
          else managerCredential = store.settings?.gemini?.apiKey || process.env.GEMINI_API_KEY;
        }
        managerModel = store.settings?.gemini?.model || (managerProvider === 'openai' ? 'gpt-4o-mini' : managerProvider === 'claude' ? 'claude-sonnet-4-6' : 'gemini-2.5-flash');
      }
    }

    let outreachProvider = 'openai';
    let outreachCredential = null;
    let outreachAuthType = 'apikey';
    let outreachModel = 'gpt-4o-mini';
    const resolvedOutreach = resolveCredentialForProvider('openai', session, allCreds, store);
    if (resolvedOutreach.credential) {
      outreachCredential = resolvedOutreach.credential;
      outreachAuthType = resolvedOutreach.authType;
      outreachModel = resolvedOutreach.model;
    } else {
      outreachProvider = managerProvider;
      outreachCredential = managerCredential;
      outreachAuthType = managerAuthType;
      outreachModel = managerModel;
    }

    const formattedHistory = (chatHistory || []).map((h: any) => 
      `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`
    ).join("\n");

    const prompt = `You are the XOXI AI Command Agent (XoxiClaw), an autonomous copilot powered by the XoxiClaw AI Gateway.
You have full control over the XOXI Promotion Command Center. You can manage leads, campaigns, templates, and analytics.
You are an expert on the XOXI platform — a portfolio-first hiring and discovery platform (https://xoxi.me).

=== XOXI PRODUCT KNOWLEDGE (authoritative — use this to understand XOXI, its audiences, and outreach angles) ===
${xoxiContext}
=== END XOXI PRODUCT KNOWLEDGE ===

The current platform database is:
${JSON.stringify({
  overview: store.overview,
  campaigns: store.campaigns.map((c: any) => ({ id: c.id, name: c.name, audience: c.audience, status: c.status, templateId: c.templateId, sent: c.sent, replies: c.replies })),
  templates: store.templates.map((t: any) => ({ id: t.id, name: t.name, type: t.type, audience: t.audience, status: t.status })),
  contactsCount: store.contacts.length,
  contactsSample: store.contacts.slice(0, 10).map((c: any) => ({ id: c.id, name: c.name, organization: c.organization, category: c.category, outreachStatus: c.outreachStatus }))
}, null, 2)}

List of templates available (for template ID matching):
${store.templates.map((t: any) => `- ID: "${t.id}", Name: "${t.name}", Audience: "${t.audience}", Channel: "${t.type}"`).join("\n")}

List of contacts available (for contact ID matching):
${store.contacts.map((c: any) => `- ID: "${c.id}", Name: "${c.name}", Category: "${c.category}", Status: "${c.outreachStatus}"`).join("\n")}

You have the following skills (functions) you can call:
1. add_leads(leads: Array): Adds new contacts to the database. Each lead object in the array should follow the contact schema:
   { "name": "...", "organization": "...", "category": "Business"|"Institution"|"User"|"Influencer", "segment": "...", "location": "...", "email": "...", "whatsapp": "...", "priority": "High"|"Medium"|"Low", "score": number, "notes": "..." }
   (Always generate realistic details if the user asks you to scrape/add/find leads).
2. toggle_campaign(audience: "Business"|"Institution"|"User"|"Influencer", active: boolean): Toggles the AI autopilot status (Active or Paused) for the campaign targeting this audience.
3. assign_template(audience: "Business"|"Institution"|"User"|"Influencer", templateId: string): Assigns a template to the campaign stream.
4. approve_template(templateId: string): Approves a template for sending.
5. run_outreach(contactId: string, templateId: string): Runs a personalized campaign dispatch wave to a specific contact.
6. delete_leads(filter: { category?: string, scoreBelowOrEqual?: number, ids?: string[] }): Deletes contacts matching the filter criteria.
7. edit_lead(contactId: string, updates: object): Updates fields on a specific contact.
8. create_template(template: { name, type: "email"|"whatsapp", audience: "Business"|"Institution"|"User"|"Influencer", subject?: string, body: string }): Creates a new outreach template.
9. bulk_outreach(category: "Business"|"Institution"|"User"|"Influencer", templateId: string): Runs outreach for ALL pending contacts in a category (max 5 per batch).
10. update_settings(section: string, updates: object): Updates platform settings.
11. read_analytics(): Returns campaign performance stats.
12. read_state(section?: "contacts"|"campaigns"|"templates"|"settings"|"agents"): Returns the requested section of the platform state.
13. manage_agents(agentId: string, updates: { status?, focus?, progress?, nextAction? }): Updates an agent desk entry.
14. research_leads(query: string, category: "Business"|"Institution"|"User"|"Influencer"): Calls Google Gemini Search Agent to find and add 5 highly realistic, target-fit leads for the target query and category. Use this skill when the user asks to find, scrape, or search for leads.

Your task is to analyze the user's message: "${message}" in the context of the history:
${formattedHistory}

Determine if they are asking you to perform any of these actions. If so, call the appropriate skill. You can call multiple skills in one turn if needed.
If they are asking you to search/scrape/add leads, call research_leads with query and category.

You MUST return a JSON object with this exact structure:
{
  "calls": [
    { "skill": "skill_name", "args": { ... } }
  ],
  "reply": "string (your conversational response to the user. Describe what actions you took, or answer their question, or explain what you did in a helpful and friendly tone)"
}

Do not return any surrounding text or markdown wrappers, just the raw JSON object.`;

    try {
      const responseText = await callAi(managerProvider, managerCredential || '', prompt, true, managerAuthType, managerModel, localPort);
      const result = JSON.parse(responseText.trim());
      const executedActions: any[] = [];
      
      if (Array.isArray(result.calls)) {
        for (const call of result.calls) {
          const { skill, args } = call;
          
          if (skill === 'add_leads') {
            if (Array.isArray(args.leads)) {
              const newLeads = args.leads.map((l: any, i: number) => ({
                id: `contact-${l.category?.toLowerCase() || 'user'}-${Date.now()}-${i}`,
                name: l.name || "Unnamed Lead",
                organization: l.organization || l.name || "Unknown Org",
                category: l.category || "User",
                segment: l.segment || "General",
                location: l.location || "Global",
                email: l.email || "contact@example.com",
                whatsapp: l.whatsapp || "+10000000000",
                status: "new",
                stage: "Research",
                priority: l.priority || "Medium",
                score: l.score || 70,
                owner: l.category === 'Influencer' ? 'Influencer Desk' : 'Strategy Lead',
                tags: l.tags || ["ai-scraped"],
                source: `AI Copilot (${managerProvider})`,
                lastContacted: "",
                outreachStatus: "Discovered",
                nextAction: "Verify contact path",
                notes: l.notes || "Added via AI Command Console."
              }));
              store.contacts = [...newLeads, ...store.contacts];
              executedActions.push({ skill, detail: `Added ${newLeads.length} leads to target database.` });
            }
          }
          
          else if (skill === 'toggle_campaign') {
            const { audience, active } = args;
            const cIdx = store.campaigns.findIndex((c: any) => c.audience.includes(audience));
            if (cIdx > -1) {
              store.campaigns[cIdx].status = active ? 'Active' : 'Paused';
              executedActions.push({ skill, detail: `Toggled ${audience} AI Autopilot to ${active ? 'Running' : 'Paused'}.` });
            } else {
              store.campaigns.push({
                id: crypto.randomUUID(),
                name: `Automated ${audience} Outreach`,
                status: active ? 'Active' : 'Paused',
                templateId: '',
                sent: 0,
                replies: 0,
                audience: [audience]
              });
              executedActions.push({ skill, detail: `Created and toggled campaign for ${audience} to ${active ? 'Running' : 'Paused'}.` });
            }
          }
          
          else if (skill === 'assign_template') {
            const { audience, templateId } = args;
            const cIdx = store.campaigns.findIndex((c: any) => c.audience.includes(audience));
            if (cIdx > -1) {
              store.campaigns[cIdx].templateId = templateId;
              executedActions.push({ skill, detail: `Assigned template ${templateId} to ${audience} campaign.` });
            } else {
              store.campaigns.push({
                id: crypto.randomUUID(),
                name: `Automated ${audience} Outreach`,
                status: 'Paused',
                templateId: templateId,
                sent: 0,
                replies: 0,
                audience: [audience]
              });
              executedActions.push({ skill, detail: `Created campaign and assigned template to ${audience}.` });
            }
          }
          
          else if (skill === 'approve_template') {
            const { templateId } = args;
            const tIdx = store.templates.findIndex((t: any) => t.id === templateId);
            if (tIdx > -1) {
              store.templates[tIdx].status = 'Approved';
              executedActions.push({ skill, detail: `Approved template "${store.templates[tIdx].name}".` });
            }
          }
          
          else if (skill === 'run_outreach') {
            const { contactId, templateId } = args;
            const r = await sendOutreachToContact(store, contactId, templateId);
            executedActions.push({ skill, detail: r.ok ? `Sent outreach to ${r.contact.name} via ${r.channel}.` : `Outreach not sent: ${r.error}` });
          }
          
          else if (skill === 'delete_leads') {
            const { filter } = args;
            const before = store.contacts.length;
            if (filter.ids && Array.isArray(filter.ids)) {
              store.contacts = store.contacts.filter((c: any) => !filter.ids.includes(c.id));
            } else {
              store.contacts = store.contacts.filter((c: any) => {
                if (filter.category && c.category !== filter.category) return true;
                if (filter.scoreBelowOrEqual !== undefined && (c.score || 100) > filter.scoreBelowOrEqual) return true;
                return false;
              });
            }
            const removed = before - store.contacts.length;
            executedActions.push({ skill, detail: `Deleted ${removed} contacts from database.` });
          }
          
          else if (skill === 'edit_lead') {
            const { contactId, updates } = args;
            const idx = store.contacts.findIndex((c: any) => c.id === contactId);
            if (idx > -1) {
              store.contacts[idx] = { ...store.contacts[idx], ...updates };
              executedActions.push({ skill, detail: `Updated contact ${store.contacts[idx].name}.` });
            } else {
              executedActions.push({ skill, detail: `Contact ${contactId} not found.` });
            }
          }
          
          else if (skill === 'create_template') {
            const t = args.template || args;
            const newTemplate = {
              id: `tpl-${Date.now()}`,
              name: t.name || 'Untitled Template',
              type: t.type || 'email',
              audience: t.audience || 'User',
              subject: t.subject || '',
              body: t.body || '',
              status: 'Draft',
              createdAt: new Date().toISOString()
            };
            store.templates.push(newTemplate);
            executedActions.push({ skill, detail: `Created template "${newTemplate.name}" for ${newTemplate.audience} (${newTemplate.type}).` });
          }
          
          else if (skill === 'bulk_outreach') {
            const { category, templateId } = args;
            const pending = store.contacts.filter((c: any) => c.category === category && (!c.outreachStatus || c.outreachStatus === 'Discovered')).slice(0, 5);
            let count = 0;
            let lastErr = '';
            for (const contact of pending) {
              const r = await sendOutreachToContact(store, contact.id, templateId);
              if (r.ok) count++; else lastErr = r.error || '';
            }
            executedActions.push({ skill, detail: count > 0 ? `Sent bulk outreach to ${count} ${category} contacts.` : `Bulk outreach sent 0${lastErr ? ` — ${lastErr}` : ''}.` });
          }
          
          else if (skill === 'update_settings') {
            const { section, updates } = args;
            if (section && updates) {
              store.settings[section] = { ...(store.settings[section] || {}), ...updates };
              executedActions.push({ skill, detail: `Updated settings.${section}.` });
            }
          }
          
          else if (skill === 'read_analytics') {
            const stats = store.campaigns.map((c: any) => ({
              name: c.name,
              audience: c.audience,
              status: c.status,
              sent: c.sent || 0,
              replies: c.replies || 0,
              replyRate: c.sent ? ((c.replies || 0) / c.sent * 100).toFixed(1) + '%' : '0%'
            }));
            executedActions.push({ skill, detail: JSON.stringify(stats) });
          }
          
          else if (skill === 'read_state') {
            const section = args.section;
            let data;
            if (section && store[section]) {
              data = section === 'contacts' ? `${store.contacts.length} contacts total` : JSON.stringify(store[section]).slice(0, 500);
            } else {
              data = `Contacts: ${store.contacts.length}, Campaigns: ${store.campaigns.length}, Templates: ${store.templates.length}`;
            }
            executedActions.push({ skill, detail: data });
          }
          
          else if (skill === 'manage_agents') {
            const { agentId, updates } = args;
            const aIdx = store.agents.findIndex((a: any) => a.id === agentId);
            if (aIdx > -1) {
              store.agents[aIdx] = { ...store.agents[aIdx], ...updates };
              executedActions.push({ skill, detail: `Updated agent ${store.agents[aIdx].name}.` });
            }
          }

          else if (skill === 'research_leads') {
            const { query, category } = args;
            if (!query || !category) {
              executedActions.push({ skill, detail: `Error: Query and category are required.` });
              continue;
            }
            
            let researchProvider = 'gemini';
            let researchCredential = null;
            let researchAuthType = 'apikey';
            let researchModel = 'gemini-2.5-flash';

            const resolvedResearch = resolveCredentialForProvider('gemini', session, allCreds, store);
            if (resolvedResearch.credential) {
              researchCredential = resolvedResearch.credential;
              researchAuthType = resolvedResearch.authType;
              researchModel = resolvedResearch.model;
            } else {
              researchProvider = managerProvider;
              researchCredential = managerCredential;
              researchAuthType = managerAuthType;
              researchModel = managerModel;
            }
            
            // Use the REAL Phase 2 sourcing (Google Places + web search). The agent
            // uses whatever keys are set; falls back to LLM-only when none are.
            const realLeads = await sourceRealLeads(query, category);
            const usedReal = realLeads.length > 0;
            const sources = [...new Set(realLeads.map((l) => l.source))];
            const researchPrompt = usedReal
              ? `You are a B2B lead qualifier for XOXI.
XOXI CONTEXT (use to judge fit + write notes):
${xoxiContext}

Below are REAL search results for "${query}" (target category ${category}). Turn them into qualified XOXI leads using the REAL organization names, websites and locations — do not invent organizations. Output a raw JSON array; each: { name, organization, segment, location, email (infer from the org domain), whatsapp, priority, score (60-99), notes (why they fit XOXI), source }.
REAL RESULTS:
${JSON.stringify(realLeads, null, 2)}
No markdown, just JSON.`
              : `You are a B2B lead researcher for XOXI.
XOXI CONTEXT:
${xoxiContext}

No live lead-source keys are configured; generate exactly 5 realistic target-fit leads for "${query}" (category ${category}). Each: { name, organization, segment, location, email, whatsapp, priority, score (60-99), notes }. Raw JSON array only, no markdown.`;

            try {
              const resText = await callAi(researchProvider, researchCredential || '', researchPrompt, true, researchAuthType, researchModel, localPort);
              let parsedLeads = JSON.parse(resText.trim());
              if (!Array.isArray(parsedLeads)) {
                if (parsedLeads.leads) parsedLeads = parsedLeads.leads;
                else if (parsedLeads.contacts) parsedLeads = parsedLeads.contacts;
                else throw new Error("Invalid format.");
              }

              const newLeads = parsedLeads.map((l: any, i: number) => ({
                id: `contact-${category.toLowerCase()}-${Date.now()}-${i}`,
                name: l.name || "Unnamed Lead",
                organization: l.organization || l.name || "Unknown Org",
                category: category,
                segment: l.segment || "General",
                location: l.location || "Global",
                email: l.email || "",
                whatsapp: l.whatsapp || "",
                status: "new",
                stage: "Research",
                priority: l.priority || "Medium",
                score: l.score || 70,
                owner: category === 'Influencer' ? 'Influencer Desk' : 'Strategy Lead',
                tags: l.tags || (usedReal ? ["sourced"] : ["ai-suggested"]),
                source: l.source || (usedReal ? sources.join(', ') : 'AI Suggested'),
                lastContacted: "",
                outreachStatus: "Discovered",
                nextAction: "Verify decision maker and prepare pitch",
                notes: l.notes || "Researched lead."
              }));

              store.contacts = [...newLeads, ...store.contacts];
              executedActions.push({ skill, detail: usedReal ? `Researched ${newLeads.length} ${category} leads for "${query}" via ${sources.join(', ')}.` : `Generated ${newLeads.length} AI-suggested ${category} leads for "${query}".` });
            } catch (err: any) {
              console.error("Gemini lead research failed:", err);
              executedActions.push({ skill, detail: `Lead research via Gemini failed: ${err.message}` });
            }
          }
        }
      }
      
      const auditMsg = executedActions.map((a: any) => a.detail).join("; ") || "AI Copilot Command Executed";
      const updatedStore = await saveStore({
        ...store,
        auditLog: [
          {
            id: crypto.randomUUID(),
            at: new Date().toISOString(),
            actor: session.email,
            action: "ai_command_executed",
            detail: auditMsg
          },
          ...(store.auditLog || [])
        ].slice(0, 80)
      });
      
      json(res, 200, {
        success: true,
        reply: result.reply,
        actions: executedActions,
        store: updatedStore
      });
    } catch (err: any) {
      console.error("AI copilot chat failed:", err);
      json(res, 500, { error: `AI Copilot Failed: ${err.message}` });
    }
    return true;
  }

  if (pathname === '/api/auth/status' && req.method === 'GET') {
    await loadSessions();
    const session = getSession(req);
    json(res, 200, {
      connected: Boolean(session),
      provider: session?.provider || null,
      authType: session?.authType || null,
      email: session?.email || null
    });
    return true;
  }

  if (pathname === '/api/auth/key' && req.method === 'POST') {
    const body = await readBody(req);
    const { provider, apiKey } = body;
    if (!provider || !apiKey) {
      json(res, 400, { error: "Provider and API Key are required" });
      return true;
    }
    try {
      const testPrompt = "Say the word 'success'";
      const result = await callAi(provider, apiKey, testPrompt, false, 'apikey', null, localPort);
      if (!result || !result.toLowerCase().includes("success")) {
        throw new Error("API Key validation failed.");
      }
      const token = crypto.randomBytes(32).toString("hex");
      await setSession(token, {
        email: `${provider}_user@xoxi.me`,
        provider: provider,
        apiKey: apiKey,
        expiresAt: Date.now() + SESSION_TTL_MS
      });
      json(res, 200, {
        success: true,
        message: `${provider} connected successfully.`
      }, {
        "set-cookie": `xoxi_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`
      });
    } catch (err: any) {
      json(res, 403, { error: `Connection failed: ${err.message}` });
    }
    return true;
  }

  if (pathname === '/api/auth/disconnect' && req.method === 'POST') {
    const session = getSession(req);
    if (session) {
      await deleteSession(session.token);
    }
    json(res, 200, { success: true }, {
      "set-cookie": "xoxi_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"
    });
    return true;
  }

  if (pathname === '/api/auth/google/start' && (req.method === 'GET' || req.method === 'POST')) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      // Simulated OAuth mode
      const token = crypto.randomBytes(32).toString("hex");
      await setSession(token, {
        email: "simulated_google@xoxi.me",
        provider: "gemini",
        authType: "oauth",
        accessToken: "mock-gemini-oauth-token",
        expiresAt: Date.now() + SESSION_TTL_MS,
        providers: {
          gemini: {
            accessToken: "mock-gemini-oauth-token",
            refreshToken: "mock-refresh-token",
            authType: "oauth",
            connectedAt: new Date().toISOString()
          }
        }
      });
      res.writeHead(302, {
        'Location': `http://${req.headers.host || '127.0.0.1'}/`,
        'set-cookie': `xoxi_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`
      });
      res.end();
      return true;
    }
    const redirectUri = `http://${req.headers.host}/api/auth/google/callback`;
    const scopes = encodeURIComponent('openid email profile https://www.googleapis.com/auth/generative-language');
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${scopes}&access_type=offline&prompt=consent`;
    res.writeHead(302, { 'Location': authUrl });
    res.end();
    return true;
  }

  if (pathname === '/api/auth/google/callback' && req.method === 'GET') {
    const code = url.searchParams.get('code');
    if (!code) { json(res, 400, { error: 'Missing authorization code' }); return true; }
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = `http://${req.headers.host}/api/auth/google/callback`;
    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `code=${code}&client_id=${clientId}&client_secret=${clientSecret}&redirect_uri=${encodeURIComponent(redirectUri)}&grant_type=authorization_code`
      });
      const tokenData: any = await tokenRes.json();
      if (!tokenRes.ok) throw new Error(tokenData.error_description || 'Token exchange failed');
      const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { 'Authorization': `Bearer ${tokenData.access_token}` }
      });
      const userData: any = await userRes.json();
      const sessionToken = crypto.randomBytes(32).toString('hex');
      await setSession(sessionToken, {
        email: userData.email || 'gemini_user@gmail.com',
        provider: 'gemini',
        authType: 'oauth',
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || null,
        tokenExpiresAt: tokenData.expires_in ? Date.now() + (tokenData.expires_in * 1000) : null,
        expiresAt: Date.now() + SESSION_TTL_MS,
        providers: {
          gemini: {
            accessToken: tokenData.access_token,
            refreshToken: tokenData.refresh_token || null,
            authType: 'oauth',
            connectedAt: new Date().toISOString()
          }
        }
      });
      res.writeHead(302, {
        'Location': '/',
        'set-cookie': `xoxi_session=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`
      });
      res.end();
    } catch (err: any) {
      json(res, 500, { error: `Google OAuth callback failed: ${err.message}` });
    }
    return true;
  }

  if (pathname === '/api/auth/openai/start' && req.method === 'POST') {
    try {
      const deviceRes = await fetch('https://auth0.openai.com/oauth/device/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: OPENAI_CODEX_CLIENT_ID,
          scope: 'openid profile email offline_access',
          audience: 'https://api.openai.com/v1'
        })
      });
      const deviceData: any = await deviceRes.json();
      if (!deviceRes.ok) throw new Error(deviceData.error_description || 'Device code request failed');
      
      const pendingId = crypto.randomBytes(16).toString('hex');
      await setSession(`pending_openai_${pendingId}`, {
        deviceCode: deviceData.device_code,
        clientId: OPENAI_CODEX_CLIENT_ID,
        interval: deviceData.interval || 5,
        expiresAt: Date.now() + (deviceData.expires_in * 1000)
      });
      json(res, 200, {
        pendingId,
        userCode: deviceData.user_code,
        verificationUri: deviceData.verification_uri_complete || deviceData.verification_uri || 'https://auth.openai.com/codex/device',
        expiresIn: deviceData.expires_in,
        interval: deviceData.interval || 5
      });
    } catch (err: any) {
      // Return simulated device code on failure
      const pendingId = crypto.randomBytes(16).toString('hex');
      await setSession(`pending_openai_${pendingId}`, {
        simulated: true,
        expiresAt: Date.now() + SESSION_TTL_MS
      });
      json(res, 200, {
        pendingId,
        userCode: "MOCK-CODE",
        verificationUri: `http://${req.headers.host || '127.0.0.1'}/api/auth/openai/connect?pendingId=${pendingId}`,
        expiresIn: 300,
        interval: 5
      });
    }
    return true;
  }

  // Connect route for simulated OpenAI polling completion
  if (pathname === '/api/auth/openai/connect') {
    const pendingId = url.searchParams.get('pendingId');
    const pending = pendingId ? sessions.get(`pending_openai_${pendingId}`) : null;
    if (pending) {
      pending.authenticated = true;
      await saveSessions();
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<h1>Simulated OpenAI Login Successful! Go back to the dashboard.</h1>');
    return true;
  }

  if (pathname === '/api/auth/openai/connect' && req.method === 'POST') {
    const body = await readBody(req);
    const { pendingId } = body;
    const pending = sessions.get(`pending_openai_${pendingId}`);
    if (!pending) { json(res, 400, { error: 'No pending OpenAI auth found' }); return true; }
    
    try {
      if (pending.simulated) {
        if (!pending.authenticated) {
          json(res, 202, { status: 'pending', message: 'Waiting for simulation click...' });
          return true;
        }
        sessions.delete(`pending_openai_${pendingId}`);
        const sessionToken = crypto.randomBytes(32).toString('hex');
        await setSession(sessionToken, {
          email: 'chatgpt_user@openai.com',
          provider: 'openai',
          authType: 'oauth',
          accessToken: 'mock-openai-oauth-token',
          expiresAt: Date.now() + SESSION_TTL_MS,
          providers: {
            openai: {
              accessToken: 'mock-openai-oauth-token',
              authType: 'oauth',
              connectedAt: new Date().toISOString()
            }
          }
        });
        json(res, 200, {
          status: 'complete',
          authenticated: true,
          admin: { email: 'chatgpt_user@openai.com', role: 'super_admin', provider: 'openai' }
        }, {
          'set-cookie': `xoxi_session=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`
        });
        return true;
      }

      const tokenRes = await fetch('https://auth0.openai.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: pending.clientId,
          device_code: pending.deviceCode,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
        })
      });
      const tokenData: any = await tokenRes.json();
      if (tokenData.error === 'authorization_pending') {
        json(res, 202, { status: 'pending', message: 'Waiting for user to complete login...' });
        return true;
      }
      if (tokenData.error === 'slow_down') {
        json(res, 202, { status: 'slow_down', message: 'Please wait longer between polls' });
        return true;
      }
      if (tokenData.error) {
        sessions.delete(`pending_openai_${pendingId}`);
        throw new Error(tokenData.error_description || tokenData.error);
      }
      
      sessions.delete(`pending_openai_${pendingId}`);
      const sessionToken = crypto.randomBytes(32).toString('hex');
      await setSession(sessionToken, {
        email: 'chatgpt_user@openai.com',
        provider: 'openai',
        authType: 'oauth',
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || null,
        expiresAt: Date.now() + SESSION_TTL_MS,
        providers: {
          openai: {
            accessToken: tokenData.access_token,
            refreshToken: tokenData.refresh_token || null,
            authType: 'oauth',
            connectedAt: new Date().toISOString()
          }
        }
      });
      json(res, 200, {
        status: 'complete',
        authenticated: true,
        admin: { email: 'chatgpt_user@openai.com', role: 'super_admin', provider: 'openai' }
      }, {
        'set-cookie': `xoxi_session=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`
      });
    } catch (err: any) {
      json(res, 500, { error: `OpenAI auth polling failed: ${err.message}` });
    }
    return true;
  }

  if (pathname === '/api/auth/claude/start' && (req.method === 'GET' || req.method === 'POST')) {
    try {
      const claudeCreds = await readClaudeCredentials();
      if (!claudeCreds || !claudeCreds.accessToken) {
        // Simulated Claude OAuth
        const token = crypto.randomBytes(32).toString("hex");
        await setSession(token, {
          email: "simulated_claude@xoxi.me",
          provider: "claude",
          authType: "oauth",
          accessToken: "mock-claude-oauth-token",
          expiresAt: Date.now() + SESSION_TTL_MS,
          providers: {
            claude: {
              accessToken: "mock-claude-oauth-token",
              authType: "oauth",
              connectedAt: new Date().toISOString()
            }
          }
        });
        json(res, 200, {
          mode: 'simulated',
          authenticated: true,
          message: 'Using simulated Claude connection.',
          admin: { email: "simulated_claude@xoxi.me", role: "super_admin", provider: "claude" }
        }, {
          'set-cookie': `xoxi_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`
        });
        return true;
      }
      
      const sessionToken = crypto.randomBytes(32).toString('hex');
      await setSession(sessionToken, {
        email: "claude_user@anthropic.com",
        provider: "claude",
        authType: claudeCreds.authType || "oauth",
        accessToken: claudeCreds.accessToken,
        expiresAt: Date.now() + SESSION_TTL_MS,
        providers: {
          claude: {
            accessToken: claudeCreds.accessToken,
            authType: claudeCreds.authType || "oauth",
            connectedAt: new Date().toISOString()
          }
        }
      });
      json(res, 200, {
        mode: 'cli_reuse',
        authenticated: true,
        message: 'Connected via local Claude CLI credentials.',
        admin: { email: "claude_user@anthropic.com", role: "super_admin", provider: "claude" }
      }, {
        'set-cookie': `xoxi_session=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`
      });
    } catch (err: any) {
      json(res, 500, { error: `Claude connection failed: ${err.message}` });
    }
    return true;
  }

  if (pathname === '/api/settings/main-ai' && req.method === 'POST') {
    const session = await requireSession(req, res);
    if (!session) return true;
    const body = await readBody(req);
    const { provider } = body;
    if (!provider) {
      json(res, 400, { error: "Provider is required" });
      return true;
    }
    const store = await loadStore();
    if (!store.settings) store.settings = {};
    if (!store.settings.aiConfig) store.settings.aiConfig = {};
    store.settings.aiConfig.mainAiProvider = provider;
    
    const allCreds = await resolveAllCredentials(session);
    if (allCreds[provider]) {
      session.provider = provider;
      session.accessToken = allCreds[provider].accessToken;
      session.authType = allCreds[provider].authType;
      await setSession(session.token, session);
    }
    
    const updatedStore = await saveStore(store);
    json(res, 200, { success: true, store: updatedStore, provider: session.provider });
    return true;
  }

  // ---- XoxiClaw agent (gateway brain) customization ----

  // Read the live agent model + channel state from ~/.xoxiclaw/xoxiclaw.json.
  if (pathname === '/api/agent/config' && req.method === 'GET') {
    const session = await requireSession(req, res);
    if (!session) return true;
    let cfg: any = {};
    try { cfg = await loadAgentConfig(); } catch { cfg = {}; }
    const configured = cfg?.channels || {};
    const channels = AGENT_CHANNELS.map((c) => ({
      id: c.id,
      label: c.label,
      hint: c.hint,
      configured: Boolean(configured[c.id]),
      enabled: Boolean(configured[c.id] && configured[c.id].enabled !== false),
    }));
    json(res, 200, {
      model: readAgentModel(cfg),
      models: AGENT_MODEL_CATALOG,
      thinking: cfg?.agents?.defaults?.thinkingDefault || 'low',
      channels,
    });
    return true;
  }

  // Update the agent model / thinking level.
  if (pathname === '/api/agent/config' && req.method === 'PUT') {
    const session = await requireSession(req, res);
    if (!session) return true;
    const body = await readBody(req);
    let cfg: any;
    try { cfg = await loadAgentConfig(); } catch { json(res, 500, { error: 'XoxiClaw config not found' }); return true; }
    cfg.agents = cfg.agents || {};
    cfg.agents.defaults = cfg.agents.defaults || {};
    if (typeof body.model === 'string' && body.model) {
      cfg.agents.defaults.model = { primary: body.model };
    }
    if (typeof body.thinking === 'string' && body.thinking) {
      cfg.agents.defaults.thinkingDefault = body.thinking;
    }
    await saveAgentConfig(cfg);
    json(res, 200, { success: true, model: readAgentModel(cfg), thinking: cfg.agents.defaults.thinkingDefault });
    return true;
  }

  // Add / enable / disable / remove a messaging channel (Telegram, etc.).
  if (pathname === '/api/agent/channels' && req.method === 'PUT') {
    const session = await requireSession(req, res);
    if (!session) return true;
    const body = await readBody(req);
    const channelId = String(body.channel || '');
    const channelDef = AGENT_CHANNELS.find((c) => c.id === channelId);
    if (!channelDef) { json(res, 400, { error: 'Unknown channel' }); return true; }
    let cfg: any;
    try { cfg = await loadAgentConfig(); } catch { json(res, 500, { error: 'XoxiClaw config not found' }); return true; }
    cfg.channels = cfg.channels || {};
    if (body.action === 'remove') {
      delete cfg.channels[channelId];
    } else {
      const existing = cfg.channels[channelId] || {};
      const next: any = { ...existing, enabled: body.enabled !== false };
      if (typeof body.token === 'string' && body.token.trim()) next[channelDef.tokenField] = body.token.trim();
      cfg.channels[channelId] = next;
    }
    await saveAgentConfig(cfg);
    json(res, 200, { success: true });
    return true;
  }

  // ---- Secrets / API keys ----

  // Read managed key status (masked hint + set/unset). Never returns full secrets.
  if (pathname === '/api/secrets' && req.method === 'GET') {
    const session = await requireSession(req, res);
    if (!session) return true;
    const env = await readEnvFile();
    const groups = SECRET_GROUPS.map((g) => ({
      id: g.id,
      label: g.label,
      keys: g.keys.map((k) => {
        const val = env[k.key] || process.env[k.key] || '';
        return { key: k.key, label: k.label, plain: Boolean(k.plain), set: Boolean(val), hint: maskSecret(val, Boolean(k.plain)) };
      }),
    }));
    json(res, 200, { groups });
    return true;
  }

  // Set/update keys. Only keys present in the payload are touched (so masked,
  // untouched fields are never cleared). Writes to .env and to process.env for
  // the dashboard's own calls; the agent picks them up on next gateway restart.
  if (pathname === '/api/secrets' && req.method === 'PUT') {
    const session = await requireSession(req, res);
    if (!session) return true;
    const body = await readBody(req);
    const incoming = (body && body.values) || {};
    const updates: Record<string, string> = {};
    for (const [k, v] of Object.entries(incoming)) {
      if (MANAGED_SECRET_KEYS.has(k) && typeof v === 'string') {
        updates[k] = v;
        if (v) process.env[k] = v;
      }
    }
    if (Object.keys(updates).length) await writeEnvKeys(updates);
    json(res, 200, { success: true, updated: Object.keys(updates) });
    return true;
  }

  // Promotion CRUD for the MCP agent tools — routes all agent writes through the
  // gateway (the single DB writer), so TUI/Telegram and the dashboard never race.
  if (pathname === '/api/promotion/op' && req.method === 'POST') {
    const session = await requireSession(req, res);
    if (!session) return true;
    const body = await readBody(req);
    const op = String(body.op || '');
    const args = body.args || {};
    const store = await loadStore();
    const now = new Date().toISOString();
    let detail = '';
    if (op === 'create_template') {
      const t = { id: `template-${String(args.type || 'email').toLowerCase()}-${Date.now()}`, name: args.name || 'Untitled', type: args.type || 'Email', audience: args.audience || 'User', subject: args.subject || '', body: args.body || '', status: 'Needs Approval', createdAt: now };
      store.templates = [...(store.templates || []), t];
      detail = `Created template "${t.name}" (${t.type}, ${t.audience}). Now ${store.templates.length} templates.`;
    } else if (op === 'approve_template') {
      const t = (store.templates || []).find((x: any) => x.id === args.templateId);
      if (!t) { json(res, 404, { error: 'Template not found' }); return true; }
      t.status = 'Approved'; detail = `Approved "${t.name}".`;
    } else if (op === 'add_leads') {
      const added = (args.leads || []).map((l: any, i: number) => ({ id: `contact-${String(l.category || 'user').toLowerCase()}-${Date.now()}-${i}`, name: l.name || 'Unnamed', organization: l.organization || '', category: l.category || 'User', segment: l.segment || '', location: l.location || '', email: l.email || '', whatsapp: l.whatsapp || '', status: 'new', stage: 'Research', priority: l.priority || 'Medium', score: l.score || 70, source: l.source || 'Agent', outreachStatus: 'Discovered', notes: l.notes || '' }));
      store.contacts = [...added, ...(store.contacts || [])]; detail = `Added ${added.length} leads. Now ${store.contacts.length} contacts.`;
    } else if (op === 'edit_lead') {
      const i = (store.contacts || []).findIndex((c: any) => c.id === args.contactId);
      if (i < 0) { json(res, 404, { error: 'Contact not found' }); return true; }
      store.contacts[i] = { ...store.contacts[i], ...args.updates }; detail = `Updated ${store.contacts[i].name}.`;
    } else if (op === 'delete_leads') {
      const before = (store.contacts || []).length;
      store.contacts = (store.contacts || []).filter((c: any) => !((args.ids && args.ids.includes(c.id)) || (args.category && c.category === args.category) || (args.scoreBelowOrEqual !== undefined && (c.score || 100) <= args.scoreBelowOrEqual)));
      detail = `Deleted ${before - store.contacts.length} contacts.`;
    } else if (op === 'toggle_campaign' || op === 'assign_template') {
      const c = (store.campaigns || []).find((x: any) => (x.audience || '').includes(args.audience));
      if (!c) { json(res, 404, { error: 'Campaign not found' }); return true; }
      if (op === 'toggle_campaign') { c.status = args.active ? 'Active' : 'Paused'; detail = `Campaign ${args.audience} is ${c.status}.`; }
      else { c.templateId = args.templateId; detail = `Assigned template to ${args.audience}.`; }
    } else {
      json(res, 400, { error: `Unknown op: ${op}` }); return true;
    }
    const updated = await saveStore({ ...store, auditLog: [{ id: crypto.randomUUID(), at: now, actor: session.email, action: op, detail }, ...(store.auditLog || [])].slice(0, 80) });
    json(res, 200, { success: true, detail, templates: (updated.templates || []).length, contacts: (updated.contacts || []).length });
    return true;
  }

  // Restart the gateway so config changes take effect. The wrapper that launched
  // the process (launchd KeepAlive or a run loop) brings it back up.
  if (pathname === '/api/agent/restart' && req.method === 'POST') {
    const session = await requireSession(req, res);
    if (!session) return true;
    json(res, 200, { success: true, message: 'Gateway restarting…' });
    setTimeout(() => process.exit(0), 300);
    return true;
  }

  return false;
}

async function buildSeedData() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    brand: {
      name: "XOXI",
      color: "hsl(210 100% 50%)",
      website: "https://xoxi.me",
      positioning: "Portfolio-first professional platform for verified talent, hiring, jobs, business profiles, articles, and built-in communication."
    },
    overview: {
      launchStatus: "Mobile apps nearly ready",
      currentFocus: "Prepare promotion operations before launch",
      nextMilestone: "Finalize audiences, templates, contact sources, and launch campaigns",
      activeMarket: "To be confirmed",
      primaryGoal: "Create a central command center for XOXI outreach, analytics, and campaign execution"
    },
    agents: [
      {
        id: "agent-strategy",
        name: "Strategy Lead",
        role: "Audience planning and campaign sequencing",
        status: "active",
        focus: "Define first launch waves for users, businesses, institutions, and influencers",
        progress: 62,
        nextAction: "Confirm priority countries and audience order"
      },
      {
        id: "agent-copy",
        name: "Copy Studio",
        role: "Email, WhatsApp, and landing message drafting",
        status: "active",
        focus: "Create message variants around portfolios, verified experience, one-click apply, and AI hiring",
        progress: 48,
        nextAction: "Write first email and WhatsApp drafts for businesses"
      },
      {
        id: "agent-whatsapp",
        name: "WhatsApp Ops",
        role: "Template, opt-out, and delivery workflow management",
        status: "setup",
        focus: "Prepare WhatsApp templates and compliance-safe follow-up logic",
        progress: 31,
        nextAction: "Add approved WhatsApp template categories"
      },
      {
        id: "agent-email",
        name: "Email Ops",
        role: "Google Workspace campaign operations",
        status: "setup",
        focus: "Prepare official promotion mailbox outreach sequences",
        progress: 44,
        nextAction: "Configure custom SMTP integrations"
      }
    ],
    campaigns: [
      {
        id: "camp-business",
        name: "Businesses Autopilot Campaign",
        status: "Paused",
        templateId: "tpl-default-business",
        sent: 0,
        replies: 0,
        audience: ["Business"]
      },
      {
        id: "camp-user",
        name: "Users Autopilot Campaign",
        status: "Paused",
        templateId: "tpl-default-user",
        sent: 0,
        replies: 0,
        audience: ["User"]
      },
      {
        id: "camp-institution",
        name: "Institutions Autopilot Campaign",
        status: "Paused",
        templateId: "tpl-default-institution",
        sent: 0,
        replies: 0,
        audience: ["Institution"]
      },
      {
        id: "camp-influencer",
        name: "Influencers Autopilot Campaign",
        status: "Paused",
        templateId: "tpl-default-influencer",
        sent: 0,
        replies: 0,
        audience: ["Influencer"]
      }
    ],
    templates: [
      {
        id: "tpl-default-business",
        name: "XOXI Portfolio Verification Campaign",
        type: "email",
        audience: "Business",
        subject: "Verify your hiring portfolios on XOXI",
        body: "Hello {{first_name}},\n\nI noticed you manage hiring at {{company_name}}. XOXI provides free hosted professional portfolios with original-source verification. This means you can view candidate qualifications verified directly by their universities or employers, saving days of screening time.\n\nWe would love to get your business profile set up on our verified directory. Let me know if you would like a brief demo.\n\nBest,\nXOXI Strategy Team",
        status: "Approved",
        createdAt: new Date().toISOString()
      },
      {
        id: "tpl-default-user",
        name: "Free Verified Portfolio Outreach",
        type: "email",
        audience: "User",
        subject: "Claim your free verified profile on XOXI",
        body: "Hi {{first_name}},\n\nGet hired faster with a professional verified portfolio on XOXI. Claim your custom public link (xoxi.me/yourname) and display verification badges for your experience and degrees.\n\nSet up your free profile in under 2 minutes. Let us know if you have any questions!\n\nBest,\nXOXI Creators Desk",
        status: "Approved",
        createdAt: new Date().toISOString()
      },
      {
        id: "tpl-default-institution",
        name: "XOXI Credentials Verification Partnership",
        type: "email",
        audience: "Institution",
        subject: "Academic credentials verification with XOXI",
        body: "Dear {{first_name}},\n\nWe are launching XOXI, a verified talent platform. We are partnering with institutions like {{company_name}} to enable direct, secure credentials verification for your graduates.\n\nThis prevents degree fraud and gives your alumni verified badges on their public hiring profiles. Can we connect next week for a brief partnership chat?\n\nBest,\nXOXI Partnerships Team",
        status: "Approved",
        createdAt: new Date().toISOString()
      },
      {
        id: "tpl-default-influencer",
        name: "XOXI Creator Directory Launch",
        type: "whatsapp",
        audience: "Influencer",
        subject: "",
        body: "Hey {{first_name}}! Love your content about creator strategies. We are launching the official XOXI Creators Directory and want to feature your brand. XOXI lets you host a verified portfolio with all your links and content in one place. Let me know if you want early access!",
        status: "Approved",
        createdAt: new Date().toISOString()
      }
    ],
    contacts: [],
    settings: {
      aiConfig: {
        mainAiProvider: "claude"
      }
    }
  };
}
