#!/usr/bin/env node
// XOXI Promotion MCP server — the ONE bridge between the XoxiClaw brain (TUI,
// Telegram, any channel) and the promotion data. It is a THIN CLIENT: every tool
// routes through the gateway's HTTP API, so the gateway stays the single writer
// to the SQLite backend (data/promotion.sqlite) and there are no write races.
// stdout is MCP protocol only; logging goes to stderr.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const GATEWAY = `http://127.0.0.1:${process.env.OPENCLAW_GATEWAY_PORT || process.env.XOXICLAW_GATEWAY_PORT || 18789}`;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@xoxi.me";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "xoxi-admin-2026";
const log = (...a) => console.error("[xoxi-mcp]", ...a);

let _cookie = null;
async function login() {
  if (_cookie) return;
  const r = await fetch(`${GATEWAY}/api/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }) });
  _cookie = (r.headers.get("set-cookie") || "").split(";")[0] || null;
}
async function api(method, pathname, body) {
  await login();
  const r = await fetch(`${GATEWAY}${pathname}`, { method, headers: { "Content-Type": "application/json", ...(_cookie ? { Cookie: _cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${r.status}: ${text.slice(0, 200)}`);
  try { return JSON.parse(text); } catch { return { raw: text }; }
}
const ok = (text) => ({ content: [{ type: "text", text }] });
const op = (name, args) => api("POST", "/api/promotion/op", { op: name, args });

const TOOLS = [
  { name: "read_state", description: "Read the live XOXI promotion data (leads, templates, campaigns, analytics). Use first to see current data.",
    inputSchema: { type: "object", properties: { section: { type: "string", enum: ["all", "contacts", "templates", "campaigns", "analytics"] } } },
    run: async (a) => {
      const resp = await api("GET", "/api/state");
      const s = resp.data || resp;
      const analytics = { leads: (s.contacts || []).length, sent: (s.contacts || []).filter((c) => ["Sent", "Delivered", "Replied", "Handled"].includes(c.outreachStatus)).length, replies: (s.contacts || []).filter((c) => c.outreachStatus === "Replied").length, templatesPending: (s.templates || []).filter((t) => t.status !== "Approved").length };
      const sec = a.section || "all";
      if (sec === "analytics") return ok(JSON.stringify(analytics, null, 2));
      if (sec === "templates") return ok(JSON.stringify((s.templates || []).map((t) => ({ id: t.id, name: t.name, type: t.type, status: t.status })), null, 2));
      if (sec === "contacts") return ok(JSON.stringify((s.contacts || []).map((c) => ({ id: c.id, name: c.name, category: c.category, outreachStatus: c.outreachStatus })), null, 2));
      if (sec === "campaigns") return ok(JSON.stringify((s.campaigns || []).map((c) => ({ id: c.id, audience: c.audience, status: c.status, templateId: c.templateId })), null, 2));
      return ok(JSON.stringify({ analytics, templates: (s.templates || []).map((t) => ({ id: t.id, name: t.name, status: t.status })) }, null, 2));
    } },
  { name: "create_template", description: "Create an outreach template (Email/WhatsApp). Appears in the dashboard immediately.",
    inputSchema: { type: "object", required: ["name", "body"], properties: { name: { type: "string" }, type: { type: "string", enum: ["Email", "WhatsApp", "Social DM"] }, audience: { type: "string", enum: ["Business", "Institution", "User", "Influencer"] }, subject: { type: "string" }, body: { type: "string" } } },
    run: async (a) => ok((await op("create_template", a)).detail) },
  { name: "approve_template", description: "Approve a template so it can be sent.",
    inputSchema: { type: "object", required: ["templateId"], properties: { templateId: { type: "string" } } },
    run: async (a) => ok((await op("approve_template", a)).detail) },
  { name: "add_leads", description: "Add one or more leads/contacts to the pipeline.",
    inputSchema: { type: "object", required: ["leads"], properties: { leads: { type: "array", items: { type: "object" } } } },
    run: async (a) => ok((await op("add_leads", a)).detail) },
  { name: "edit_lead", description: "Update fields on a contact.",
    inputSchema: { type: "object", required: ["contactId", "updates"], properties: { contactId: { type: "string" }, updates: { type: "object" } } },
    run: async (a) => ok((await op("edit_lead", a)).detail) },
  { name: "delete_leads", description: "Delete contacts by ids, category, or score threshold.",
    inputSchema: { type: "object", properties: { ids: { type: "array", items: { type: "string" } }, category: { type: "string" }, scoreBelowOrEqual: { type: "number" } } },
    run: async (a) => ok((await op("delete_leads", a)).detail) },
  { name: "toggle_campaign", description: "Activate or pause a campaign for an audience.",
    inputSchema: { type: "object", required: ["audience", "active"], properties: { audience: { type: "string" }, active: { type: "boolean" } } },
    run: async (a) => ok((await op("toggle_campaign", a)).detail) },
  { name: "research_leads", description: "Research REAL leads for a query + category (uses configured lead-source keys). Adds them to the pipeline.",
    inputSchema: { type: "object", required: ["query", "category"], properties: { query: { type: "string" }, category: { type: "string", enum: ["Business", "Institution", "User", "Influencer"] } } },
    run: async (a) => { const r = await api("POST", "/api/ai/research", { query: a.query, category: a.category }); return ok(`Research complete for "${a.query}" (${a.category}); leads added to the shared pipeline. ${r.message || ""}`); } },
  { name: "run_outreach", description: "Send REAL outreach to a contact with an APPROVED template (email or WhatsApp per the template channel).",
    inputSchema: { type: "object", required: ["contactId", "templateId"], properties: { contactId: { type: "string" }, templateId: { type: "string" } } },
    run: async (a) => { const r = await api("POST", "/api/outreach/send", { contactId: a.contactId, templateId: a.templateId }); return ok(`Outreach sent via ${r.channel}.`); } },
];

const server = new Server({ name: "xoxi-promotion", version: "1.0.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) }));
server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const tool = TOOLS.find((t) => t.name === req.params.name);
  if (!tool) return { content: [{ type: "text", text: `Unknown tool ${req.params.name}` }], isError: true };
  try { return await tool.run(req.params.arguments || {}); }
  catch (e) { log("tool error", tool.name, e.message); return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true }; }
});

await server.connect(new StdioServerTransport());
log(`ready — gateway=${GATEWAY} (single writer; SQLite backend)`);
