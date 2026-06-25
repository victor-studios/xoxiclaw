import "./styles.css";
const app = document.querySelector("#app");
const toastEl = document.querySelector("#toast");

const state = {
  session: null,
  data: null,
  view: "dashboard",
  query: "",
  filter: "All",
  modal: null, // { type, mode, id, data }
  chatHistory: [
    {
      role: 'model',
      text: 'Hello! I am your XOXI Agentic Copilot. I have full autonomous takeover access to the platform. You can chat with me, ask questions, or command me to research leads, approve templates, or toggle outreach campaigns.\n\nTry typing: "Research 5 business leads in SF in businesses list" or "Approve the user portfolio template".',
      actions: []
    }
  ],
  chatLoading: false
};

const navItems = [
  ['dashboard', 'Command Center', 'layout'],
  ['copilot', 'AI Copilot Chat', 'activity'],
  ['campaigns', 'Automated Outreach', 'zap'],
  ['contacts', 'Outreach Data & Inbox', 'inbox'],
  ['templates', 'Template Approvals', 'checkCircle'],
  ['settings', 'Integrations & AI', 'sliders']
];

const icons = {
  layout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
  checkCircle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
  zap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
  activity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
  network: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M12 8v8M5 16v-3a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/></svg>',
  google: '<svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  openai: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.612-1.5z"/></svg>',
  claude: '<svg width="20" height="20" viewBox="0 0 24 24" fill="#cc785c"><path d="M4.709 15.955l4.72-2.755.08-.046 2.626-1.533 2.627-1.534.08-.046 4.72-2.755c.47-.274.705-.41.802-.588a.5.5 0 0 0 0-.5c-.097-.178-.333-.315-.802-.588L12.08 1.02c-.47-.274-.705-.41-.901-.464a1 1 0 0 0-.358 0c-.196.053-.431.19-.901.464L2.438 5.61c-.47.273-.705.41-.802.588a.5.5 0 0 0 0 .5c.097.178.333.315.802.588l4.72 2.756.08.046 2.626 1.533-2.626 1.534-.08.046-4.72 2.755c-.47.274-.705.41-.802.588a.5.5 0 0 0 0 .5c.097.178.333.315.802.588l7.481 4.59c.47.274.705.41.901.464a1 1 0 0 0 .358 0c.196-.054.431-.19.901-.464l7.482-4.59c.47-.273.705-.41.802-.588a.5.5 0 0 0 0-.5c-.097-.178-.333-.314-.802-.588l-4.72-2.755-.08-.046-2.627-1.534 2.627-1.533.08-.046z"/></svg>',
  key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>'
};

function icon(name) { return `<span class="icon">${icons[name] || ''}</span>`; }
function escapeHtml(v) { return String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;"); }
function uid() { return crypto.randomUUID(); }

function toast(message) {
  if (toastEl) {
    toastEl.textContent = message;
    toastEl.classList.add("visible");
    clearTimeout(toastEl._timer);
    toastEl._timer = setTimeout(() => toastEl.classList.remove("visible"), 2600);
  }
}

async function api(path, options = {}) {
  const res = await fetch(path, { headers: { "content-type": "application/json", ...(options.headers || {}) }, ...options });
  const payload = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

async function saveState(auditMessage) {
  try {
    state.data = await api("/api/state", { method: "PUT", body: JSON.stringify({ ...state.data, auditMessage }) });
    updateSidebarAndTopbar();
    renderContentArea();
    if(state.modal) renderModal();
  } catch (err) { alert(err.message); }
}

// Global functions for inline action binding
window.toggleCampaign = async function(listName, checked) {
  const audienceKey = listName === 'Businesses' ? 'Business' : listName.slice(0, -1);
  const cIdx = state.data.campaigns.findIndex(cam => cam.audience.includes(audienceKey));
  if (cIdx > -1) {
    state.data.campaigns[cIdx].status = checked ? 'Active' : 'Paused';
    await saveState(`Toggled AI outreach for ${listName}`);
    toast(`${listName} AI autopilot ${checked ? 'Running' : 'Paused'}`);
  } else {
    state.data.campaigns.push({
      id: uid(),
      name: `Automated ${listName} Outreach`,
      status: checked ? 'Active' : 'Paused',
      templateId: '',
      sent: 0,
      replies: 0,
      audience: [audienceKey]
    });
    await saveState(`Created and toggled campaign for ${listName}`);
    toast(`${listName} AI autopilot ${checked ? 'Running' : 'Paused'}`);
  }
};

window.assignTemplate = async function(listName, templateId) {
  const audienceKey = listName === 'Businesses' ? 'Business' : listName.slice(0, -1);
  const cIdx = state.data.campaigns.findIndex(cam => cam.audience.includes(audienceKey));
  if (cIdx > -1) {
    state.data.campaigns[cIdx].templateId = templateId;
    await saveState(`Assigned template to ${listName} stream`);
    toast(`Template assigned to ${listName}`);
  } else {
    state.data.campaigns.push({
      id: uid(),
      name: `Automated ${listName} Outreach`,
      status: 'Paused',
      templateId: templateId,
      sent: 0,
      replies: 0,
      audience: [audienceKey]
    });
    await saveState(`Created campaign & assigned template to ${listName}`);
    toast(`Template assigned to ${listName}`);
  }
};

window.approveTemplate = async function(templateId) {
  const tIdx = state.data.templates.findIndex(t => t.id === templateId);
  if (tIdx > -1) {
    state.data.templates[tIdx].status = 'Approved';
    await saveState(`Approved outreach template`);
    toast("Template successfully approved for AI outreach");
  }
};

window.takeoverInbox = function(id) {
  state.modal = {
    type: "takeover",
    mode: "view",
    id: id
  };
  renderContentArea();
};

window.openResearchModal = function() {
  state.modal = {
    type: "research",
    mode: "create"
  };
  renderContentArea();
};

window.triggerOutreachSimulation = async function(listName) {
  const audienceKey = listName === 'Businesses' ? 'Business' : listName.slice(0, -1);
  const campaign = state.data.campaigns.find(cam => cam.audience.includes(audienceKey));
  
  if (!campaign || !campaign.templateId) {
    toast(`Please assign an approved template to the ${listName} stream first.`);
    return;
  }
  
  const pendingContacts = state.data.contacts.filter(c => c.category === audienceKey && (!c.outreachStatus || c.outreachStatus === 'Discovered'));
  if (pendingContacts.length === 0) {
    toast(`No pending leads found to process in the ${listName} stream.`);
    return;
  }
  
  const targetContact = pendingContacts[0];
  toast(`Sending real outreach to ${targetContact.name}...`);

  try {
    const response = await api("/api/outreach/send", {
      method: "POST",
      body: JSON.stringify({ contactId: targetContact.id, templateId: campaign.templateId })
    });
    state.data = response.store;
    updateSidebarAndTopbar();
    renderContentArea();
    toast(`Sent to ${targetContact.name} via ${response.channel} ✓`);
  } catch (err) {
    // Endpoint returns clear guidance (e.g. "Email not configured… add SMTP keys in Secrets & APIs").
    alert("Outreach send: " + err.message);
  }
};

window.sendHumanTakeoverResponse = async function(contactId, text) {
  const contactIdx = state.data.contacts.findIndex(c => c.id === contactId);
  if (contactIdx > -1) {
    state.data.contacts[contactIdx].humanResponse = text;
    state.data.contacts[contactIdx].outreachStatus = 'Handled';
    state.data.contacts[contactIdx].stage = 'Closed';
    
    state.modal = null;
    await saveState("Human takeover operator reply sent");
    toast("Operator reply saved. Lead ticket marked as Handled.");
  }
};

// ================= PROVIDER CONNECTION HANDLERS ================= //

window.connectProvider = async function(provider) {
  const container = document.getElementById('device-code-container');
  if (container) container.innerHTML = '';

  if (provider === 'gemini') {
    toast('Checking Google Gemini connection...');
    try {
      const res = await api('/api/auth/google/start', { method: 'POST' });
      
      if (res.status === 'connected') {
        state.session = await api('/api/session');
        state.data = await api('/api/state');
        state.chatHistory[0].text = `Hello! I am your XOXI Agentic Copilot, connected via your Google Gemini subscription. Ask me anything!`;
        renderApp();
        toast('Connected to Google Gemini ✓');
      } else if (res.status === 'redirect') {
        toast('Redirecting to Google Gemini OAuth...');
        window.location.href = res.url;
      } else {
        // Show CLI instruction panel
        if (container) {
          container.innerHTML = `
            <div class="device-code-panel" style="margin-bottom:16px; border: 1px solid var(--border-light); padding: 16px; border-radius: var(--radius-lg); background: #ffffff;">
              <div style="font-size:12px; color:#4285f4; font-weight:600; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:8px;">Gemini Subscription Connection</div>
              <div style="font-size:13px; color:var(--text-main); margin-bottom:12px; line-height:1.4;">To link your Google Account (Gemini Advanced) subscription, run this command in your terminal:</div>
              <div style="font-family:monospace; font-size:11px; padding:10px; background:#f8fafc; border-radius:var(--radius-md); margin-bottom:12px; border:1px solid var(--border-light); color:var(--text-main); word-break:break-all; line-height:1.3;">gcloud auth application-default login --scopes="https://www.googleapis.com/auth/generative-language,https://www.googleapis.com/auth/cloud-platform"</div>
              <button class="btn primary-btn" onclick="window.connectProvider('gemini')" style="width:100%; font-weight:600; padding:8px;">
                Verify & Refresh Connection
              </button>
            </div>
          `;
        }
      }
    } catch (err) {
      alert('Gemini connection failed: ' + err.message);
    }
  }
  
  else if (provider === 'openai') {
    toast('Starting ChatGPT connection flow...');
    try {
      const startRes = await api('/api/auth/openai/start', { method: 'POST' });
      
      if (startRes.status === 'connected') {
        state.session = await api('/api/session');
        state.data = await api('/api/state');
        state.chatHistory[0].text = `Hello! I am your XOXI Agentic Copilot, connected via your ChatGPT subscription. Ask me anything!`;
        renderApp();
        toast('Connected via ChatGPT subscription ✓');
        return;
      }
      
      // Local credentials not found — start device flow directly from the browser
      toast('Requesting device authorization from OpenAI...');
      const deviceRes = await fetch('https://auth0.openai.com/oauth/device/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: 'app_EMoamEEZ73f0CkXaXp7hrann',
          scope: 'openid profile email offline_access',
          audience: 'https://api.openai.com/v1'
        })
      });
      
      if (!deviceRes.ok) {
        const errData = await deviceRes.json().catch(() => ({}));
        throw new Error(errData.error_description || errData.error || `OpenAI returned status ${deviceRes.status}`);
      }
      
      const deviceData = await deviceRes.json();
      
      // Show device code panel
      if (container) {
        container.innerHTML = `
          <div class="device-code-panel" style="margin-bottom:16px;">
            <div style="font-size:12px; color:#94a3b8; font-weight:600; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:8px;">Enter this code at OpenAI</div>
            <div class="code-value">${escapeHtml(deviceData.user_code)}</div>
            <a href="${escapeHtml(deviceData.verification_uri_complete || deviceData.verification_uri || 'https://auth.openai.com/codex/device')}" target="_blank" class="code-link">
              Open ${escapeHtml(deviceData.verification_uri_complete || deviceData.verification_uri || 'https://auth.openai.com/codex/device')} ↗
            </a>
            <div class="polling-status">
              <div class="spinner" style="margin-bottom: 8px;"></div>
              Waiting for you to complete login...
            </div>
          </div>
        `;
      }
      
      // Start polling from the browser
      if (window._openaiPollTimer) clearInterval(window._openaiPollTimer);
      window._openaiPollTimer = setInterval(async () => {
        try {
          const tokenRes = await fetch('https://auth0.openai.com/oauth/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              client_id: 'app_EMoamEEZ73f0CkXaXp7hrann',
              device_code: deviceData.device_code,
              grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
            })
          });
          
          const tokenData = await tokenRes.json();
          
          if (tokenData.error === 'authorization_pending') {
            return; // keep polling
          }
          if (tokenData.error === 'slow_down') {
            return; // keep polling
          }
          if (tokenData.error) {
            clearInterval(window._openaiPollTimer);
            if (container) container.innerHTML = `<div style="color:var(--danger); text-align:center; padding:12px; font-size:13px;">Auth failed: ${escapeHtml(tokenData.error_description || tokenData.error)}</div>`;
            return;
          }
          
          // Token received! Link session on backend
          clearInterval(window._openaiPollTimer);
          toast('Linking ChatGPT subscription...');
          
          const connectRes = await api('/api/auth/openai/connect', {
            method: 'POST',
            body: JSON.stringify({
              accessToken: tokenData.access_token,
              refreshToken: tokenData.refresh_token,
              idToken: tokenData.id_token,
              expiresIn: tokenData.expires_in
            })
          });
          
          state.session = await api('/api/session');
          state.data = await api('/api/state');
          state.chatHistory[0].text = `Hello! I am your XOXI Agentic Copilot, connected via your ChatGPT subscription. Ask me anything!`;
          renderApp();
          toast('Connected to ChatGPT ✓');
        } catch (err) {
          clearInterval(window._openaiPollTimer);
          if (container) container.innerHTML = `<div style="color:var(--danger); text-align:center; padding:12px; font-size:13px;">Auth failed: ${escapeHtml(err.message)}</div>`;
        }
      }, (deviceData.interval || 5) * 1000);
      
    } catch (err) {
      alert('ChatGPT connection failed: ' + err.message);
    }
  }
  
  else if (provider === 'claude') {
    toast('Checking Anthropic Claude connection...');
    try {
      const res = await api('/api/auth/claude/start', { method: 'POST' });
      if (res.status === 'connected') {
        state.session = await api('/api/session');
        state.data = await api('/api/state');
        state.chatHistory[0].text = `Hello! I am your XOXI Agentic Copilot, connected via your Claude subscription. Ask me anything!`;
        renderApp();
        toast('Connected to Claude ✓');
      } else {
        // Show CLI instruction panel
        if (container) {
          container.innerHTML = `
            <div class="device-code-panel" style="margin-bottom:16px; border: 1px solid var(--border-light); padding: 16px; border-radius: var(--radius-lg); background: #ffffff;">
              <div style="font-size:12px; color:#cc785c; font-weight:600; text-transform:uppercase; letter-spacing:0.05em; margin-bottom:8px;">Claude Subscription Connection</div>
              <div style="font-size:13px; color:var(--text-main); margin-bottom:12px; line-height:1.4;">To link your Claude Pro/Team subscription directly, run this command in your terminal:</div>
              <div style="font-family:monospace; font-size:11.5px; padding:10px; background:#f8fafc; border-radius:var(--radius-md); margin-bottom:12px; border:1px solid var(--border-light); color:var(--text-main); word-break:break-all;">npx @anthropic-ai/claude-code</div>
              <button class="btn primary-btn" onclick="window.connectProvider('claude')" style="width:100%; font-weight:600; padding:8px;">
                Verify & Refresh Connection
              </button>
            </div>
          `;
        }
      }
    } catch (err) {
      alert('Claude connection failed: ' + err.message);
    }
  }
};

window.disconnectProvider = async function(provider) {
  toast(`Disconnecting ${provider || 'AI provider'}...`);
  try {
    const res = await api('/api/auth/disconnect', {
      method: 'POST',
      body: JSON.stringify({ provider })
    });
    state.session = await api('/api/session');
    
    const mainAi = state.session?.mainAiProvider || 'claude';
    const mainAiName = mainAi.charAt(0).toUpperCase() + mainAi.slice(1);
    state.chatHistory[0].text = `Hello! I am your XOXI Agentic Copilot, orchestrated by ${mainAiName}. I am connected to Google Gemini (for Lead Research) and ChatGPT (for Copywriting & Outreach). I have full autonomous control of the platform. Just tell me what you need!`;
    
    renderApp();
    toast(`${provider ? provider.charAt(0).toUpperCase() + provider.slice(1) : 'AI provider'} disconnected ✓`);
  } catch (err) {
    alert('Failed to disconnect provider: ' + err.message);
  }
};

window.saveManualKey = async function() {
  const provider = document.getElementById('manual-key-provider').value;
  const apiKey = document.getElementById('manual-key-input').value.trim();
  
  if (!apiKey) {
    alert('Please enter a valid API Key');
    return;
  }
  
  toast(`Connecting ${provider.charAt(0).toUpperCase() + provider.slice(1)} via API Key...`);
  try {
    await api('/api/auth/key', {
      method: 'POST',
      body: JSON.stringify({ provider, apiKey })
    });
    
    state.session = await api('/api/session');
    
    // Clear input
    document.getElementById('manual-key-input').value = '';
    
    renderApp();
    toast(`${provider.charAt(0).toUpperCase() + provider.slice(1)} connected successfully ✓`);
  } catch (err) {
    alert('Failed to save API Key: ' + err.message);
  }
};

window.changeMainAi = async function(provider) {
  toast(`Changing Main AI to ${provider.charAt(0).toUpperCase() + provider.slice(1)}...`);
  try {
    const res = await api('/api/settings/main-ai', {
      method: 'POST',
      body: JSON.stringify({ mainAiProvider: provider })
    });
    
    state.session = await api('/api/session');
    
    const provName = provider.charAt(0).toUpperCase() + provider.slice(1);
    state.chatHistory[0].text = `Hello! I am your XOXI Agentic Copilot, now orchestrated by ${provName}. I have full access to Google Gemini (for Lead Research) and ChatGPT (for Copywriting & Outreach). How can I assist you today?`;
    
    renderApp();
    toast(`Main AI switched to ${provider} ✓`);
  } catch (err) {
    alert('Failed to change Main AI: ' + err.message);
  }
};

window.loadAgentConfig = async function() {
  const root = document.getElementById('agent-config-root');
  if (!root) return;
  try {
    const cfg = await api('/api/agent/config');
    const modelOptions = cfg.models.map((m) =>
      `<option value="${escapeHtml(m.id)}" ${m.id === cfg.model ? 'selected' : ''}>${escapeHtml(m.label)}</option>`
    ).join('');
    const thinkingOptions = ['low', 'medium', 'high'].map((t) =>
      `<option value="${t}" ${t === cfg.thinking ? 'selected' : ''}>${t.charAt(0).toUpperCase() + t.slice(1)}</option>`
    ).join('');
    const channelRows = cfg.channels.map((c) => {
      const badge = c.enabled
        ? '<span class="chip success" style="font-size:10px;">Connected</span>'
        : (c.configured ? '<span class="chip" style="font-size:10px;">Disabled</span>' : '<span class="chip" style="font-size:10px; opacity:0.6;">Not set up</span>');
      const toggle = c.configured
        ? `<button class="btn" style="font-size:11px;" onclick="window.toggleChannel('${c.id}', ${!c.enabled})">${c.enabled ? 'Disable' : 'Enable'}</button>
           <button class="btn" style="font-size:11px;" onclick="window.removeChannel('${c.id}')">Remove</button>`
        : '';
      return `
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; padding:12px 0; border-bottom:1px solid var(--border-light);">
          <div style="min-width:120px; font-weight:700; color:var(--text-main);">${escapeHtml(c.label)}</div>
          ${badge}
          <input type="password" id="channel-token-${c.id}" class="input" placeholder="${escapeHtml(c.hint)}" style="flex:1; min-width:200px; font-size:12px;">
          <button class="btn primary-btn" style="font-size:11px;" onclick="window.saveChannel('${c.id}')">${c.configured ? 'Update Token' : 'Add'}</button>
          ${toggle}
        </div>`;
    }).join('');
    root.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px,1fr)); gap:20px; margin-bottom:20px;">
        <div>
          <label class="form-label" style="font-weight:700;">Agent AI Model (the brain)</label>
          <select class="input" style="font-weight:600;" onchange="window.saveAgentModel(this.value)">${modelOptions}</select>
        </div>
        <div>
          <label class="form-label" style="font-weight:700;">Thinking Depth</label>
          <select class="input" style="font-weight:600;" onchange="window.saveAgentThinking(this.value)">${thinkingOptions}</select>
        </div>
      </div>
      <label class="form-label" style="font-weight:700;">Messaging Channels</label>
      <div style="color:var(--text-muted); font-size:12px; margin-bottom:4px;">Connect XoxiClaw to chat channels. Add a bot token, then restart the gateway to apply.</div>
      ${channelRows}`;
  } catch (err) {
    root.innerHTML = `<span style="color:var(--danger);">Failed to load agent config: ${escapeHtml(err.message || String(err))}</span>`;
  }
};

window.saveAgentModel = async function(model) {
  try {
    await api('/api/agent/config', { method: 'PUT', body: JSON.stringify({ model }) });
    toast(`Agent model set to ${model} ✓ — restart gateway to apply`);
  } catch (err) { alert('Failed to set model: ' + err.message); }
};

window.saveAgentThinking = async function(thinking) {
  try {
    await api('/api/agent/config', { method: 'PUT', body: JSON.stringify({ thinking }) });
    toast(`Thinking depth set to ${thinking} ✓`);
  } catch (err) { alert('Failed to set thinking: ' + err.message); }
};

window.saveChannel = async function(channel) {
  const input = document.getElementById('channel-token-' + channel);
  const token = input ? input.value.trim() : '';
  if (!token) { alert('Enter a token for ' + channel + ' first.'); return; }
  toast(`Saving ${channel}…`);
  try {
    await api('/api/agent/channels', { method: 'PUT', body: JSON.stringify({ channel, token, enabled: true }) });
    toast(`${channel.charAt(0).toUpperCase() + channel.slice(1)} added ✓ — restart gateway to apply`);
    window.loadAgentConfig();
  } catch (err) { alert('Failed to save channel: ' + err.message); }
};

window.toggleChannel = async function(channel, enabled) {
  try {
    await api('/api/agent/channels', { method: 'PUT', body: JSON.stringify({ channel, enabled }) });
    toast(`${channel} ${enabled ? 'enabled' : 'disabled'} ✓`);
    window.loadAgentConfig();
  } catch (err) { alert('Failed to update channel: ' + err.message); }
};

window.removeChannel = async function(channel) {
  if (!confirm(`Remove ${channel} from XoxiClaw?`)) return;
  try {
    await api('/api/agent/channels', { method: 'PUT', body: JSON.stringify({ channel, action: 'remove' }) });
    toast(`${channel} removed ✓`);
    window.loadAgentConfig();
  } catch (err) { alert('Failed to remove channel: ' + err.message); }
};

window.restartGateway = async function() {
  if (!confirm('Restart the XoxiClaw gateway now to apply configuration changes?')) return;
  toast('Restarting gateway…');
  try {
    await api('/api/agent/restart', { method: 'POST' });
  } catch { /* connection drops as the gateway exits — expected */ }
  toast('Gateway restarting — reconnecting in a few seconds…');
  setTimeout(() => window.location.reload(), 6000);
};

window.loadSecrets = async function() {
  const root = document.getElementById('secrets-root');
  if (!root) return;
  try {
    const data = await api('/api/secrets');
    const groups = data.groups.map((g) => `
      <div style="margin-bottom:16px;">
        <div style="font-weight:700; color:var(--text-main); margin-bottom:8px; font-size:12.5px;">${escapeHtml(g.label)}</div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px,1fr)); gap:10px;">
          ${g.keys.map((k) => `
            <div>
              <label class="form-label" style="font-size:11px;">${escapeHtml(k.label)} ${k.set ? '<span class="chip success" style="font-size:9px;">set</span>' : '<span class="chip" style="font-size:9px; opacity:0.55;">empty</span>'}</label>
              <input type="${k.plain ? 'text' : 'password'}" id="secret-${k.key}" class="input" style="font-size:12px;"
                placeholder="${k.set ? escapeHtml(k.hint) + (k.plain ? '' : ' (blank = keep)') : 'Not set'}"
                value="${k.plain && k.set ? escapeHtml(k.hint) : ''}">
            </div>`).join('')}
        </div>
      </div>`).join('');
    root.innerHTML = `${groups}
      <button class="btn primary-btn" style="font-weight:600;" onclick="window.saveSecrets()">Save Keys</button>
      <button class="btn" style="margin-left:8px;" onclick="window.restartGateway()">↻ Restart to Apply</button>`;
  } catch (err) {
    root.innerHTML = `<span style="color:var(--danger);">Failed to load secrets: ${escapeHtml(err.message || String(err))}</span>`;
  }
};

window.saveSecrets = async function() {
  const values = {};
  document.querySelectorAll('[id^="secret-"]').forEach((el) => {
    const key = el.id.replace('secret-', '');
    const v = (el.value || '').trim();
    // Only send fields the user actually changed; skip blanks and masked hints
    // so untouched secrets are never overwritten.
    if (v && !v.includes('…') && !v.includes('•')) values[key] = v;
  });
  if (Object.keys(values).length === 0) { toast('No new keys entered'); return; }
  toast('Saving keys…');
  try {
    const res = await api('/api/secrets', { method: 'PUT', body: JSON.stringify({ values }) });
    toast(`Saved ${res.updated.length} key(s) ✓ — restart gateway to apply`);
    window.loadSecrets();
  } catch (err) { alert('Failed to save secrets: ' + err.message); }
};

window.insertQuickCommand = function(text) {
  const input = document.querySelector('#copilot-chat-form input[name="messageText"]');
  if (input) {
    input.value = text;
    input.focus();
  }
};

function scrollToChatBottom() {
  const container = document.querySelector("#chat-messages");
  if (container) {
    container.scrollTop = container.scrollHeight;
  }
}

// ================= RENDERERS ================= //

function renderSidebar() {
  if (!state.data) return '';
  const pendingTemplates = state.data.templates.filter(t => t.status !== 'Approved').length;
  const repliedLeads = state.data.contacts.filter(c => c.outreachStatus === 'Replied').length;

  return `
    <div class="sidebar">
      <div class="brand-head">
        <div class="brand-logo">XC</div>
        <div>
          <div class="brand-title">XoxiClaw</div>
          <div style="font-size: 11px; color: var(--text-muted); font-weight: 500;">Promotion Command</div>
        </div>
      </div>
      <div id="gateway-status" style="padding: 4px 16px; margin-bottom: 4px;">
        <div style="display:flex; align-items:center; gap:6px; font-size:10px; color:var(--text-muted);">
          <span id="gateway-dot" style="width:7px; height:7px; border-radius:50%; background:#666; display:inline-block;"></span>
          <span id="gateway-label">XoxiClaw Gateway</span>
        </div>
      </div>
      <div class="nav-group">
        ${navItems.map(([id, label, iconName]) => {
          let badge = '';
          if (id === 'templates' && pendingTemplates > 0) {
            badge = `<span class="nav-badge orange">${pendingTemplates}</span>`;
          } else if (id === 'contacts' && repliedLeads > 0) {
            badge = `<span class="nav-badge purple">${repliedLeads}</span>`;
          }
          return `
            <div class="nav-item ${state.view === id ? 'active' : ''}" data-nav="${id}">
              ${icon(iconName)} <span style="flex:1;">${label}</span> ${badge}
            </div>
          `;
        }).join('')}
      </div>
      <div style="margin-top: auto;">
        <div class="nav-item" data-action="logout" style="color: var(--danger); font-weight: 600;">${icon('logout')} Logout</div>
      </div>
    </div>
  `;
}

function renderTopbar() {
  let breadcrumb = "Command Center / Overview";
  const mainAi = state.session?.mainAiProvider || 'claude';
  const mainAiName = mainAi.charAt(0).toUpperCase() + mainAi.slice(1);
  const isConnected = state.session?.allCreds?.[mainAi] || false;
  let activeLLM = `${mainAiName} Manager`;
  const dotColor = isConnected ? 'var(--success)' : 'var(--danger)';
  const statusText = isConnected ? 'Connected' : 'Credentials Missing';

  if (state.view === 'copilot') breadcrumb = "AI Copilot Chat / Console";
  else if (state.view === 'campaigns') breadcrumb = "Automated Outreach / Campaigns";
  else if (state.view === 'contacts') breadcrumb = "Outreach Data & Inbox / Tracker";
  else if (state.view === 'templates') breadcrumb = "Template Approvals / Editor";
  else if (state.view === 'settings') breadcrumb = "Integrations & AI / Settings";

  return `
    <div class="topbar">
      <div class="topbar-left">
        <h1 style="font-weight: 600; font-size: 18px; color: var(--text-main);">${breadcrumb}</h1>
      </div>
      <div class="topbar-right">
        <div class="status-pill" style="display:flex; align-items:center; gap:8px;">
          ${activeLLM}: <span style="color:${isConnected ? 'var(--success)' : 'var(--danger)'}; font-weight:700;">${statusText}</span>
          <div class="status-dot" style="background:${dotColor}; width:8px; height:8px; border-radius:50%; margin:0; display:inline-block; animation:${isConnected ? 'pulse 2s infinite' : 'none'};"></div>
        </div>
        
        <button class="icon-btn" style="background:#0f172a; color:#fff; border:none;" data-modal="template" data-mode="add" title="Add Custom Template">
          ${icon('plus')}
        </button>

        <div class="icon-btn" style="position:relative;" onclick="toast('No new notifications')">
          ${icon('bell')}
          <div style="position:absolute; top:10px; right:12px; width:6px; height:6px; background:var(--danger); border-radius:50%;"></div>
        </div>
        <div style="width: 36px; height: 36px; border-radius: 50%; background: linear-gradient(135deg, var(--brand) 0%, #ff7849 100%); color: white; display:flex; align-items:center; justify-content:center; font-weight: 700; font-size: 13px; box-shadow: var(--shadow-sm);">
          SA
        </div>
      </div>
    </div>
  `;
}

function updateSidebarAndTopbar() {
  const sidebarRoot = document.querySelector("#sidebar-root");
  if (sidebarRoot) sidebarRoot.innerHTML = renderSidebar();
  const topbarRoot = document.querySelector("#topbar-root");
  if (topbarRoot) topbarRoot.innerHTML = renderTopbar();
}

// 1. DASHBOARD - AI Command Center
// Real monthly outreach counts from the audit log (last 6 months).
function buildOutreachChart(auditLog, contacts) {
  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ label: d.toLocaleString('en', { month: 'short' }), key: `${d.getFullYear()}-${d.getMonth()}`, count: 0 });
  }
  const bump = (iso) => { if (!iso) return; const d = new Date(iso); const m = months.find(x => x.key === `${d.getFullYear()}-${d.getMonth()}`); if (m) m.count++; };
  (auditLog || []).forEach(a => { if (a.action === 'outreach_sent') bump(a.at); });
  if (!(auditLog || []).some(a => a.action === 'outreach_sent')) (contacts || []).forEach(c => { if (c.lastContacted) bump(c.lastContacted); });
  const max = Math.max(1, ...months.map(m => m.count));
  const tickMax = Math.max(4, Math.ceil(max / 4) * 4);
  const bars = months.map((m, i) => {
    const x = 65 + i * 65;
    const h = Math.round((m.count / tickMax) * 140);
    const y = 165 - h;
    const hi = m.count === max && max > 0;
    return `<rect x="${x}" y="${y}" width="28" height="${Math.max(h, 2)}" rx="4" fill="${hi ? 'var(--brand)' : '#cbd5e1'}"></rect>
      <text x="${x + 14}" y="182" fill="var(--text-muted)" font-size="10" font-weight="${hi ? 700 : 500}" text-anchor="middle">${m.label}</text>
      <text x="${x + 14}" y="${y - 4}" fill="var(--text-main)" font-size="9" font-weight="700" text-anchor="middle">${m.count || ''}</text>`;
  }).join('');
  const yLabels = [0, 1, 2, 3].map(i => `<text x="30" y="${168 - i * 45}" fill="var(--text-muted)" font-size="9" text-anchor="end">${Math.round((tickMax / 4) * i)}</text>`).join('');
  return `<line x1="40" y1="20" x2="40" y2="165" stroke="#cbd5e1" stroke-width="1"></line>${yLabels}${bars}`;
}

// Real per-channel reachable-contact counts.
function buildChannelsChart(contacts) {
  const wa = (contacts || []).filter(c => c.whatsapp).length;
  const email = (contacts || []).filter(c => c.email).length;
  const social = (contacts || []).filter(c => c.category === 'Influencer').length;
  const max = Math.max(1, wa, email, social);
  const tickMax = Math.max(4, Math.ceil(max / 4) * 4);
  const y = (v) => 165 - Math.round((v / tickMax) * 140);
  const rows = [
    { v: wa, color: 'var(--brand)' },
    { v: email, color: '#0f172a' },
    { v: social, color: '#3b82f6' },
  ].map(r => `<line x1="40" y1="165" x2="410" y2="${y(r.v)}" stroke="${r.color}" stroke-width="3" stroke-linecap="round"></line>
      <circle cx="410" cy="${y(r.v)}" r="5" fill="${r.color}" stroke="#ffffff" stroke-width="2"></circle>
      <text x="422" y="${y(r.v) + 3}" fill="var(--text-main)" font-size="10" font-weight="700">${r.v}</text>`).join('');
  const yLabels = [0, 1, 2, 3].map(i => `<text x="30" y="${168 - i * 45}" fill="var(--text-muted)" font-size="9" text-anchor="end">${Math.round((tickMax / 4) * i)}</text>`).join('');
  return `<line x1="40" y1="20" x2="40" y2="165" stroke="#cbd5e1" stroke-width="1"></line>${yLabels}${rows}`;
}

function renderDashboard() {
  if (!state.data) return '';
  const sentStatuses = ['Sent', 'Delivered', 'Replied', 'Handled'];
  const totalContacts = state.data.contacts.length;
  // Real counts from the live pipeline, not seed campaign numbers.
  const totalSent = state.data.contacts.filter(c => sentStatuses.includes(c.outreachStatus)).length;
  const totalReplies = state.data.contacts.filter(c => c.outreachStatus === 'Replied').length;
  const pendingTemplatesCount = state.data.templates.filter(t => t.status !== 'Approved').length;

  return `
    <div class="panel-card full-width" style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px; padding: 0; overflow:hidden; margin-bottom: 24px;">
      <div style="padding: 24px; border-right: 1px solid var(--border-light); position: relative;">
        <div style="color: var(--text-muted); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">AI Researched Leads</div>
        <div style="font-size: 34px; font-weight: 700; color: var(--text-main); letter-spacing:-0.03em;">${totalContacts}</div>
        <div style="margin-top: 14px; height: 4px; background: #f1f5f9; border-radius: 2px; overflow:hidden;">
          <div style="width: 100%; height: 100%; background: var(--brand);"></div>
        </div>
      </div>
      
      <div style="padding: 24px; border-right: 1px solid var(--border-light); position: relative;">
        <div style="color: var(--text-muted); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">Automated Invites Sent</div>
        <div style="font-size: 34px; font-weight: 700; color: var(--text-main); letter-spacing:-0.03em;">${totalSent}</div>
        <div style="margin-top: 14px; height: 4px; background: #f1f5f9; border-radius: 2px; overflow:hidden;">
          <div style="width: 72%; height: 100%; background: var(--brand);"></div>
        </div>
      </div>

      <div style="padding: 24px; border-right: 1px solid var(--border-light); position: relative;">
        <div style="color: var(--text-muted); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">Replies Received</div>
        <div style="font-size: 34px; font-weight: 700; color: var(--success); letter-spacing:-0.03em;">${totalReplies}</div>
        <div style="margin-top: 14px; height: 4px; background: #f1f5f9; border-radius: 2px; overflow:hidden;">
          <div style="width: 45%; height: 100%; background: var(--success);"></div>
        </div>
      </div>

      <div style="padding: 24px; position: relative;">
        <div style="color: var(--text-muted); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">Templates Pending</div>
        <div style="font-size: 34px; font-weight: 700; color: var(--warning); letter-spacing:-0.03em;">${pendingTemplatesCount}</div>
        <div style="margin-top: 14px; height: 4px; background: #f1f5f9; border-radius: 2px; overflow:hidden;">
          <div style="width: ${Math.min(pendingTemplatesCount * 12, 100)}%; height: 100%; background: var(--warning);"></div>
        </div>
      </div>
    </div>

    <div class="dashboard-grid">
      <!-- Outreach Over Time (SVG Bar Chart matching Mockup) -->
      <div class="panel-card">
        <div class="panel-header" style="margin-bottom: 12px;">
          <div class="panel-title">${icon('activity')} Outreach Over Time (Campaign sends)</div>
          <div style="color: var(--text-muted); font-size: 12px; font-weight: 500;">Last 6 months</div>
        </div>
        <div style="padding-top: 10px;">
          <svg viewBox="0 0 500 210" style="width: 100%; height: auto;">
            <line x1="40" y1="30" x2="480" y2="30" stroke="#f1f5f9" stroke-width="1"></line>
            <line x1="40" y1="75" x2="480" y2="75" stroke="#f1f5f9" stroke-width="1"></line>
            <line x1="40" y1="120" x2="480" y2="120" stroke="#f1f5f9" stroke-width="1"></line>
            <line x1="40" y1="165" x2="480" y2="165" stroke="#f1f5f9" stroke-width="1"></line>
            
            ${buildOutreachChart(state.data.auditLog, state.data.contacts)}
          </svg>
        </div>
      </div>

      <!-- Line growth charts -->
      <div class="panel-card">
        <div class="panel-header" style="margin-bottom: 12px;">
          <div class="panel-title">${icon('activity')} Channels Growth (Active Contacts)</div>
          <div style="display:flex; gap: 8px;">
            <span class="chip brand" style="padding:2px 8px; font-size:10px;">WhatsApp</span>
            <span class="chip success" style="padding:2px 8px; font-size:10px; color:#0f172a; background:#f1f5f9; border-color:#e2e8f0;">Email</span>
            <span class="chip info" style="padding:2px 8px; font-size:10px; color:#0f172a; background:#f1f5f9; border-color:#e2e8f0;">Social</span>
          </div>
        </div>
        <div style="padding-top: 10px;">
          <svg viewBox="0 0 500 210" style="width: 100%; height: auto;">
            <line x1="40" y1="30" x2="450" y2="30" stroke="#f1f5f9" stroke-width="1"></line>
            <line x1="40" y1="75" x2="450" y2="75" stroke="#f1f5f9" stroke-width="1"></line>
            <line x1="40" y1="120" x2="450" y2="120" stroke="#f1f5f9" stroke-width="1"></line>
            <line x1="40" y1="165" x2="450" y2="165" stroke="#f1f5f9" stroke-width="1"></line>
            
            ${buildChannelsChart(state.data.contacts)}
          </svg>
        </div>
      </div>

      <!-- Network Flow tree -->
      <div class="panel-card">
        <div class="panel-header">
          <div class="panel-title">${icon('network')} Outreach Network Flow</div>
          <span class="chip brand">Interactive Map</span>
        </div>
        <div class="tree-view" style="padding-top: 10px;">
          <svg viewBox="0 0 600 240" style="width: 100%; height: auto; z-index:0;">
            <path d="M 120 120 C 180 120, 180 40, 240 40" fill="none" stroke="#cbd5e1" stroke-width="1.5"></path>
            <path d="M 120 120 C 180 120, 180 90, 240 90" fill="none" stroke="#cbd5e1" stroke-width="1.5"></path>
            <path d="M 120 120 C 180 120, 180 150, 240 150" fill="none" stroke="#cbd5e1" stroke-width="1.5"></path>
            <path d="M 120 120 C 180 120, 180 200, 240 200" fill="none" stroke="#cbd5e1" stroke-width="1.5"></path>

            <!-- Root Node -->
            <g class="node-group" style="cursor: default;">
              <rect x="10" y="95" width="130" height="50" rx="8" ry="8" fill="#0f172a" stroke="#0f172a" stroke-width="1"></rect>
              <text x="75" y="116" fill="#94a3b8" font-size="10" font-weight="600" text-anchor="middle">XOXI Network</text>
              <text x="75" y="136" fill="#ffffff" font-size="14" font-weight="700" text-anchor="middle">${totalContacts}</text>
            </g>

            <!-- Node 1: Users -->
            <g class="node-group" style="cursor: pointer;" onclick="state.view='contacts'; state.filter='Users'; renderApp()">
              <rect x="240" y="15" width="130" height="50" rx="8" ry="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" class="node"></rect>
              <text x="305" y="34" fill="var(--text-muted)" font-size="10" font-weight="600" text-anchor="middle">Users</text>
              <text x="305" y="52" fill="var(--text-main)" font-size="14" font-weight="700" text-anchor="middle">${state.data.contacts.filter(c => c.category === 'User').length}</text>
            </g>

            <!-- Node 2: Institutions -->
            <g class="node-group" style="cursor: pointer;" onclick="state.view='contacts'; state.filter='Institutions'; renderApp()">
              <rect x="240" y="65" width="130" height="50" rx="8" ry="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" class="node"></rect>
              <text x="305" y="84" fill="var(--text-muted)" font-size="10" font-weight="600" text-anchor="middle">Institutions</text>
              <text x="305" y="102" fill="var(--text-main)" font-size="14" font-weight="700" text-anchor="middle">${state.data.contacts.filter(c => c.category === 'Institution').length}</text>
            </g>

            <!-- Node 3: Businesses -->
            <g class="node-group" style="cursor: pointer;" onclick="state.view='contacts'; state.filter='Businesses'; renderApp()">
              <rect x="240" y="125" width="130" height="50" rx="8" ry="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" class="node"></rect>
              <text x="305" y="144" fill="var(--text-muted)" font-size="10" font-weight="600" text-anchor="middle">Businesses</text>
              <text x="305" y="162" fill="var(--text-main)" font-size="14" font-weight="700" text-anchor="middle">${state.data.contacts.filter(c => c.category === 'Business').length}</text>
            </g>

            <!-- Node 4: Influencers -->
            <g class="node-group" style="cursor: pointer;" onclick="state.view='contacts'; state.filter='Influencers'; renderApp()">
              <rect x="240" y="175" width="130" height="50" rx="8" ry="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" class="node"></rect>
              <text x="305" y="194" fill="var(--text-muted)" font-size="10" font-weight="600" text-anchor="middle">Influencers</text>
              <text x="305" y="212" fill="var(--text-main)" font-size="14" font-weight="700" text-anchor="middle">${state.data.contacts.filter(c => c.category === 'Influencer').length}</text>
            </g>

            <!-- Output Connections -->
            <path d="M 370 40 L 410 40" fill="none" stroke="#cbd5e1" stroke-width="1"></path>
            <path d="M 370 90 L 410 90" fill="none" stroke="#cbd5e1" stroke-width="1"></path>
            <path d="M 370 150 L 410 150" fill="none" stroke="#cbd5e1" stroke-width="1"></path>
            <path d="M 370 200 L 410 200" fill="none" stroke="#cbd5e1" stroke-width="1"></path>

            <!-- Outreach Outputs -->
            <g><rect x="410" y="25" width="140" height="30" rx="6" ry="6" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"></rect><text x="480" y="44" fill="var(--text-muted)" font-size="9" font-weight="600" text-anchor="middle">Email Outreach Active</text></g>
            <g><rect x="410" y="75" width="140" height="30" rx="6" ry="6" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"></rect><text x="480" y="94" fill="var(--text-muted)" font-size="9" font-weight="600" text-anchor="middle">WhatsApp Approved</text></g>
            <g><rect x="410" y="135" width="140" height="30" rx="6" ry="6" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"></rect><text x="480" y="154" fill="var(--text-muted)" font-size="9" font-weight="600" text-anchor="middle">API Autopilot Sent</text></g>
            <g><rect x="410" y="185" width="140" height="30" rx="6" ry="6" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"></rect><text x="480" y="204" fill="var(--text-muted)" font-size="9" font-weight="600" text-anchor="middle">Engagement Tracking</text></g>
          </svg>
        </div>
      </div>

      <!-- Live feed list styled like Sprocket Red Team feed -->
      <div class="panel-card">
        <div class="panel-header">
          <div class="panel-title">Live AI Activities Feed</div>
          <button class="btn" style="padding: 4px 10px; font-size:11px;" onclick="state.view='contacts'; state.filter='All'; renderApp()">View Inbox</button>
        </div>
        <div class="feed-list">
          <div class="feed-item success">
            <div class="feed-title">Inbox Alert: Northstar Talent Agency replied to WhatsApp invitation.</div>
            <div class="feed-time">Automated Takeover • 1 min ago</div>
          </div>
          <div class="feed-item info">
            <div class="feed-title">Google Workspace sent 50 bulk invites to validated institutions list.</div>
            <div class="feed-time">Email Autopilot • 10 mins ago</div>
          </div>
          <div class="feed-item info">
            <div class="feed-title">AI scraping complete: discovered 14 new Business leads in targeted sector.</div>
            <div class="feed-time">AI Research Agent • 25 mins ago</div>
          </div>
          <div class="feed-item warning">
            <div class="feed-title">WhatsApp template delivery limits warnings: nearing daily threshold.</div>
            <div class="feed-time">API Monitor • 1 hour ago</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// 2. CAMPAIGNS - Automated Outreach Config
function renderCampaigns() {
  const lists = ['Users', 'Institutions', 'Businesses', 'Influencers'];
  const approvedTemplates = state.data.templates.filter(t => t.status === 'Approved');

  return `
    <div style="margin-bottom: 24px; color: var(--text-muted); font-size: 14px; font-weight: 500;">
      Define template assignments for each of the target streams. Toggling a stream to "Running" instructs the AI agent to start scraping leads and personalizing dispatches.
    </div>
    <div class="dashboard-grid">
      ${lists.map(listName => {
        const audienceKey = listName === 'Businesses' ? 'Business' : listName.slice(0, -1);
        const c = state.data.campaigns.find(cam => cam.audience.includes(audienceKey)) || {
          id: uid(),
          name: `Automated ${listName} Outreach`,
          status: 'Paused',
          templateId: '',
          sent: 0,
          replies: 0
        };
        const isActive = c.status === 'Active';
        
        return `
        <div class="panel-card" style="border-color: ${isActive ? 'var(--brand)' : 'var(--border-light)'}; border-width: ${isActive ? '1.5px' : '1px'};">
          <div class="panel-header" style="margin-bottom: 16px;">
            <div class="panel-title" style="font-weight:700;">${listName} AI Autopilot</div>
            <div style="display:flex; align-items:center; gap: 10px;">
              <span class="chip ${isActive ? 'success' : 'warning'}" style="font-size:10px; padding:3px 8px;">${isActive ? 'Running' : 'Paused'}</span>
              <label class="switch">
                <input type="checkbox" ${isActive ? 'checked' : ''} onchange="toggleCampaign('${listName}', this.checked)">
                <span class="slider"></span>
              </label>
            </div>
          </div>
          
          <div style="margin-bottom: 12px;">
            <label class="form-label">Approved Template Assignment</label>
            <select class="input" onchange="assignTemplate('${listName}', this.value)">
              <option value="">-- Assign approved template --</option>
              ${approvedTemplates.map(t => `<option value="${t.id}" ${c.templateId === t.id ? 'selected' : ''}>${escapeHtml(t.name)} (${escapeHtml(t.type)})</option>`).join('')}
            </select>
          </div>
          
          <!-- Trigger simulation wave -->
          ${isActive ? `
            <button class="btn success-btn" style="width:100%; margin-bottom:12px; padding:8px; font-size:12px; font-weight:600;" onclick="triggerOutreachSimulation('${listName}')">
              Execute AI Outreach Wave
            </button>
          ` : ''}
          
          <div style="display:flex; justify-content:space-between; border-top: 1px solid var(--border-light); padding-top: 18px; margin-top: 8px;">
            <div style="text-align:center; flex:1; border-right: 1px solid var(--border-light);">
              <div style="font-size: 22px; font-weight: 700; color: var(--text-main);">${c.sent || 0}</div>
              <div style="font-size: 11px; color: var(--text-muted); font-weight:600; text-transform:uppercase;">Invites Sent</div>
            </div>
            <div style="text-align:center; flex:1;">
              <div style="font-size: 22px; font-weight: 700; color: var(--success);">${c.replies || 0}</div>
              <div style="font-size: 11px; color: var(--text-muted); font-weight:600; text-transform:uppercase;">Replies</div>
            </div>
          </div>
        </div>
      `}).join('')}
    </div>
  `;
}

// 3. CONTACTS - Outreach Data & Inbox (5 Tabs)
function renderContacts() {
  const tabs = ['All', 'Users', 'Institutions', 'Businesses', 'Influencers'];
  
  // Show the REAL pipeline status; an un-contacted lead is simply 'Discovered'
  // (previously this fabricated random Replied/Delivered statuses).
  const enrichedContacts = state.data.contacts.map(c => ({ ...c, outreachStatus: c.outreachStatus || 'Discovered' }));

  const filtered = enrichedContacts
    .filter(c => {
      if (state.filter === 'All') return true;
      let mapped = state.filter;
      if (mapped === 'Users') mapped = 'User';
      else if (mapped === 'Institutions') mapped = 'Institution';
      else if (mapped === 'Businesses') mapped = 'Business';
      else if (mapped === 'Influencers') mapped = 'Influencer';
      return c.category === mapped;
    })
    .filter(c => c.name.toLowerCase().includes(state.query.toLowerCase()));
  
  return `
    <div class="panel-card full-width" style="padding:0; overflow:hidden;">
      <div class="panel-header" style="padding: 24px 24px 12px; margin-bottom: 0;">
        <div class="panel-title" style="font-size:16px;">Outreach Database & Team Inbox</div>
        <div style="display:flex; gap:10px;">
          <button class="btn primary-btn" style="padding:6px 14px; font-size:12px; font-weight:600;" onclick="openResearchModal()">
            Research leads with AI
          </button>
          <span class="chip brand" style="font-weight:700;">Live Feed Sync</span>
        </div>
      </div>
      
      <div class="tabs-container">
        ${tabs.map(tab => `
          <div class="tab ${state.filter === tab ? 'active' : ''}" data-filter="${tab}">${tab}</div>
        `).join('')}
      </div>

      <div style="padding: 0 24px 20px;">
        <div style="position:relative; width:100%; display:flex; align-items:center;">
          <input type="text" class="input" style="padding-left:40px;" placeholder="Search leads by name, company, or email..." value="${escapeHtml(state.query)}" onkeyup="state.query=this.value; renderContentArea()">
          <span style="position:absolute; left:14px; color:var(--text-muted); display:flex; align-items:center;">${icon('search')}</span>
        </div>
      </div>

      <div class="data-table-container">
        <table class="data-table">
          <thead>
            <tr>
              <th style="padding-left:24px;">Lead Information</th>
              <th>Category List</th>
              <th>Campaign Status</th>
              <th>Outreach State</th>
              <th style="text-align:right; padding-right:24px;">Action</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map(c => {
              const isReplied = c.outreachStatus === 'Replied';
              const isHandled = c.outreachStatus === 'Handled';
              return `
              <tr style="${isReplied ? 'background: rgba(16, 185, 129, 0.04);' : isHandled ? 'opacity: 0.8;' : ''}">
                <td style="padding-left:24px; vertical-align:middle;">
                  <div style="font-weight: 700; font-size:14px; color: ${isReplied ? 'var(--success)' : 'var(--text-main)'};">${escapeHtml(c.name)}</div>
                  <div style="font-size: 12px; color: var(--text-muted); font-weight: 500;">${escapeHtml(c.organization || '')} • ${escapeHtml(c.email || c.whatsapp)}</div>
                </td>
                <td style="vertical-align:middle;"><span class="chip" style="font-size:10px;">${escapeHtml(c.category)}</span></td>
                <td style="color: var(--text-muted); font-size: 13px; font-weight:500; vertical-align:middle;">
                  ${c.aiOutreach ? 'Personalized Send' : 'Idle in Queue'}
                </td>
                <td style="vertical-align:middle;">
                  <span class="chip ${isReplied ? 'success' : isHandled ? 'info' : c.outreachStatus === 'Delivered' ? 'brand' : c.outreachStatus === 'Sent' ? 'info' : ''}" style="font-size: 10px; font-weight:700;">
                    ${escapeHtml(c.outreachStatus)}
                  </span>
                </td>
                <td style="text-align:right; padding-right:24px; vertical-align:middle;">
                  ${isReplied || isHandled
                    ? `<button class="btn success-btn" style="padding:5px 14px; font-size:12px; font-weight:600; ${isHandled ? 'background:#64748b; border-color:#64748b;' : ''}" onclick="takeoverInbox('${c.id}')">${isHandled ? 'View log' : 'Takeover'}</button>`
                    : `<button class="btn" style="padding:5px 14px; font-size:12px; font-weight:600; opacity:0.4; cursor:not-allowed;" disabled>Autopilot</button>`
                  }
                </td>
              </tr>
            `}).join('')}
            ${filtered.length === 0 ? `<tr><td colspan="5" style="text-align:center; padding: 40px; color: var(--text-muted); font-weight:500;">No leads found in this list.</td></tr>` : ''}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// 4. TEMPLATES - Approval Hub
function renderTemplates() {
  return `
    <div style="margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center;">
      <div style="color:var(--text-muted); font-size:14px; font-weight:500;">Verify layout renders, review copy, and click approve to publish templates for AI automated outreach.</div>
      <button class="btn primary-btn" data-modal="template" data-mode="add">${icon('plus')} Add Custom Template</button>
    </div>
    <div class="dashboard-grid">
      ${state.data.templates.map(t => {
        const isApproved = t.status === 'Approved';
        const isWhatsApp = t.type === 'WhatsApp';
        
        let previewHtml = '';
        if (isWhatsApp) {
          previewHtml = `
            <!-- WhatsApp Preview Phone Viewport -->
            <div style="flex:1; margin-bottom: 16px; border: 1px solid var(--border-light); background: #efeae2; border-radius: var(--radius-md); padding: 12px; overflow:hidden; position:relative; max-height: 200px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
              <!-- Chat Header -->
              <div style="display:flex; align-items:center; gap:8px; background:#075e54; color:#fff; padding:8px 12px; margin:-12px -12px 10px; font-size:11px; font-weight:600;">
                <div style="width:22px; height:22px; border-radius:50%; background:#fff; color:#075e54; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:10px;">XO</div>
                <div>
                  <div style="font-size:12px;">XOXI Outreach Agent</div>
                  <div style="font-size:8px; font-weight:normal; opacity:0.85;">AI Autopilot System</div>
                </div>
              </div>
              <!-- Chat Bubble -->
              <div style="background:#ffffff; border-radius:8px 8px 8px 0; padding:10px; font-size:11px; color:#303030; max-width:85%; line-height:1.4; box-shadow:0 1px 1px rgba(0,0,0,0.1); position:relative;">
                ${escapeHtml(t.body).substring(0, 160).replace(/\n/g, '<br/>')}...
                <div style="text-align:right; font-size:8px; color:#888; margin-top:4px;">11:00 AM</div>
              </div>
            </div>
          `;
        } else {
          previewHtml = `
            <!-- Email Preview Viewport -->
            <div style="flex:1; margin-bottom: 16px; border: 1px solid var(--border-light); background: #ffffff; border-radius: var(--radius-md); padding: 12px; overflow:hidden; position:relative; max-height: 200px; font-family: Inter, sans-serif;">
              <!-- Email Header -->
              <div style="border-bottom:1px solid var(--border-light); padding-bottom:8px; margin-bottom:10px; font-size:11px; color:var(--text-muted); display:flex; flex-direction:column; gap:3px;">
                <div><span style="font-weight:600; color:var(--text-main);">From:</span> outreach@xoxi.me</div>
                <div><span style="font-weight:600; color:var(--text-main);">To:</span> lead@domain.com</div>
                <div><span style="font-weight:600; color:var(--text-main);">Subject:</span> ${escapeHtml(t.subject || 'Invitation')}</div>
              </div>
              <!-- Email Body -->
              <div style="font-size:11.5px; color:var(--text-main); line-height:1.5;">
                ${escapeHtml(t.body).substring(0, 200).replace(/\n/g, '<br/>')}...
              </div>
            </div>
          `;
        }

        return `
        <div class="panel-card" style="display:flex; flex-direction:column;">
          <div class="panel-header" style="margin-bottom: 12px;">
            <div class="panel-title" style="font-weight: 700;">${escapeHtml(t.name)}</div>
            <span class="chip ${isWhatsApp ? 'success' : 'brand'}" style="font-size:10px;">${escapeHtml(t.type)}</span>
          </div>
          <div style="font-size: 12px; font-weight:600; color: var(--text-muted); margin-bottom: 14px;">Target Audience: <span class="chip info" style="font-size:10px; font-weight:700; padding:2px 8px;">${escapeHtml(t.audience || 'All')}</span></div>
          
          ${previewHtml}
          
          <div style="display:flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border-light); padding-top: 16px; margin-top: auto;">
            <div>
              <span class="chip ${isApproved ? 'success' : 'warning'}" style="font-size: 10px; font-weight:700;">${isApproved ? 'Approved for Sending' : 'Awaiting Review'}</span>
            </div>
            <div style="display:flex; gap:8px;">
              ${!isApproved ? `<button class="btn success-btn" style="padding: 6px 12px; font-size:12px; font-weight:600;" onclick="approveTemplate('${t.id}')">Approve</button>` : ''}
              <button class="icon-btn" style="width:32px; height:32px; border-radius: var(--radius-sm);" data-modal="template" data-mode="edit" data-id="${t.id}" title="Edit HTML Template">${icon('edit')}</button>
            </div>
          </div>
        </div>
      `}).join('')}
    </div>
  `;
}

// 4.1 COPILOT Chat
function renderCopilot() {
  const mainAi = state.session?.mainAiProvider || 'claude';
  const providerName = mainAi.charAt(0).toUpperCase() + mainAi.slice(1);
  const isConnected = state.session?.allCreds?.[mainAi] || false;

  const historyHtml = state.chatHistory.map(msg => {
    const isUser = msg.role === 'user';
    return `
      <div style="display:flex; justify-content: ${isUser ? 'flex-end' : 'flex-start'}; margin-bottom: 20px;">
        <div style="max-width: 80%; display:flex; gap:12px; flex-direction: ${isUser ? 'row-reverse' : 'row'};">
          <div style="width:36px; height:36px; border-radius:50%; background: ${isUser ? 'var(--text-main)' : 'var(--brand)'}; color:#ffffff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:12px; box-shadow:var(--shadow-sm); flex-shrink:0;">
            ${isUser ? 'U' : 'AI'}
          </div>
          <div>
            <div style="font-size:11px; color:var(--text-muted); font-weight:600; text-align: ${isUser ? 'right' : 'left'}; margin-bottom:4px;">
              ${isUser ? 'You (Operator)' : `XOXI Copilot · ${escapeHtml(providerName)}`}
            </div>
            <div style="background: ${isUser ? '#0f172a' : '#ffffff'}; color: ${isUser ? '#ffffff' : 'var(--text-main)'}; border: ${isUser ? 'none' : '1px solid var(--border-light)'}; padding: 12px 16px; border-radius: ${isUser ? '16px 16px 0 16px' : '16px 16px 16px 0'}; font-size:13.5px; line-height:1.5; box-shadow: ${isUser ? 'var(--shadow-md)' : 'var(--shadow-sm)'};">
              ${escapeHtml(msg.text).replace(/\\n/g, '<br/>')}
              
              <!-- Executed Skills Outline box -->
              ${msg.actions && msg.actions.length > 0 ? `
                <div style="margin-top:12px; padding-top:10px; border-top:1px dashed ${isUser ? 'rgba(255,255,255,0.2)' : 'var(--border-light)'}; font-size:11.5px;">
                  <strong style="color:${isUser ? '#34d399' : 'var(--success)'}; font-weight:700; display:block; margin-bottom:6px;">✓ Platform Actions Executed:</strong>
                  <div style="display:flex; flex-direction:column; gap:4px;">
                    ${msg.actions.map(act => `
                      <div style="display:flex; align-items:center; gap:6px;">
                        <span style="font-size:10px; background:rgba(16,185,129,0.08); color:var(--success); padding:1px 6px; border-radius:4px; font-family:monospace; font-weight:700;">${escapeHtml(act.skill)}</span>
                        <span style="color:${isUser ? '#e2e8f0' : 'var(--text-main)'};">${escapeHtml(act.detail)}</span>
                      </div>
                    `).join('')}
                  </div>
                </div>
              ` : ''}
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="panel-card full-width" style="height: calc(100vh - 160px); display: flex; flex-direction: column; padding: 0; overflow:hidden;">
      <div class="panel-header" style="padding: 20px 24px; border-bottom: 1px solid var(--border-light); margin-bottom: 0; display:flex; justify-content:space-between; align-items:center;">
        <div class="panel-title" style="font-size: 16px; display:flex; align-items:center; gap:8px;">
          ${icon('activity')} AI Agent Copilot Console
        </div>
        <div style="display:flex; align-items:center; gap:16px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:11.5px; font-weight:600; color:var(--text-muted);">Main AI:</span>
            <select id="main-ai-selector" onchange="window.changeMainAi(this.value)" class="input" style="height:32px; padding:0 24px 0 8px; font-size:12px; width:120px; margin:0; font-weight:600; border-radius:var(--radius-md); background-position: right 6px center;">
              <option value="claude" ${mainAi === 'claude' ? 'selected' : ''}>Claude</option>
              <option value="gemini" ${mainAi === 'gemini' ? 'selected' : ''}>Gemini</option>
              <option value="openai" ${mainAi === 'openai' ? 'selected' : ''}>ChatGPT</option>
            </select>
          </div>
          <div class="provider-status-badge ${isConnected ? '' : 'info'}" style="${isConnected ? '' : 'background:var(--bg-light); border-color:var(--border-light); color:var(--text-muted);'}">
            <div class="provider-dot" style="${isConnected ? '' : 'background:var(--text-muted);'}"></div>
            Active: ${escapeHtml(providerName)}
          </div>
        </div>
      </div>

      <!-- Chat Messages Scroll Area -->
      <div id="chat-messages" style="flex:1; padding:24px; overflow-y:auto; background:#f8fafc;">
        ${historyHtml}
        
        <!-- Loading typing indicator -->
        ${state.chatLoading ? `
          <div style="display:flex; justify-content: flex-start; margin-bottom: 20px;">
            <div style="max-width: 80%; display:flex; gap:12px;">
              <div style="width:36px; height:36px; border-radius:50%; background:var(--brand); color:#ffffff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:12px; flex-shrink:0;">
                AI
              </div>
              <div>
                <div style="font-size:11px; color:var(--text-muted); font-weight:600; margin-bottom:4px;">XOXI Copilot · ${escapeHtml(providerName)}</div>
                <div style="background: #ffffff; border: 1px solid var(--border-light); padding: 12px 16px; border-radius: 16px 16px 16px 0; font-size:13px; color:var(--text-muted); box-shadow:var(--shadow-sm); display:flex; align-items:center; gap:8px;">
                  <span style="font-weight:600;">Analyzing & executing skills...</span>
                  <div style="display:flex; gap:3px;">
                    <span style="width:4px; height:4px; background:var(--brand); border-radius:50%; display:inline-block; animation: chatDot 1.4s infinite;"></span>
                    <span style="width:4px; height:4px; background:var(--brand); border-radius:50%; display:inline-block; animation: chatDot 1.4s infinite 0.2s;"></span>
                    <span style="width:4px; height:4px; background:var(--brand); border-radius:50%; display:inline-block; animation: chatDot 1.4s infinite 0.4s;"></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Chat Bottom Input Bar -->
      <div style="padding: 16px 24px; background:#ffffff; border-top:1px solid var(--border-light);">
        <div class="chat-quick-actions">
          <button class="quick-chip" onclick="window.insertQuickCommand('Research 5 business leads in London')">🔍 Research Leads</button>
          <button class="quick-chip" onclick="window.insertQuickCommand('Start the Business outreach campaign')">⚡ Start Campaign</button>
          <button class="quick-chip" onclick="window.insertQuickCommand('Show me analytics and reply rates')">📊 View Stats</button>
          <button class="quick-chip" onclick="window.insertQuickCommand('Create a WhatsApp template for institutions')">✏️ Create Template</button>
          <button class="quick-chip" onclick="window.insertQuickCommand('Show platform state overview')">📋 Platform State</button>
        </div>
        <form id="copilot-chat-form" style="display:flex; gap:12px;">
          <input type="text" name="messageText" class="input" style="height:46px; font-size:13.5px;" placeholder="Chat with your AI agent — e.g. 'Delete all contacts with score below 50'..." required autocomplete="off" ${state.chatLoading ? 'disabled' : ''}>
          <button type="submit" class="btn primary-btn" style="height:46px; padding:0 24px; font-weight:600;" ${state.chatLoading ? 'disabled' : ''}>Send</button>
        </form>
      </div>
    </div>
    
    <style>
      @keyframes chatDot {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(-4px); }
      }
    </style>
  `;
}

// 5. SETTINGS
function renderSettings() {
  const isGoogleConnected = Boolean(state.session?.allCreds?.gemini);
  const isOpenAiConnected = Boolean(state.session?.allCreds?.openai);
  const isClaudeConnected = Boolean(state.session?.allCreds?.claude);
  
  const connectedProviders = [];
  if (isGoogleConnected) connectedProviders.push("Gemini");
  if (isOpenAiConnected) connectedProviders.push("ChatGPT");
  if (isClaudeConnected) connectedProviders.push("Claude");
  const displayStatus = connectedProviders.length > 0 ? connectedProviders.join(", ") : null;
  const mainAi = state.session?.mainAiProvider || 'claude';

  return `
    <!-- XoxiClaw Agent (Gateway Brain) — live ~/.xoxiclaw/xoxiclaw.json control -->
    <div class="panel-card full-width" style="margin-bottom: 24px; border: 1px solid var(--border-light);">
      <div class="panel-header">
        <div class="panel-title" style="display:flex; align-items:center; gap:8px;">
          ${icon('zap')} XoxiClaw Agent — Brain & Channels
        </div>
        <button class="btn" onclick="window.restartGateway()" style="font-size:12px;">↻ Restart Gateway to Apply</button>
      </div>
      <div style="color:var(--text-muted); font-size:12.5px; margin-bottom:16px; font-weight:500; line-height:1.5;">
        Configure the core <strong>XoxiClaw agent</strong> that runs the gateway — its AI model and the messaging channels it connects to. Changes write to <code>~/.xoxiclaw/xoxiclaw.json</code> and apply after a gateway restart.
      </div>
      <div id="agent-config-root" style="font-size:13px; color:var(--text-muted);">Loading agent configuration…</div>
    </div>

    <!-- Secrets & APIs — manage all keys from one place (writes to .env) -->
    <div class="panel-card full-width" style="margin-bottom: 24px; border: 1px solid var(--border-light);">
      <div class="panel-header">
        <div class="panel-title" style="display:flex; align-items:center; gap:8px;">
          ${icon('key')} Secrets & APIs
        </div>
      </div>
      <div style="color:var(--text-muted); font-size:12.5px; margin-bottom:16px; font-weight:500; line-height:1.5;">
        All API keys the hub uses — AI providers, lead sourcing, email, WhatsApp, Telegram. Saved to <code>.env</code> (git-ignored). Keys feed both the XoxiClaw agent and lead/outreach tools; the agent auto-uses whatever is set. Restart the gateway after changes.
      </div>
      <div id="secrets-root" style="font-size:13px; color:var(--text-muted);">Loading secrets…</div>
    </div>

    <!-- Cooperative AI Orchestration -->
    <div class="panel-card full-width" style="margin-bottom: 24px; border: 1px solid var(--border-light); background: linear-gradient(135deg, rgba(99,102,241,0.02) 0%, rgba(168,85,247,0.02) 100%);">
      <div class="panel-header">
        <div class="panel-title" style="display:flex; align-items:center; gap:8px;">
          ${icon('sliders')} Cooperative Multi-Agent Orchestration
        </div>
      </div>
      <div style="color:var(--text-muted); font-size:12.5px; margin-bottom:16px; font-weight:500; line-height:1.5;">
        Configure the cooperative multi-agent workflow. Select your <strong>Main AI Manager</strong> (orchestrator), which will direct the other AIs to run search and copywriting tasks.
      </div>
      
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap:20px; align-items:center;">
        <div>
          <label class="form-label" style="font-weight:700;">Main AI Manager / Orchestrator</label>
          <select id="settings-main-ai-selector" onchange="window.changeMainAi(this.value)" class="input" style="font-weight:600;">
            <option value="claude" ${mainAi === 'claude' ? 'selected' : ''}>Anthropic Claude (Strategy & Reasoning)</option>
            <option value="gemini" ${mainAi === 'gemini' ? 'selected' : ''}>Google Gemini (Research & Fast Actions)</option>
            <option value="openai" ${mainAi === 'openai' ? 'selected' : ''}>ChatGPT / OpenAI (Outreach & Copywriting)</option>
          </select>
        </div>
        
        <div style="background:#ffffff; border:1px dashed var(--border-light); padding:12px; border-radius:var(--radius-md); font-size:12px; line-height:1.5;">
          <strong style="color:var(--brand); display:block; margin-bottom:4px;">Connected Agent Roles:</strong>
          <ul style="margin:0; padding-left:16px; color:var(--text-muted); display:flex; flex-direction:column; gap:2px;">
            <li><strong>Gemini:</strong> Scrapes & researches new leads (Search Desk).</li>
            <li><strong>OpenAI:</strong> Drafts, personalizes and simulates outreach (Copy Studio).</li>
            <li><strong>Claude:</strong> Coordinates plans and executes database actions.</li>
          </ul>
        </div>
      </div>
    </div>

    <!-- Connected Subscription Accounts (OAuth) -->
    <div class="panel-card full-width" style="margin-bottom: 24px;">
      <div class="panel-header" style="display:flex; justify-content:space-between; align-items:center;">
        <div class="panel-title" style="display:flex; align-items:center; gap:8px;">
          ${icon('key')} Connect AI Subscription Accounts
        </div>
        ${displayStatus ? `
          <div class="provider-status-badge">
            <div class="provider-dot"></div>
            Connected: ${escapeHtml(displayStatus)}
          </div>
        ` : `
          <div class="provider-status-badge info" style="background:var(--bg-light); border-color:var(--border-light); color:var(--text-muted);">
            <div class="provider-dot" style="background:var(--text-muted);"></div>
            No subscription connected
          </div>
        `}
      </div>
      <div style="color:var(--text-muted); font-size:12.5px; margin-bottom:20px; font-weight:500; line-height:1.5;">
        XoxiClaw is powered by the XoxiClaw AI Gateway. When the gateway is running, all AI calls are routed through it automatically — no per-token API charges or key management required. API keys below are optional fallbacks.
      </div>
      
      <div class="subscription-providers-grid" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap:16px; margin-bottom:16px;">
        <!-- Google Gemini Provider -->
        <div class="provider-card ${isGoogleConnected ? 'active' : ''}" style="border:1px solid var(--border-light); border-radius:var(--radius-lg); padding:16px; display:flex; justify-content:space-between; align-items:center; background:${isGoogleConnected ? 'rgba(66,133,244,0.04)' : '#ffffff'}; border-color:${isGoogleConnected ? 'rgba(66,133,244,0.3)' : 'var(--border-light)'};">
          <div style="display:flex; align-items:center; gap:12px;">
            <div class="provider-logo" style="width:36px; height:36px; display:flex; align-items:center; justify-content:center; background:#f8fafc; border-radius:50%; box-shadow:var(--shadow-sm);">${icon('google')}</div>
            <div>
              <h4 style="margin:0 0 2px; font-weight:700; color:var(--text-main); font-size:13.5px;">Google Gemini</h4>
              <p style="margin:0; font-size:11px; color:var(--text-muted); font-weight:500;">OAuth subscription login</p>
            </div>
          </div>
          ${isGoogleConnected ? `
            <button class="btn warning-btn" onclick="window.disconnectProvider('gemini')" style="padding:6px 12px; font-size:11.5px; font-weight:600;">Disconnect</button>
          ` : `
            <button class="btn primary-btn" onclick="window.connectProvider('gemini')" style="padding:6px 12px; font-size:11.5px; font-weight:600;">Connect</button>
          `}
        </div>

        <!-- ChatGPT / OpenAI Provider -->
        <div class="provider-card ${isOpenAiConnected ? 'active' : ''}" style="border:1px solid var(--border-light); border-radius:var(--radius-lg); padding:16px; display:flex; justify-content:space-between; align-items:center; background:${isOpenAiConnected ? 'rgba(15,23,42,0.04)' : '#ffffff'}; border-color:${isOpenAiConnected ? 'rgba(15,23,42,0.3)' : 'var(--border-light)'};">
          <div style="display:flex; align-items:center; gap:12px;">
            <div class="provider-logo" style="width:36px; height:36px; display:flex; align-items:center; justify-content:center; background:#f8fafc; border-radius:50%; box-shadow:var(--shadow-sm);">${icon('openai')}</div>
            <div>
              <h4 style="margin:0 0 2px; font-weight:700; color:var(--text-main); font-size:13.5px;">ChatGPT / OpenAI</h4>
              <p style="margin:0; font-size:11px; color:var(--text-muted); font-weight:500;">Codex Device code login</p>
            </div>
          </div>
          ${isOpenAiConnected ? `
            <button class="btn warning-btn" onclick="window.disconnectProvider('openai')" style="padding:6px 12px; font-size:11.5px; font-weight:600;">Disconnect</button>
          ` : `
            <button class="btn primary-btn" onclick="window.connectProvider('openai')" style="padding:6px 12px; font-size:11.5px; font-weight:600;">Connect</button>
          `}
        </div>

        <!-- Anthropic Claude Provider -->
        <div class="provider-card ${isClaudeConnected ? 'active' : ''}" style="border:1px solid var(--border-light); border-radius:var(--radius-lg); padding:16px; display:flex; justify-content:space-between; align-items:center; background:${isClaudeConnected ? 'rgba(204,120,92,0.04)' : '#ffffff'}; border-color:${isClaudeConnected ? 'rgba(204,120,92,0.3)' : 'var(--border-light)'};">
          <div style="display:flex; align-items:center; gap:12px;">
            <div class="provider-logo" style="width:36px; height:36px; display:flex; align-items:center; justify-content:center; background:#f8fafc; border-radius:50%; box-shadow:var(--shadow-sm);">${icon('claude')}</div>
            <div>
              <h4 style="margin:0 0 2px; font-weight:700; color:var(--text-main); font-size:13.5px;">Anthropic Claude</h4>
              <p style="margin:0; font-size:11px; color:var(--text-muted); font-weight:500;">Claude CLI token reuse</p>
            </div>
          </div>
          ${isClaudeConnected ? `
            <button class="btn warning-btn" onclick="window.disconnectProvider('claude')" style="padding:6px 12px; font-size:11.5px; font-weight:600;">Disconnect</button>
          ` : `
            <button class="btn primary-btn" onclick="window.connectProvider('claude')" style="padding:6px 12px; font-size:11.5px; font-weight:600;">Connect</button>
          `}
        </div>
      </div>

      <div id="device-code-container" style="max-width: 480px; margin: 0 auto;"></div>

      <!-- Or connect via API Key -->
      <div style="margin-top: 20px; border-top: 1px solid var(--border-light); padding-top: 16px;">
        <div style="font-weight:700; color:var(--text-main); font-size:12.5px; margin-bottom:8px; display:flex; align-items:center; gap:6px;">
          ${icon('key')} Or Connect via Developer API Key (Alternative)
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:12px; align-items:center;">
          <select id="manual-key-provider" class="input" style="width:150px; font-weight:600; padding:6px 10px; font-size:12px; height: 34px;">
            <option value="gemini">Google Gemini</option>
            <option value="openai">OpenAI / ChatGPT</option>
            <option value="claude">Anthropic Claude</option>
          </select>
          <input type="password" id="manual-key-input" placeholder="Paste your API Key here (e.g. sk-...)" class="input" style="flex:1; min-width:200px; padding:6px 12px; font-size:12px; font-family:monospace; height: 34px;">
          <button class="btn primary-btn" onclick="window.saveManualKey()" style="padding:6px 16px; font-size:12px; font-weight:600; height: 34px;">Save Key</button>
        </div>
      </div>
    </div>

    <div class="settings-grid">
      <!-- Gemini Integration Config -->
      <div class="panel-card">
        <div class="panel-header"><div class="panel-title">Gemini AI Integration</div></div>
        <form data-action="save-settings" data-section="gemini">
          <div style="color:var(--text-muted); font-size:12px; margin-bottom:16px; font-weight:500;">
            Manage model options for your connected Google Gemini subscription account.
          </div>
          <div style="margin-bottom: 16px;">
            <label class="form-label">Connection Status</label>
            <div style="font-size:13px; font-weight:600; color:var(--text-main); padding:8px 12px; background:#f8fafc; border-radius:var(--radius-md); border:1px solid var(--border-light);">
              ${state.session && (state.session.provider === 'gemini' || state.session.admin?.provider === 'gemini') ? `Connected via ${state.session.connectionSource || 'Google OAuth'} ✓` : 'Not Connected'}
            </div>
          </div>
          <div style="margin-bottom: 16px;">
            <label class="form-label">Active Gemini Model</label>
            <select name="model" class="input">
              <option value="gemini-2.5-flash" ${state.data.settings.gemini?.model === 'gemini-2.5-flash' ? 'selected' : ''}>gemini-2.5-flash (Fast & Recommended)</option>
              <option value="gemini-1.5-pro" ${state.data.settings.gemini?.model === 'gemini-1.5-pro' ? 'selected' : ''}>gemini-1.5-pro (High intelligence)</option>
              <option value="gemini-1.5-flash" ${state.data.settings.gemini?.model === 'gemini-1.5-flash' ? 'selected' : ''}>gemini-1.5-flash</option>
            </select>
          </div>
          <button type="submit" class="btn primary-btn" style="width:100%; font-weight:600;">Save Gemini Config</button>
        </form>
      </div>

      <div class="panel-card">
        <div class="panel-header"><div class="panel-title">Google Workspace Automation</div></div>
        <form data-action="save-settings" data-section="googleWorkspace">
          <div style="color:var(--text-muted); font-size:12px; margin-bottom:16px; font-weight:500;">This authorizes the AI to use your official XOXI Google Workspace mail format for automated sending.</div>
          <div style="margin-bottom: 16px;"><label class="form-label">Authorized Promotion Email</label><input type="email" name="promotionEmail" class="input" value="${escapeHtml(state.data.settings.googleWorkspace.promotionEmail)}"></div>
          <div style="margin-bottom: 16px;"><label class="form-label">Max Daily limit</label><input type="number" name="dailyLimit" class="input" value="${state.data.settings.googleWorkspace.dailyLimit}"></div>
          <button type="submit" class="btn primary-btn" style="width:100%; font-weight:600;">Save Google Config</button>
        </form>
      </div>

      <div class="panel-card">
        <div class="panel-header"><div class="panel-title">WhatsApp Business API</div></div>
        <form data-action="save-settings" data-section="whatsappApi">
          <div style="color:var(--text-muted); font-size:12px; margin-bottom:16px; font-weight:500;">Links the official WhatsApp number for the AI to send designed rich-media messages.</div>
          <div style="margin-bottom: 16px;"><label class="form-label">Linked Number</label><input type="text" name="businessNumber" class="input" value="${escapeHtml(state.data.settings.whatsappApi.businessNumber)}"></div>
          <div style="margin-bottom: 16px;"><label class="form-label">API Provider</label><input type="text" name="provider" class="input" value="${escapeHtml(state.data.settings.whatsappApi.provider)}"></div>
          <button type="submit" class="btn primary-btn" style="width:100%; font-weight:600;">Save WhatsApp Config</button>
        </form>
      </div>
    </div>
  `;
}

// ================= MODALS & FORMS ================= //

function renderModal() {
  if (!state.modal) return '';
  const { type, mode, id, data } = state.modal;
  
  if (type === 'takeover') {
    const contact = state.data.contacts.find(c => c.id === id);
    const history = contact.aiOutreach || {};
    return `
      <div class="modal-backdrop active" data-action="close-modal-bg">
        <div class="modal-window" style="max-width: 600px;">
          <div class="modal-header" style="background: rgba(16, 185, 129, 0.04);">
            <div class="modal-title" style="color: var(--success); display:flex; align-items:center; gap:8px;">
              <span style="width:8px; height:8px; border-radius:50%; background:var(--success); display:inline-block; animation: pulse 2s infinite;"></span>
              Takeover Console: ${escapeHtml(contact.name)}
            </div>
            <button class="icon-btn" data-action="close-modal" style="border:none; background:transparent;">${icon('close')}</button>
          </div>
          <div class="modal-body" style="padding:24px; display:flex; flex-direction:column; gap:16px;">
            <div style="font-size:12px; color:var(--text-muted);">Contact Details: <strong>${escapeHtml(contact.organization || '')}</strong> (${escapeHtml(contact.email || contact.whatsapp)})</div>
            
            <div style="border:1px solid var(--border-light); border-radius:var(--radius-lg); background:#f8fafc; padding:16px; display:flex; flex-direction:column; gap:14px; max-height:280px; overflow-y:auto;">
              <!-- Outbound message -->
              <div style="align-self:flex-end; background:var(--brand); color:#ffffff; padding:10px 14px; border-radius:12px 12px 0 12px; font-size:12px; max-width:80%; line-height:1.4; filter: drop-shadow(0px 2px 4px rgba(255,78,32,0.15));">
                <div style="font-weight:700; margin-bottom:4px; font-size:10px; color:rgba(255,255,255,0.8);">AI Agent (Outbound)</div>
                ${escapeHtml(history.personalizedMessage || 'Initial outreach invitation sent.').replace(/\n/g, '<br/>')}
              </div>
              
              <!-- Inbound Reply -->
              ${history.replyMessage ? `
                <div style="align-self:flex-start; background:#ffffff; border:1px solid var(--border-light); color:var(--text-main); padding:10px 14px; border-radius:12px 12px 12px 0; font-size:12px; max-width:80%; line-height:1.4; box-shadow:var(--shadow-sm);">
                  <div style="font-weight:700; margin-bottom:4px; font-size:10px; color:var(--success);">${escapeHtml(contact.name)} (Lead Reply)</div>
                  ${escapeHtml(history.replyMessage).replace(/\n/g, '<br/>')}
                  <div style="text-align:right; font-size:9px; color:var(--text-muted); margin-top:4px;">${escapeHtml(history.replyTime || 'Just now')}</div>
                </div>
              ` : ''}

              <!-- If there is a manual human response -->
              ${contact.humanResponse ? `
                <div style="align-self:flex-end; background:#0f172a; color:#ffffff; padding:10px 14px; border-radius:12px 12px 0 12px; font-size:12px; max-width:80%; line-height:1.4;">
                  <div style="font-weight:700; margin-bottom:4px; font-size:10px; color:#94a3b8;">You (Human Operator)</div>
                  ${escapeHtml(contact.humanResponse).replace(/\n/g, '<br/>')}
                  <div style="text-align:right; font-size:9px; color:#cbd5e1; margin-top:4px;">Just now (Handled)</div>
                </div>
              ` : ''}
            </div>
            
            <!-- Team reply input box -->
            ${!contact.humanResponse ? `
              <form id="takeover-reply-form" onsubmit="event.preventDefault(); window.sendHumanTakeoverResponse('${contact.id}', this.replyText.value)">
                <div style="display:flex; gap:10px; align-items:flex-end;">
                  <div style="flex:1;">
                    <label class="form-label">Type your human operator response</label>
                    <textarea name="replyText" class="input" style="height:60px; font-size:12px;" placeholder="e.g. Thanks for your interest! Let's get you set up. What is a good time for a call?" required></textarea>
                  </div>
                  <button type="submit" class="btn success-btn" style="padding:10px 16px; height:42px;">Send Response</button>
                </div>
              </form>
            ` : `
              <div class="chip success" style="justify-content:center; padding:8px; font-size:12px; font-weight:700; width:100%;">
                This ticket is marked as HANDLED. AI outreach is suspended.
              </div>
            `}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-action="close-modal">Close Console</button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'research') {
    return `
      <div class="modal-backdrop active" data-action="close-modal-bg">
        <div class="modal-window" style="max-width: 500px;">
          <div class="modal-header">
            <div class="modal-title">AI Lead Generation Scraper</div>
            <button class="icon-btn" data-action="close-modal" style="border:none; background:transparent;">${icon('close')}</button>
          </div>
          <form id="modal-form">
            <div class="modal-body">
              <div>
                <label class="form-label">Target Sector Query / Search Parameters</label>
                <input type="text" name="query" class="input" placeholder="e.g., Recruiting agencies in London" required>
              </div>
              <div>
                <label class="form-label">Target Audience List Category</label>
                <select name="category" class="input">
                  <option value="Business">Businesses</option>
                  <option value="Institution">Institutions</option>
                  <option value="User">Users</option>
                  <option value="Influencer">Influencers</option>
                </select>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn" data-action="close-modal">Cancel</button>
              <button type="submit" class="btn primary-btn">Generate Leads</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  const isEdit = mode === 'edit';
  const item = isEdit ? state.data[type + 's'].find(x => x.id === id) : {};

  let title = (isEdit ? "Edit " : "New ") + type.charAt(0).toUpperCase() + type.slice(1);
  let fields = '';

  if (type === 'template') {
    fields = `
      <div class="form-row">
        <div><label class="form-label">Template Name</label><input type="text" name="name" class="input" value="${escapeHtml(item.name)}" placeholder="e.g., Business Invite Template" required></div>
        <div>
          <label class="form-label">Format Channel</label>
          <select name="type" class="input">
            <option ${item.type==='Email'?'selected':''}>Email</option>
            <option ${item.type==='WhatsApp'?'selected':''}>WhatsApp</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div>
          <label class="form-label">Target Audience List</label>
          <select name="audience" class="input">
            <option ${item.audience==='Users'?'selected':''}>Users</option>
            <option ${item.audience==='Institutions'?'selected':''}>Institutions</option>
            <option ${item.audience==='Business'?'selected':''}>Business</option>
            <option ${item.audience==='Influencers'?'selected':''}>Influencers</option>
          </select>
        </div>
        <div>
          <label class="form-label">Initial Approval Status</label>
          <select name="status" class="input">
            <option ${item.status==='Needs Approval'?'selected':''}>Needs Approval</option>
            <option ${item.status==='Approved'?'selected':''}>Approved</option>
          </select>
        </div>
      </div>
      <div><label class="form-label">Subject Line (Email only)</label><input type="text" name="subject" class="input" value="${escapeHtml(item.subject)}" placeholder="e.g., Build your free verified portfolio on XOXI"></div>
      <div>
        <label class="form-label">Designed Template Body Content (Plain text or HTML)</label>
        <textarea name="body" class="input" style="height:180px; font-family:SFMono-Regular, Consolas, Monaco, monospace; font-size:12px;" required>${escapeHtml(item.body)}</textarea>
      </div>
    `;
  }

  return `
    <div class="modal-backdrop active" data-action="close-modal-bg">
      <div class="modal-window">
        <div class="modal-header">
          <div class="modal-title">${title}</div>
          <button class="icon-btn" data-action="close-modal" style="border:none; background:transparent;">${icon('close')}</button>
        </div>
        <form id="modal-form">
          <div class="modal-body">${fields}</div>
          <div class="modal-footer">
            <button type="button" class="btn" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn primary-btn">Save Template</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

// ================= CORE RENDERING & EVENTS ================= //

function renderContentArea() {
  const content = document.querySelector('.content-area');
  if (!content) return;
  
  if (state.view === 'dashboard') content.innerHTML = renderDashboard();
  else if (state.view === 'copilot') {
    content.innerHTML = renderCopilot();
    scrollToChatBottom();
  }
  else if (state.view === 'contacts') content.innerHTML = renderContacts();
  else if (state.view === 'campaigns') content.innerHTML = renderCampaigns();
  else if (state.view === 'templates') content.innerHTML = renderTemplates();
  else if (state.view === 'settings') {
    content.innerHTML = renderSettings();
    setTimeout(() => { window.loadAgentConfig?.(); window.loadSecrets?.(); }, 0);
  }

  const modalRoot = document.querySelector('#modal-root');
  if (modalRoot) modalRoot.innerHTML = renderModal();
}

function renderApp() {
  if (!state.session?.authenticated) {
    app.innerHTML = `
      <div class="login-wrapper">
        <div class="login-card">
          <div class="brand-logo" style="margin: 0 auto 24px; width: 48px; height: 48px; font-size: 20px;">XC</div>
          <h2 style="text-align: center; margin-bottom: 6px; font-weight:700; color:var(--text-main); letter-spacing:-0.03em;">XoxiClaw — Promotion Command</h2>
          <p style="text-align: center; color: var(--text-muted); margin-bottom: 32px; font-size: 13.5px; font-weight:500;">Sign in to your operator account</p>
          
          <form id="login-form">
            <div style="margin-bottom: 16px;">
              <label class="form-label">Email Address</label>
              <input type="email" name="email" class="input" value="admin@xoxi.me" required>
            </div>
            <div style="margin-bottom: 20px;">
              <label class="form-label">Security Password</label>
              <input type="password" name="password" class="input" value="xoxi-admin-2026" required>
            </div>
            <button type="submit" class="btn primary-btn" style="width: 100%; font-weight:600;">Access Command Center</button>
          </form>
        </div>
      </div>
    `;
    return;
  }

  app.innerHTML = `
    <div id="sidebar-root">${renderSidebar()}</div>
    <div class="main-wrapper">
      <div id="topbar-root">${renderTopbar()}</div>
      <div class="content-area"></div>
    </div>
    <div id="modal-root"></div>
  `;
  renderContentArea();
}

app.addEventListener("click", async (e) => {
  const navItem = e.target.closest("[data-nav]");
  if (navItem) {
    state.view = navItem.dataset.nav;
    window.location.hash = state.view;
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    navItem.classList.add('active');
    
    let breadcrumb = "Command Center / Overview";
    if (state.view === 'copilot') breadcrumb = "AI Copilot Chat / Console";
    else if (state.view === 'campaigns') breadcrumb = "Automated Outreach / Campaigns";
    else if (state.view === 'contacts') breadcrumb = "Outreach Data & Inbox / Tracker";
    else if (state.view === 'templates') breadcrumb = "Template Approvals / Editor";
    else if (state.view === 'settings') breadcrumb = "Integrations & AI / Settings";
    
    app.querySelector('.topbar-left h1').textContent = breadcrumb;
    renderContentArea();
    return;
  }
  
  const tabBtn = e.target.closest("[data-filter]");
  if (tabBtn) {
    state.filter = tabBtn.dataset.filter;
    renderContentArea();
    return;
  }

  const modalOpenBtn = e.target.closest("[data-modal]");
  if (modalOpenBtn) {
    state.modal = { type: modalOpenBtn.dataset.modal, mode: modalOpenBtn.dataset.mode, id: modalOpenBtn.dataset.id };
    renderContentArea();
    return;
  }

  const actionBtn = e.target.closest("[data-action]");
  if (actionBtn) {
    const action = actionBtn.dataset.action;
    
    if (action === "logout") {
      await api("/api/logout", { method: "POST" });
      state.session = null; state.data = null;
      renderApp();
    }
    
    if (action === "close-modal" || (action === "close-modal-bg" && e.target === actionBtn)) {
      state.modal = null;
      renderContentArea();
    }
    
    if (action === "delete") {
      if (confirm(`Remove this item?`)) {
        const type = actionBtn.dataset.type;
        const id = actionBtn.dataset.id;
        state.data[type] = state.data[type].filter(x => x.id !== id);
        await saveState(`Deleted ${type.slice(0,-1)}`);
        toast("Item removed");
      }
    }
  }
});

app.addEventListener("submit", async (e) => {
  e.preventDefault();
  
  if (e.target.id === "login-form") {
    const loginData = {
      email: e.target.email.value,
      password: e.target.password.value
    };
    
    try {
      toast("Authenticating...");
      state.session = await api("/api/login", { method: "POST", body: JSON.stringify(loginData) });
      state.data = await api("/api/state");
      renderApp();
      toast("Access Granted!");
    } catch (err) { 
      alert("Authentication failed: " + err.message); 
    }
  }
  
  if (e.target.id === "modal-form") {
    const fd = Object.fromEntries(new FormData(e.target));
    const { type, mode, id } = state.modal;
    
    if (type === 'research') {
      state.modal = null;
      toast("AI Research agent launched...");
      renderContentArea();
      try {
        const result = await api("/api/ai/research", {
          method: "POST",
          body: JSON.stringify(fd)
        });
        state.data = result.store;
        updateSidebarAndTopbar();
        renderContentArea();
        toast(`Success: scraped 5 new leads!`);
      } catch (err) {
        alert("AI Research failed: " + err.message);
      }
      return;
    }

    const arrayName = type + 's';
    
    if (mode === 'add') {
      state.data[arrayName].unshift({ id: uid(), ...fd });
    } else {
      const idx = state.data[arrayName].findIndex(x => x.id === id);
      if(idx > -1) state.data[arrayName][idx] = { ...state.data[arrayName][idx], ...fd };
    }
    
    state.modal = null;
    await saveState(`${mode === 'add' ? 'Added' : 'Edited'} ${type}`);
    toast("Saved successfully");
  }
  
  if (e.target.id === "copilot-chat-form") {
    const message = e.target.messageText.value;
    e.target.messageText.value = '';
    
    state.chatHistory.push({ role: 'user', text: message });
    state.chatLoading = true;
    renderContentArea();
    
    try {
      const response = await api("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          message: message,
          chatHistory: state.chatHistory.slice(0, -1)
        })
      });
      
      state.chatHistory.push({
        role: 'model',
        text: response.reply,
        actions: response.actions
      });
      
      state.data = response.store;
      updateSidebarAndTopbar();
    } catch (err) {
      state.chatHistory.push({
        role: 'model',
        text: "Error executing command: " + err.message,
        actions: []
      });
    } finally {
      state.chatLoading = false;
      renderContentArea();
    }
  }

  if (e.target.closest('[data-action="save-settings"]')) {
    const section = e.target.dataset.section;
    const fd = Object.fromEntries(new FormData(e.target));
    state.data.settings[section] = { ...state.data.settings[section], ...fd };
    await saveState("Updated configuration");
    toast("Config updated successfully");
  }
});

async function boot() {
  try {
    state.session = await api("/api/session");
    if (state.session.authenticated) {
      state.data = await api("/api/state");
      
      // Restore view from URL hash
      if (window.location.hash) {
        const hashView = window.location.hash.substring(1);
        if (navItems.some(item => item[0] === hashView)) {
          state.view = hashView;
        }
      }
      
      state.chatHistory[0].text = `Hello! I am XoxiClaw, your autonomous XOXI Promotion Copilot powered by the XoxiClaw AI Gateway. I can manage leads, campaigns, templates, and analytics. Just tell me what you need!`;
    }
    renderApp();
    
    // Check XoxiClaw gateway status (non-blocking)
    checkGatewayStatus();
  } catch (err) {
    app.innerHTML = `<div style="padding:40px; color:var(--danger)">Error loading platform: ${escapeHtml(err.message)}</div>`;
  }
}

async function checkGatewayStatus() {
  try {
    const dot = document.getElementById('gateway-dot');
    const label = document.getElementById('gateway-label');
    if (!dot || !label) return;
    
    const res = await fetch('/api/gateway/status');
    const data = await res.json();
    
    if (data.online) {
      dot.style.background = '#22c55e';
      label.textContent = 'XoxiClaw Connected';
      label.style.color = '#22c55e';
    } else {
      dot.style.background = '#f59e0b';
      label.textContent = 'Gateway Offline — Using Direct API';
      label.style.color = '#f59e0b';
    }
  } catch {
    const dot = document.getElementById('gateway-dot');
    const label = document.getElementById('gateway-label');
    if (dot) dot.style.background = '#666';
    if (label) { label.textContent = 'Gateway Status Unknown'; label.style.color = '#999'; }
  }
}

// Re-check gateway status every 30 seconds
setInterval(checkGatewayStatus, 30000);

boot();
