/* ============================================================================
 * app.js — application shell: sign-in bootstrap, role-aware navigation,
 * router with route guards, shared UI helpers (toast, modal, agent runner).
 * Views live in views-requester.js, views-buyer.js, views-admin.js.
 * ========================================================================== */
(function (global) {
  'use strict';
  const E = global.MockEntra, R = E.ROLE, Auth = global.Auth, Store = global.Store;
  const App = global.App = { views: {}, state: { roles: [] } };

  // ---------------------------------------------------------------- helpers
  const esc = App.esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  App.zar = (n) => (n == null || isNaN(n) ? '—' : 'R ' + Math.round(n).toLocaleString('en-ZA'));
  App.dt = (iso) => (iso ? new Date(iso).toLocaleString('en-ZA', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
  App.day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  App.$ = (sel, el = document) => el.querySelector(sel);
  App.$$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  App.has = (role) => App.state.roles.includes(role);
  App.go = (hash) => { if (location.hash === hash) App.route(); else location.hash = hash; };
  App.sleep = (ms) => new Promise(r => setTimeout(r, ms));

  App.STATUS_PILL = {
    'Draft': 'grey', 'Needs info': 'orange', 'Submitted': '', 'Sourcing': 'ai', 'RFQ issued': 'ai', 'Quotes received': 'ai',
    'Recommended': 'ok', 'In compliance review': 'warn', 'Approved (manual)': 'ok', 'Rejected': 'bad', 'Cancelled': 'grey'
  };
  App.statusPill = (s) => `<span class="pill ${App.STATUS_PILL[s] ?? ''}">${esc(s)}</span>`;
  App.TRACK = ['Submitted', 'Sourcing', 'RFQ issued', 'Quotes received', 'Recommended', 'In compliance review', 'Approved (manual)'];
  App.tracker = (status) => {
    let idx = App.TRACK.indexOf(status);
    if (status === 'Needs info' || status === 'Draft') idx = -1;
    return `<div class="tracker">${App.TRACK.map((s, i) => `<div class="st ${i < idx || status === 'Approved (manual)' ? 'done' : i === idx ? 'now' : ''}">${esc(s.replace(' (manual)', ''))}</div>`).join('')}</div>`;
  };
  App.catIcon = (k) => (global.MockData.CATEGORIES[k] || {}).icon || '📦';

  App.toast = (msg, kind) => {
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.textContent = msg;
    App.$('#toasts').appendChild(t);
    setTimeout(() => t.remove(), kind === 'err' ? 6500 : 3800);
  };

  App.modal = ({ title, body, actions = [], wide }) => {
    const root = App.$('#overlay-root');
    const el = document.createElement('div');
    el.className = 'overlay';
    el.innerHTML = `<div class="modal" style="${wide ? 'width:min(980px,100%)' : ''}"><div class="modal-head"><h2>${esc(title)}</h2><button class="btn sm" data-x>✕</button></div><div class="modal-body">${body}</div>
      ${actions.length ? `<div class="btn-row" style="justify-content:flex-end;margin-top:16px">${actions.map((a, i) => `<button class="btn ${a.cls || ''}" data-a="${i}">${esc(a.label)}</button>`).join('')}</div>` : ''}</div>`;
    const close = () => el.remove();
    el.addEventListener('click', (e) => { if (e.target === el || e.target.hasAttribute('data-x')) close(); });
    actions.forEach((a, i) => el.querySelector(`[data-a="${i}"]`).addEventListener('click', () => { if (a.onClick && a.onClick(el) === false) return; close(); }));
    root.appendChild(el);
    return { el, close };
  };

  /** Shows the agent "orchestration" console while an agent runs, streaming its trace. */
  App.runAgent = async (title, compute) => {
    const root = App.$('#overlay-root');
    const el = document.createElement('div');
    el.className = 'overlay';
    el.innerHTML = `<div class="modal agent-run"><div class="ai-head"><div class="spark">✦</div><div><b>${esc(title)}</b><br><small class="muted">Rule-based agent · <span class="sim">SIMULATED</span></small></div></div><div class="trace" id="agent-trace"><div class="dots">Working</div></div></div>`;
    root.appendChild(el);
    await App.sleep(350);
    let result, error;
    try { result = compute(); } catch (e) { error = e; }
    const tr = el.querySelector('#agent-trace');
    tr.innerHTML = '';
    const lines = error ? ['Error: ' + error.message] : (result && result.trace) || ['Done'];
    for (const line of lines) { const d = document.createElement('div'); d.textContent = line; tr.appendChild(d); await App.sleep(260); }
    await App.sleep(300);
    el.remove();
    if (error) { App.handleError(error); throw error; }
    return result;
  };

  // ------------------------------------------------------------ email hand-off
  // Opens the user's mail client with the message pre-filled. Nothing is sent
  // automatically — the user reviews and presses Send in Outlook.
  const MAIL_CLIENTS = { owa: 'Outlook on the web (Microsoft 365)', mailto: 'Outlook desktop / default mail app', outlookcom: 'Outlook.com (personal)', gmail: 'Gmail' };
  App.mailClient = () => { try { return localStorage.getItem('dss.mailClient') || 'owa'; } catch (e) { return 'owa'; } };
  App.mailPicker = () => `<select class="mail-client" title="Which email app to open" style="width:auto;margin:0">${Object.entries(MAIL_CLIENTS).map(([k, l]) => `<option value="${k}" ${k === App.mailClient() ? 'selected' : ''}>✉ ${esc(l)}</option>`).join('')}</select>`;
  document.addEventListener('change', (e) => { if (e.target.classList && e.target.classList.contains('mail-client')) { try { localStorage.setItem('dss.mailClient', e.target.value); } catch (x) { /* ignore */ } App.$$('.mail-client').forEach(s => { s.value = e.target.value; }); } });

  App.copyText = (text) => {
    try { if (navigator.clipboard && global.isSecureContext) { navigator.clipboard.writeText(text).catch(() => App.copyTextFallback(text)); return true; } } catch (e) { /* fall through */ }
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
  };

  App.copyTextFallback = (text) => { try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; } };

  App.buildEmailUrl = ({ to = [], cc = [], bcc = [], subject = '', body = '' }, client) => {
    const enc = encodeURIComponent;
    const qs = (pairs) => pairs.filter(([, v]) => v).map(([k, v]) => `${k}=${enc(v)}`).join('&');
    client = client || App.mailClient();
    if (client === 'owa' || client === 'outlookcom') {
      const base = client === 'owa' ? 'https://outlook.office.com/mail/deeplink/compose?' : 'https://outlook.live.com/mail/0/deeplink/compose?';
      return { url: base + qs([['to', to.join(';')], ['cc', cc.join(';')], ['bcc', bcc.join(';')], ['subject', subject], ['body', body]]), truncated: false };
    }
    if (client === 'gmail') return { url: 'https://mail.google.com/mail/?view=cm&fs=1&' + qs([['to', to.join(',')], ['cc', cc.join(',')], ['bcc', bcc.join(',')], ['su', subject], ['body', body]]), truncated: false };
    // mailto: some desktop clients cap the URL length (~2 000 chars) — trim and rely on the clipboard copy
    let b = body, truncated = false;
    const make = () => 'mailto:' + to.map(enc).join(',') + '?' + qs([['cc', cc.join(',')], ['bcc', bcc.join(',')], ['subject', subject], ['body', b]]);
    let url = make();
    if (url.length > 1900) { truncated = true; while (url.length > 1850 && b.length > 200) { b = b.slice(0, Math.floor(b.length * 0.85)); url = make(); } b += '\n\n[…full text was copied to your clipboard — paste it here (Ctrl+V)]'; url = make(); }
    return { url, truncated };
  };

  App.openEmail = (msg) => {
    const client = App.mailClient();
    const { url, truncated } = App.buildEmailUrl(msg, client);
    const copied = App.copyText(`Subject: ${msg.subject}\n\n${msg.body}`);
    App.lastEmail = { client, url, msg };
    if (client === 'mailto') { const a = document.createElement('a'); a.href = url; a.click(); }
    else global.open(url, '_blank', 'noopener');
    App.toast(`Opening ${MAIL_CLIENTS[client]} with the email pre-filled — review and press Send.${truncated ? ' Long text was trimmed; the full text is on your clipboard.' : copied ? ' (A copy is also on your clipboard.)' : ''}`, 'ok');
    return url;
  };

  // ---------------------------------------------------------- auth plumbing
  function claimsFrom(token) { try { return E.decodeJwt(token).payload; } catch (e) { return {}; } }

  /** Get a valid access token (silent refresh if needed) — every API call goes through this. */
  App.token = () => {
    try {
      const r = Auth.acquireTokenSilent();
      if (!r.fromCache) onTokenRefreshed(r.accessToken);
      return r.accessToken;
    } catch (e) {
      if (e.interactionRequired) showSessionBanner(e.message);
      throw e;
    }
  };
  /** Call a Store (API) method with the current bearer token. */
  App.api = (method, ...args) => {
    try { return Store[method](App.token(), ...args); }
    catch (e) { App.handleError(e); throw e; }
  };
  App.handleError = (e) => {
    if (e && e.interactionRequired) return;
    App.toast(e && e.message ? e.message : String(e), 'err');
  };

  function onTokenRefreshed(token) {
    const c = claimsFrom(token);
    const before = App.state.roles.slice().sort().join(',');
    const after = (c.roles || []).slice().sort().join(',');
    App.state.claims = c;
    App.state.roles = c.roles || [];
    App.toast('Access token silently refreshed (new token issued by Mock Entra ID)');
    if (before !== after) {
      App.toast(`Your app roles changed: [${after || 'none'}]. Navigation updated.`, 'ok');
      renderShell();
      App.route();
    }
  }

  function showSessionBanner(reason) {
    if (App.$('#session-banner')) return;
    const b = document.createElement('div');
    b.className = 'banner'; b.id = 'session-banner';
    b.innerHTML = `<span>🔒 <b>Interaction required:</b> ${esc(reason)}</span><span class="spacer"></span><button class="btn sm primary" id="reauth">Sign in again</button>`;
    document.body.insertBefore(b, document.body.firstChild);
    b.querySelector('#reauth').onclick = () => { Auth.clearCache(); Auth.loginRedirect(); };
  }

  // ------------------------------------------------------------------ shell
  const NAV = [
    { sect: 'End user', role: R.REQUESTER, items: [['#/new', '➕', 'New request'], ['#/my', '📄', 'My requests']] },
    { sect: 'Buyer', role: R.BUYER, items: [['#/buyer', '📊', 'Dashboard'], ['#/requests', '📥', 'All requests'], ['#/catalogue', '🗂️', 'Supplier catalogue'], ['#/budget', '💰', 'Budget (view only)'], ['#/audit', '🧾', 'Audit log']] },
    { sect: 'Administration', role: R.ADMIN, items: [['#/admin', '🛡️', 'Identity & access'], ['#/budget', '💰', 'Budget'], ['#/reports', '📈', 'Reports & analytics'], ['#/audit', '🧾', 'Audit log']] },
    { sect: 'Reports', role: R.REPORTS, items: [['#/reports', '📈', 'Reports & analytics']] },
    { sect: 'Help', items: [['#/token', '🔑', 'My token & access'], ['#/about', 'ℹ️', 'How it works']] }
  ];
  const roleLabel = (r) => ({ [R.REQUESTER]: 'End user', [R.BUYER]: 'Buyer', [R.ADMIN]: 'Admin', [R.REPORTS]: 'Report viewer' }[r] || r);

  function renderShell() {
    const a = App.state.account;
    const seen = new Set();
    const nav = NAV.filter(s => !s.role || App.has(s.role)).map(s => {
      const items = s.items.filter(([h]) => !seen.has(h) && seen.add(h));
      return items.length ? `<div class="sect">${esc(s.sect)}</div>${items.map(([h, ic, l]) => `<a href="${h}" data-nav="${h}"><span>${ic}</span>${esc(l)}</a>`).join('')}` : '';
    }).join('');
    App.$('#root').innerHTML = `
      <header class="topbar">
        <div class="brand-mark" aria-label="SupplyFlow">SF</div>
        <div class="app-title">SupplyFlow<small>Supply chain management workspace</small></div>
        <span class="sim-badge">SIMULATED DATA</span>
        <span class="spacer"></span>
        <button class="bell" id="bell" title="Notifications">🔔<span class="dot hidden" id="bell-dot"></span></button>
        <button class="user-btn" id="user-btn"><span class="avatar">${esc((a.name || '?').split(' ').map(x => x[0]).join('').slice(0, 2))}</span>
          <span class="who"><b>${esc(a.name)}</b><br><small>${esc(App.state.roles.map(roleLabel).join(' · ') || 'no role')}</small></span></button>
      </header>
      <div class="layout">
        <nav class="sidebar">${nav}
          <div class="role-box">Signed in via <b>Mock Entra ID</b><br>Roles in token:<br>${App.state.roles.map(r => `<code style="background:rgba(255,255,255,.12);color:#fff">${esc(r)}</code>`).join('<br>') || '<i>none</i>'}</div>
        </nav>
        <main class="main" id="view"></main>
      </div>`;
    App.$('#user-btn').onclick = (e) => { e.stopPropagation(); toggleUserMenu(); };
    App.$('#bell').onclick = (e) => { e.stopPropagation(); toggleNotifs(); };
    updateBell();
  }

  function closeMenus() { App.$$('.menu').forEach(m => m.remove()); }
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closeMenus(); });

  function toggleUserMenu() {
    if (App.$('.menu')) return closeMenus();
    const a = App.state.account;
    const m = document.createElement('div');
    m.className = 'menu';
    m.innerHTML = `<div class="head"><b>${esc(a.name)}</b><br><small class="muted">${esc(a.username)}</small><div class="chips" style="margin-top:6px">${App.state.roles.map(r => `<span class="pill">${esc(r)}</span>`).join('')}</div></div>
      <a class="mi" href="#/token">🔑 View my token & test access</a>
      <button class="mi" id="m-switch">🔁 Switch account</button>
      <button class="mi" id="m-out">🚪 Sign out</button>`;
    document.body.appendChild(m);
    m.querySelector('#m-switch').onclick = () => { Auth.clearCache(); Auth.loginRedirect({ prompt: 'select_account' }); };
    m.querySelector('#m-out').onclick = () => Auth.logoutRedirect();
  }

  function myNotifs() { try { return Store.notifications(App.token()); } catch (e) { return []; } }
  function updateBell() {
    const n = myNotifs().filter(x => !x.read).length;
    const d = App.$('#bell-dot'); if (!d) return;
    d.textContent = n; d.classList.toggle('hidden', !n);
  }
  App.updateBell = updateBell;
  function toggleNotifs() {
    if (App.$('.menu')) return closeMenus();
    const list = myNotifs().slice(0, 25);
    const m = document.createElement('div');
    m.className = 'menu'; m.style.width = '360px';
    m.innerHTML = `<div class="head"><b>Notifications</b> <small class="muted">(Power Automate in the target build)</small></div><div class="notif-list">${list.length ? list.map(n => `<div class="notif ${n.read ? '' : 'unread'}" data-req="${esc(n.reqId || '')}">${esc(n.text)}<time>${App.dt(n.ts)}</time></div>`).join('') : '<div class="empty">No notifications</div>'}</div>`;
    document.body.appendChild(m);
    m.querySelectorAll('.notif').forEach(el => el.onclick = () => {
      const id = el.dataset.req; closeMenus();
      if (id) App.go(App.has(R.BUYER) ? `#/buyer/req/${id}` : `#/req/${id}`);
    });
    try { Store.markNotificationsRead(App.token()); } catch (e) { /* ignore */ }
    setTimeout(updateBell, 50);
  }

  // ----------------------------------------------------------------- router
  const ROUTES = [
    { re: /^#\/new$/, roles: [R.REQUESTER], view: 'newRequest' },
    { re: /^#\/edit\/([\w-]+)$/, roles: [R.REQUESTER], view: 'newRequest' },
    { re: /^#\/my$/, roles: [R.REQUESTER], view: 'myRequests', live: true },
    { re: /^#\/req\/([\w-]+)$/, roles: [R.REQUESTER], view: 'requestDetail', live: true },
    { re: /^#\/buyer$/, roles: [R.BUYER], view: 'buyerDashboard', live: true },
    { re: /^#\/requests$/, roles: [R.BUYER], view: 'allRequests', live: true },
    { re: /^#\/buyer\/req\/([\w-]+)(?:\/(\w+))?$/, roles: [R.BUYER], view: 'workspace', live: true },
    { re: /^#\/audit$/, roles: [R.BUYER, R.ADMIN], view: 'audit', live: true },
    { re: /^#\/admin$/, roles: [R.ADMIN], view: 'admin' },
    { re: /^#\/catalogue(?:\?(.*))?$/, roles: [R.BUYER], view: 'catalogue' },
    { re: /^#\/budget$/, roles: [R.BUYER, R.ADMIN], view: 'budget', live: true },
    { re: /^#\/reports(?:\?(.*))?$/, roles: [R.ADMIN, R.REPORTS], view: 'reports' },
    { re: /^#\/token$/, roles: null, view: 'token' },
    { re: /^#\/about$/, roles: null, view: 'about' }
  ];
  function defaultRoute() {
    if (App.has(R.BUYER)) return '#/buyer';
    if (App.has(R.REQUESTER)) return '#/my';
    if (App.has(R.ADMIN)) return '#/admin';
    if (App.has(R.REPORTS)) return '#/reports';
    return '#/token';
  }
  App.currentRoute = null;
  App.route = () => {
    const h = location.hash || defaultRoute();
    if (!location.hash) { history.replaceState({}, '', h); }
    let match, route;
    for (const r of ROUTES) { match = h.match(r.re); if (match) { route = r; break; } }
    App.$$('.sidebar a').forEach(a => a.classList.toggle('active', h.split('?')[0].startsWith(a.dataset.nav) && (a.dataset.nav !== '#/buyer' || h === '#/buyer')));
    const view = App.$('#view');
    if (!view) return;
    closeMenus();
    if (!route) { view.innerHTML = `<div class="card empty">Page not found. <a href="${defaultRoute()}">Go home</a></div>`; return; }
    App.currentRoute = route;
    if (route.roles && !route.roles.some(App.has)) {
      view.innerHTML = `<div class="card"><h1>⛔ Access denied (403)</h1>
        <p>This page requires the app role <code>${route.roles.join('</code> or <code>')}</code>. Your access token contains <code>${esc(App.state.roles.join(', ') || 'no roles')}</code>.</p>
        <p class="muted">This is the client-side route guard. Even if it is bypassed, every API call is checked again against the token's <code>roles</code> claim (see “My token & access”).</p>
        <a class="btn primary" href="${defaultRoute()}">Back to my home page</a></div>`;
      return;
    }
    try { App.views[route.view](view, ...match.slice(1)); }
    catch (e) { if (!e.interactionRequired) { console.error(e); view.innerHTML = `<div class="card alert bad"><b>Error:</b> ${esc(e.message)}</div>`; } }
  };
  App.rerenderIfLive = () => {
    const ae = document.activeElement;
    if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return;
    if (App.$('.overlay')) return;
    if (App.currentRoute && App.currentRoute.live) App.route();
  };

  // ----------------------------------------------------------------- start
  function renderLanding(err) {
    App.$('#root').innerHTML = `<div class="landing"><div class="box">
      <div class="brand-mark" aria-label="SupplyFlow">SF</div>
      <h1>SupplyFlow supply chain management</h1>
      <p class="muted">A portfolio demo for managing procurement requests, supplier discovery, RFQs, quote evaluation and approvals. All data and agent outputs are <b>SIMULATED</b>.</p>
      ${err ? `<div class="alert bad"><b>Sign-in failed:</b> ${esc(err.error_description || err.error)}</div>` : ''}
      <div class="steps-mini">
        <div><b>Agent 1</b>Checks request completeness</div><div><b>Agent 2</b>Finds &amp; pre-vets 10 vendors</div>
        <div><b>Agent 3</b>Drafts RFQ + email</div><div><b>Agent 4</b>Benchmarks market price</div><div><b>Agent 5</b>Compares quotes &amp; recommends</div>
      </div>
      <div class="btn-row"><button class="btn primary" id="signin">🔐 Sign in to demo</button><a class="btn" href="#" id="about-link">How the demo works</a></div>
      <p class="small muted" style="margin-top:18px">Sign-in uses a simulated identity tenant and OAuth 2.0 authorization-code flow with PKCE. Demo roles (Requester / Buyer / Admin) come from the token. Open another tab and sign in as a different role to try both sides.</p>
    </div></div>`;
    App.$('#signin').onclick = () => Auth.loginRedirect();
    App.$('#about-link').onclick = (e) => { e.preventDefault(); App.modal({ title: 'How the demo works', body: App.aboutHtml(), wide: true }); };
  }

  App.start = () => {
    const res = Auth.handleRedirectPromise();
    if (res.error) { renderLanding(res); return; }
    if (!res.account) { renderLanding(); return; }
    App.state.account = res.account;
    let token;
    try { token = Auth.acquireTokenSilent().accessToken; }
    catch (e) { Auth.clearCache(); renderLanding({ error: 'interaction_required', error_description: e.message }); return; }
    App.state.claims = claimsFrom(token);
    App.state.roles = App.state.claims.roles || [];
    renderShell();
    if (res.fresh) App.toast(`Signed in as ${res.account.name} — roles: ${App.state.roles.join(', ') || 'none'}`, 'ok');
    window.addEventListener('hashchange', App.route);
    App.route();
    // Token watcher: refresh silently near expiry (like MSAL) and react to role changes.
    setInterval(() => { try { App.token(); } catch (e) { /* banner shown */ } }, 10000);
    // Cross-tab updates (End user tab ⇄ Buyer tab share the same mock Dataverse).
    Store.onChange(() => { updateBell(); App.rerenderIfLive(); });
  };
})(window);
