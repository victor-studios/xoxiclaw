// Proper SQLite backend for the XOXI promotion data (replaces the data/store.json
// text file). Uses node:sqlite (Node 22 built-in, the same driver OpenClaw uses
// for its own state) — transactional, no torn writes. The gateway is the single
// writer; the MCP agent tools route through the gateway, so there are no
// cross-process write races.
import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";

// Per-record tables let us update one contact/template/campaign atomically.
const LIST_KINDS = ["contacts", "templates", "campaigns", "content", "automations", "tasks"] as const;
// Whole-object sections (rarely mutated) stored as single JSON blobs.
const SINGLETONS = ["brand", "overview", "settings", "agents", "channels", "researchQueues"] as const;

let db: DatabaseSync | null = null;

function ensureSchema(d: DatabaseSync): void {
  d.exec("PRAGMA journal_mode = WAL");
  d.exec("PRAGMA busy_timeout = 5000");
  d.exec(`CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL, id TEXT NOT NULL, ord INTEGER, data TEXT NOT NULL, PRIMARY KEY (kind, id));`);
  d.exec(`CREATE TABLE IF NOT EXISTS singletons (key TEXT PRIMARY KEY, data TEXT NOT NULL);`);
  d.exec(`CREATE TABLE IF NOT EXISTS audit (seq INTEGER PRIMARY KEY AUTOINCREMENT, entry TEXT NOT NULL);`);
}

/** Open the DB and, on first run, import the legacy data/store.json (or a seed). */
export function initPromotionDb(dbPath: string, seed: () => any, legacyJsonPath?: string): void {
  if (db) return;
  db = new DatabaseSync(dbPath);
  ensureSchema(db);
  const count = (db.prepare("SELECT COUNT(*) AS n FROM records").get() as any).n
    + (db.prepare("SELECT COUNT(*) AS n FROM singletons").get() as any).n;
  if (count === 0) {
    let initial: any;
    if (legacyJsonPath && existsSync(legacyJsonPath)) {
      try { initial = JSON.parse(readFileSync(legacyJsonPath, "utf8")); } catch { initial = seed(); }
    } else {
      initial = seed();
    }
    writeAll(initial);
  }
}

function writeAll(store: any): void {
  const d = db!;
  d.exec("BEGIN");
  try {
    for (const kind of LIST_KINDS) {
      const items: any[] = Array.isArray(store[kind]) ? store[kind] : [];
      const keep = new Set(items.map((x) => x?.id).filter(Boolean));
      for (const row of d.prepare("SELECT id FROM records WHERE kind = ?").all(kind) as any[]) {
        if (!keep.has(row.id)) d.prepare("DELETE FROM records WHERE kind = ? AND id = ?").run(kind, row.id);
      }
      const up = d.prepare("INSERT INTO records(kind,id,ord,data) VALUES(?,?,?,?) ON CONFLICT(kind,id) DO UPDATE SET ord=excluded.ord, data=excluded.data");
      items.forEach((it, i) => { if (it?.id) up.run(kind, it.id, i, JSON.stringify(it)); });
    }
    for (const key of SINGLETONS) {
      if (store[key] !== undefined) {
        d.prepare("INSERT INTO singletons(key,data) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data").run(key, JSON.stringify(store[key]));
      }
    }
    d.prepare("DELETE FROM audit").run();
    const ins = d.prepare("INSERT INTO audit(entry) VALUES(?)");
    // Store oldest-first so the newest-first read below stays correct.
    for (const a of (store.auditLog || []).slice(0, 80).reverse()) ins.run(JSON.stringify(a));
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

/** Reconstruct the full store object the dashboard/API expect. */
export function loadStoreDb(): any {
  const d = db!;
  const store: any = { version: 1, updatedAt: new Date().toISOString() };
  for (const key of SINGLETONS) {
    const row = d.prepare("SELECT data FROM singletons WHERE key = ?").get(key) as any;
    if (row) store[key] = JSON.parse(row.data);
  }
  for (const kind of LIST_KINDS) {
    const rows = d.prepare("SELECT data FROM records WHERE kind = ? ORDER BY ord, rowid").all(kind) as any[];
    store[kind] = rows.map((r) => JSON.parse(r.data));
  }
  const audit = d.prepare("SELECT entry FROM audit ORDER BY seq DESC LIMIT 80").all() as any[];
  store.auditLog = audit.map((r) => JSON.parse(r.entry));
  return store;
}

/** Persist the full store in one transaction (atomic; handles deletions). */
export function saveStoreDb(store: any): any {
  store.updatedAt = new Date().toISOString();
  writeAll(store);
  return store;
}
