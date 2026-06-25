const app = document.getElementById('app');

let state = {
  authenticated: false,
  data: null,
  session: null,
  currentView: 'overview',
  chatMessages: [],
  searchQuery: '',
  contactFilter: 'All'
};

const API = {
  async get(path) {
    const res = await fetch(path);
    return res.json();
  },
  async post(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return res.json();
  }
};

function showToast(message) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2600);
}

const icons = {
  dashboard: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`,
  copilot: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>`,
  leads: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  campaigns: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  templates: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
  integrations: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  analytics: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
};

function icon(name) {
  return `<span class="icon">${icons[name] || ''}</span>`;
}

function render() {
  if (!state.authenticated) {
    renderLogin();
    return;
  }

  app.innerHTML = `
    <div class="app-shell">
      ${renderSidebar()}
      <div class="main">
        ${renderTopbar()}
        <div class="content" id="content-area">
          ${renderCurrentView()}
        </div>
      </div>
    </div>
  `;

  attachListeners();
}

function renderSidebar() {
  const nav = [
    { id: 'overview', label: 'Overview', icon: 'dashboard' },
    { id: 'copilot', label: 'AI Copilot', icon: 'copilot' },
    { id: 'leads', label: 'Leads & Contacts', icon: 'leads' },
    { id: 'campaigns', label: 'Campaigns', icon: 'campaigns' },
    { id: 'templates', label: 'Templates', icon: 'templates' },
    { id: 'integrations', label: 'Integrations', icon: 'integrations' },
    { id: 'analytics', label: 'Analytics', icon: 'analytics' },
  ];

  return `
    <div class="sidebar">
      <div class="brand">
        <div class="brand-logo">XC</div>
        <div>
          <div class="brand-name">XoxiClaw</div>
          <div style="font-size:10px; color:#666;">Promotion Command</div>
        </div>
      </div>
      <div class="nav">
        ${nav.map(item => `
          <div class="nav-item ${state.currentView === item.id ? 'active' : ''}" data-view="${item.id}">
            ${icon(item.icon)} <span>${item.label}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderTopbar() {
  return `
    <div class="topbar">
      <div class="topbar-title">${getViewTitle()}</div>
      <div class="topbar-right">
        <div class="status-pill">
          <span class="status-dot"></span>
          <span>Grok (xAI) • Connected</span>
        </div>
        <button class="btn" data-action="refresh">Refresh</button>
        <button class="btn" data-action="logout">Logout</button>
      </div>
    </div>
  `;
}

function getViewTitle() {
  const map = { overview: 'Command Center', copilot: 'AI Copilot', leads: 'Leads & Contacts', campaigns: 'Campaigns', templates: 'Templates', integrations: 'Integrations', analytics: 'Analytics' };
  return map[state.currentView] || 'XoxiClaw';
}

function renderCurrentView() {
  if (state.currentView === 'overview') return renderOverview();
  if (state.currentView === 'copilot') return renderCopilot();
  if (state.currentView === 'leads') return renderLeads();
  if (state.currentView === 'campaigns') return renderCampaigns();
  if (state.currentView === 'templates') return renderTemplates();
  if (state.currentView === 'integrations') return renderIntegrations();
  return renderOverview();
}

function renderOverview() {
  const totalLeads = state.data?.contacts?.length || 0;
  return `
    <div class="grid grid-4">
      <div class="stat-card"><div class="stat-value">${totalLeads}</div><div class="stat-label">Leads</div></div>
      <div class="stat-card"><div class="stat-value">3</div><div class="stat-label">Active Campaigns</div></div>
      <div class="stat-card"><div class="stat-value">47</div><div class="stat-label">Sent Today</div></div>
      <div class="stat-card"><div class="stat-value">9</div><div class="stat-label">Replies</div></div>
    </div>

    <div style="margin-top:24px;" class="card">
      <div class="card-title">Quick Actions</div>
      <div style="display:flex; gap:10px; margin-top:12px;">
        <button class="btn btn-primary" data-action="research">Research Leads with AI</button>
        <button class="btn" data-view="copilot">Open Copilot</button>
      </div>
    </div>
  `;
}

function renderCopilot() {
  let messagesHtml = state.chatMessages.length === 0 
    ? `<div style="color:#666;">Ask me to research leads, run campaigns, approve templates, etc.</div>`
    : state.chatMessages.map(m => `<div class="message ${m.role}">${m.content}</div>`).join('');

  return `
    <div class="card" style="max-width:800px; margin:0 auto; height:620px; display:flex; flex-direction:column; padding:0;">
      <div style="padding:16px 20px; border-bottom:1px solid var(--border); font-weight:600;">AI Copilot (Grok)</div>
      
      <div id="chat-messages" style="flex:1; overflow:auto; padding:20px; background:#111; display:flex; flex-direction:column; gap:14px;">
        ${messagesHtml}
      </div>

      <form id="chat-form" style="padding:16px; border-top:1px solid var(--border); display:flex; gap:8px;">
        <input id="chat-input" class="input" placeholder="Tell me what to do (e.g. Research businesses in Karachi)" style="flex:1;">
        <button type="submit" class="btn btn-primary">Send</button>
      </form>
    </div>
  `;
}

function renderLeads() {
  const contacts = state.data?.contacts || [];
  return `
    <div class="section-header"><div class="section-title">Leads</div></div>
    <div class="table-container">
      <table>
        <thead><tr><th>Name</th><th>Category</th><th>Status</th></tr></thead>
        <tbody>
          ${contacts.slice(0,10).map(c => `<tr><td>${c.name}</td><td>${c.category}</td><td>${c.outreachStatus || 'Discovered'}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderCampaigns() { return `<div class="card">Campaigns section (to be expanded)</div>`; }
function renderTemplates() { return `<div class="card">Templates section (to be expanded)</div>`; }

function renderIntegrations() {
  return `
    <div class="card">
      <div class="card-title">Integrations</div>
      <p>Telegram, WhatsApp, Email, Gateway status will be here.</p>
      <button class="btn" data-action="connect-telegram">Connect Telegram</button>
    </div>
  `;
}

function attachListeners() {
  document.querySelectorAll('[data-view]').forEach(el => {
    el.onclick = () => { state.currentView = el.dataset.view; render(); };
  });
  document.querySelectorAll('[data-action]').forEach(el => {
    el.onclick = handleAction;
  });

  const form = document.getElementById('chat-form');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const input = document.getElementById('chat-input');
      const text = input.value.trim();
      if (!text) return;

      state.chatMessages.push({ role: 'user', content: text });
      input.value = '';
      render();

      try {
        const res = await API.post('/api/ai/chat', { message: text });
        console.log('Chat API raw response:', res); // for debugging

        let reply = res.reply || res.response || "The AI processed your request but didn't return text.";

        if (res.actions && res.actions.length > 0) {
          reply += `<br><small>Actions: ${res.actions.map(a => a.detail).join(', ')}</small>`;
        }

        state.chatMessages.push({ role: 'assistant', content: reply });
        if (res.store) state.data = res.store;

      } catch (err) {
        state.chatMessages.push({ role: 'assistant', content: 'Error talking to the backend: ' + err.message });
      }
      render();
    };
  }
}

async function handleAction(e) {
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'refresh') {
    await loadData();
    render();
    showToast('Refreshed');
  }
  if (action === 'logout') location.reload();
  if (action === 'research') {
    const q = prompt('What to research?');
    if (q) {
      showToast('Researching...');
      await API.post('/api/ai/research', { query: q });
      await loadData();
      render();
    }
  }
  if (action === 'connect-telegram') {
    showToast('Telegram integration coming soon');
  }
}

async function loadData() {
  try {
    state.data = await API.get('/api/state');
    state.session = await API.get('/api/session');
  } catch (e) { console.error(e); }
}

function renderLogin() {
  app.innerHTML = `
    <div style="height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0a0b;">
      <div class="card" style="width:340px;padding:32px;">
        <div style="text-align:center;margin-bottom:20px;">
          <div class="brand-logo" style="margin:0 auto 10px;width:40px;height:40px;">XC</div>
          <strong>XoxiClaw</strong>
        </div>
        <form id="login-form">
          <input class="input" value="admin@xoxi.me" style="margin-bottom:10px;">
          <input type="password" class="input" value="xoxi-admin-2026" style="margin-bottom:16px;">
          <button class="btn btn-primary" style="width:100%;">Login</button>
        </form>
      </div>
    </div>
  `;
  document.getElementById('login-form').onsubmit = async (e) => {
    e.preventDefault();
    await API.post('/api/login', { email: 'admin@xoxi.me', password: 'xoxi-admin-2026' });
    state.authenticated = true;
    await loadData();
    render();
  };
}

async function boot() {
  try {
    const s = await API.get('/api/session');
    if (s.authenticated) {
      state.authenticated = true;
      await loadData();
    }
  } catch {}
  render();
}
boot();