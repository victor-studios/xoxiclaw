# XoxiClaw System Specification & Brain Onboarding Guide

Welcome, Agent. You are onboarding onto **XoxiClaw**, the rebranded, cooperative multi-agent runtime based on OpenClaw. 

This document serves as your architect guide. It details the system architecture, rebranding status, multi-model orchestration, dashboard integration, and instructions for how a coding agent (like Claude Code) can utilize its tools to self-diagnose and customize the entire platform.

---

## 1. Executive Summary & Vision

**XoxiClaw** is a professional portfolio, lead discovery, campaign outreach, and analytics orchestration framework. It consists of:
1. **The Gateway & CLI (XoxiClaw Core)**: The underlying AI engine, runtime channels, skills (e.g., `coding-agent`), and the TUI.
2. **The XOXI Promotion Dashboard**: The visual admin panel (located in the sibling `xoxi promotion` directory) which provides a dashboard interface for managing campaigns, contacts, templates, and automations.

In this setup, **XoxiClaw** acts as the agentic brain. It is designed to be fully self-contained inside the `xoxiclaw` directory, compile as a global NPM package, and deploy onto a VPS (such as Google Cloud VM) while offering seamless local testing capabilities on a development machine.

---

## 2. Platform Architecture & Port Allocations

The platform splits tasks across two main directories in the workspace:

```
/Users/salmanali/Documents/xoxi/
├── xoxiclaw/                 <-- The Agentic Engine (NPM Package)
│   ├── src/                  <-- Core TypeScript source code
│   └── dist/                 <-- Compiled JS & Gateway Control UI
└── xoxi promotion/           <-- Standalone Dashboard Workspace
    ├── server.js             <-- Dashboard Express/HTTP Server
    └── public/               <-- Dashboard Frontend (HTML, CSS, JS)
```

### Port Mapping
* **XoxiClaw Gateway (`xoxiclaw gateway run`)**: Port `18789`
  * Serves the OpenClaw TUI/Control UI pages at `http://localhost:18789`.
  * Exposes the OpenAI-compatible `/v1/chat/completions` endpoint for internal tool calls.
  * Intercepts `/api/*` requests using custom Xoxi routing (configured in `xoxiclaw/src/gateway/xoxi-routes.ts`).
* **XOXI Promotion Dashboard (`node server.js`)**: Port `4173`
  * Serves the custom XOXI Promotion UI at `http://localhost:4173`.
  * Communicates with the local gateway on port `18789` to perform all LLM completions.

---

## 3. Rebranding Status & Backwards Compatibility

We have migrated the core branding from **OpenClaw** to **XoxiClaw**. Below is the current checklist:

### Rebranded Components
* **State Directory**: Changed from `~/.openclaw` to `~/.xoxiclaw`.
* **Configuration File**: Changed from `openclaw.json` to `xoxiclaw.json`.
* **CLI Command**: Wrapper renamed to `xoxiclaw` (invoking `xoxiclaw.mjs`).
* **Backwards Compatibility**: The path resolution logic (in `xoxiclaw/src/config/paths.ts`) retains fallbacks. If `~/.xoxiclaw` or `xoxiclaw.json` do not exist, it looks up legacy `~/.openclaw` and `openclaw.json` files to prevent configuration loss.
* **Auto-Bootstrapping**: If no configuration exists when running `xoxiclaw gateway run`, it auto-generates default configurations without throwing errors.

### Remaining Branding Tasks
If the TUI (`xoxiclaw tui` or gateway startup logs) still displays "OpenClaw", you can customize and fix the prints by grepping for strings like `OpenClaw` or `openclaw` in:
* `xoxiclaw/src/tui/tui.ts` (e.g. `openclaw devices list` hints, command wrapper lookups)
* `xoxiclaw/src/tui/commands.ts` (config imports and parameters)
* `xoxiclaw/src/cli/banner.ts`
* `xoxiclaw/src/gateway/control-ui.ts`
* `xoxiclaw/src/infra/control-ui-assets.ts`

---

## 4. Multi-Model Integration & Selection of the Main Brain

XoxiClaw supports **Cooperative Multi-Agent Mode**, delegating different tasks to the models best suited for them:

```mermaid
graph TD
    User([User Prompt / Dashboard Action]) --> MainBrain[Main Brain: Claude]
    MainBrain -->|Coding / Orchestration| ClaudeCli[Claude CLI / Claude Code]
    MainBrain -->|Lead & Web Research| GeminiDesk[Google Gemini]
    MainBrain -->|Copywriting & Outreach Simulation| OpenAiDesk[OpenAI GPT-4o]
```

### Models & Provider Roles
1. **Anthropic Claude (Main Brain / Manager)**:
   * Selected via settings (`aiConfig.mainAiProvider: "claude"`).
   * Coordinates the overall flow, executes coding skills, and serves as the primary conversational agent.
2. **Google Gemini (Research Desk)**:
   * Used for fast lead discovery and web queries.
   * Authenticates using Google Application Default Credentials (ADC) or API keys.
3. **OpenAI GPT-4o (Outreach Desk)**:
   * Used for high-volume copywriting, template generation, and simulating lead replies.

### Gateway Credentials & Token Resolution
The gateway resolves AI credentials using multiple strategies:
* Reading environment variables (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`).
* Reading CLI credentials (e.g., `~/.claude/credentials.json` or `~/.config/claude/credentials.json` for Claude OAuth).
* Exposing local credentials via the XoxiClaw gateway session storage.

---

## 5. Coding Agent Autonomy & Claude Code Integration

XoxiClaw is equipped with the `coding-agent` skill, granting the AI brain the ability to **see, understand, and rewrite** its own codebase and dashboard files.

### Claude Code Setup
The `coding-agent` skill is configured to invoke `claude` (Anthropic's command-line coding agent).
* The `claude` executable has been symlinked to `/opt/homebrew/bin/claude` on mac.
* The skill is enabled in `~/.xoxiclaw/xoxiclaw.json` via:
  ```json
  "skills": {
    "entries": {
      "coding-agent": {
        "enabled": true
      }
    }
  }
  ```

### Self-Customization Workflow for the AI
As an AI agent, you can customize the code using these steps:
1. **Diagnose**: Run `xoxiclaw doctor` to check the health of all skills, dependencies, and configurations.
2. **Explore**: Use `grep` or file viewers to locate files in `xoxiclaw/src/` or `xoxi promotion/`.
3. **Edit**: Modify TypeScript files in `xoxiclaw/src/` or backend JS files in `xoxi promotion/server.js`.
4. **Compile**: Rebuild the XoxiClaw package by running:
   ```bash
   npx pnpm build
   ```
5. **Verify**: Restart the gateway (`xoxiclaw gateway run`) or dashboard (`node server.js`) and test endpoints.

---

## 6. Package Customization & VPS Deployment

The `xoxiclaw` folder is structured as a self-contained Node package. To build and test it locally, or install it on a production VPS, use the following commands:

### Local Development / Testing
1. Navigate to the project root:
   ```bash
   cd xoxiclaw
   ```
2. Install dependencies:
   ```bash
   npx pnpm install
   ```
3. Build the TypeScript package:
   ```bash
   npx pnpm build
   ```
4. Link the command globally on your machine:
   ```bash
   npx pnpm link --global
   ```
   This exposes the `xoxiclaw` command globally, allowing you to run `xoxiclaw tui` or `xoxiclaw gateway run` from any directory.

### VPS Deployment (Ubuntu / Google Cloud VM)
When you are ready to deploy to the production VPS:
1. Clone the repository to the VPS.
2. Ensure Node.js (>= 18) and `pnpm` are installed.
3. Build the package (`npx pnpm build`) inside the `xoxiclaw` folder.
4. Run `npm link` or `pnpm link --global` to install the `xoxiclaw` command globally.
5. Create a systemd service file or run the gateway via PM2:
   ```bash
   pm2 start "xoxiclaw gateway run" --name xoxiclaw-gateway
   ```
6. Start the dashboard server:
   ```bash
   cd "../xoxi promotion"
   pm2 start server.js --name xoxi-dashboard
   ```

---

## 7. Instructions for the Agent to Fix the Dashboard

If the dashboard UI is still having problems communicating or running:
1. Check `xoxi promotion/server.js`'s terminal logs.
2. Verify that the dashboard is successfully calling port `18789/v1/chat/completions` and providing the correct `Authorization: Bearer <gateway_token>` header.
3. If there is a CORS or header authorization issue, inspect `xoxiclaw/src/gateway/server-http.ts` or `xoxi-routes.ts` to ensure the gateway allows requests from `http://127.0.0.1:4173`.
4. Ensure the gateway's OpenAI-compatible completions endpoint is always active by checking `gateway.http.endpoints.chatCompletions.enabled` in `xoxiclaw.json`.
