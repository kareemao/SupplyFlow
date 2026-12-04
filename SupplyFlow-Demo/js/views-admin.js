/* ============================================================================
 * views-admin.js — Administrator (Procurement.Admin) "Identity & access"
 * console for the mock Entra tenant, plus "My token & access" and
 * "How it works" pages available to every signed-in user.
 * ========================================================================== */
(function (global) {
  'use strict';
  const App = global.App, E = global.MockEntra, Auth = global.Auth, Store = global.Store, esc = App.esc;

  // ------------------------------------------------------------- admin
  App.views.admin = (view) => {
    let g;
    try { g = E.graph(App.token()); } catch (e) { view.innerHTML = `<div class="card alert bad">${esc(e.message)}</div>`; return; }
    const s = g.snapshot();
    const ca = s.policies.conditionalAccess[0];
    view.innerHTML = `
      <div class="page-head"><div class="grow"><h1>Identity &amp; access <span class="sim">SIMULATED ENTRA ID</span></h1>
        <div class="muted">Manage who gets which app role — the same model as Entra ID: users → security groups → app-role assignments on the enterprise application.</div></div></div>
      <div class="alert info">ℹ Changes apply when a <b>new token is issued</b> (next sign-in or silent refresh), exactly like Entra. Lower the token lifetime or use <a href="#/token">My token → Force refresh</a> to see the effect quickly.</div>
      <div class="grid g2">
        <div class="card"><h2>App registration</h2>
          <table class="claims"><tbody>
            <tr><td>Display name</td><td>${esc(s.app.displayName)}</td></tr><tr><td>Tenant</td><td>${esc(s.tenant.displayName)}<br>${esc(s.tenant.id)}</td></tr>
            <tr><td>Application (client) ID</td><td>${esc(s.app.clientId)}</td></tr><tr><td>Application ID URI</td><td>${esc(s.app.appIdUri)}</td></tr>
            <tr><td>Exposed scope</td><td>${esc(s.app.scopes.join(', '))}</td></tr><tr><td>Redirect URI</td><td>…/${esc(s.app.redirectPath)} (SPA, auth code + PKCE)</td></tr>
          </tbody></table>
          <h3 style="margin-top:14px">App roles</h3>
          <table><thead><tr><th>Value (in token)</th><th>Display name</th><th>Allows</th></tr></thead><tbody>${s.app.appRoles.map(r => `<tr><td><code>${esc(r.value)}</code></td><td>${esc(r.displayName)}</td><td class="small">${esc(r.description)}</td></tr>`).join('')}</tbody></table></div>
        <div class="card"><h2>Enterprise application settings</h2>
          <label class="f" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="assignReq" ${s.app.assignmentRequired ? 'checked' : ''}> Assignment required? <span class="hint">— users without a role are blocked (AADSTS50105)</span></label>
          <label class="f" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="caMfa" ${ca.enabled ? 'checked' : ''}> Conditional Access: <b>${esc(ca.name)}</b></label>
          <label class="f">Access-token lifetime (minutes) <span class="hint">— 1 to 120; short values demonstrate silent refresh</span>
            <div class="btn-row"><input type="number" id="ttl" min="1" max="120" value="${s.policies.accessTokenLifetimeMin}" style="width:110px;margin:0"><button class="btn sm" id="ttlSave">Save</button></div></label>
          <h3>Role assignments</h3>
          <table><thead><tr><th>Principal</th><th>Type</th><th>App role</th></tr></thead><tbody>${s.roleAssignments.map(a => { const gr = s.groups.find(x => x.id === a.principalId); const ro = s.app.appRoles.find(x => x.id === a.appRoleId); return `<tr><td>${esc(gr ? gr.displayName : a.principalId)}</td><td>${esc(a.principalType)}</td><td><code>${esc(ro.value)}</code></td></tr>`; }).join('')}</tbody></table>
          <h3 style="margin-top:14px">Demo data</h3>
          <div class="btn-row"><button class="btn sm danger" id="resetData">Reset procurement data</button><button class="btn sm danger" id="resetTenant">Reset mock tenant &amp; sign out</button></div></div>
      </div>
      <div class="card"><h2>Users &amp; group membership</h2>
        <div class="table-wrap"><table><thead><tr><th>User</th>${s.groups.map(gr => `<th title="${esc(gr.description)}">${esc(gr.displayName)}</th>`).join('')}<th>Effective app roles</th><th>Enabled</th><th></th></tr></thead><tbody>
        ${s.users.map(u => `<tr><td><b>${esc(u.displayName)}</b> ${u.userType === 'Guest' ? '<span class="pill grey">Guest</span>' : ''}<br><small class="muted">${esc(u.upn)} · ${esc(u.jobTitle)}</small></td>
          ${s.groups.map(gr => `<td style="text-align:center"><input type="checkbox" data-g="${esc(gr.id)}" data-u="${esc(u.oid)}" ${gr.members.includes(u.oid) ? 'checked' : ''}></td>`).join('')}
          <td>${u.roles.map(r => `<span class="pill" style="margin:1px">${esc(r)}</span>`).join('') || '<span class="pill grey">none</span>'}</td>
          <td><input type="checkbox" data-en="${esc(u.oid)}" ${u.accountEnabled ? 'checked' : ''}></td>
          <td><button class="btn sm" data-rv="${esc(u.oid)}">Revoke sessions</button></td></tr>`).join('')}
        </tbody></table></div>
        <p class="small muted">Tick a group to grant its app role. E.g. add <b>Sam Contractor (Guest)</b> to <i>SG-Procurement-Requesters</i> to let them sign in; untick a buyer to watch their next token lose <code>Procurement.Buyer</code>.</p></div>
      <div class="card"><h2>Sign-in logs</h2>
        <div class="table-wrap" style="max-height:360px"><table><thead><tr><th>Time</th><th>User</th><th>Status</th><th>Code</th><th>Detail</th><th>Roles issued</th></tr></thead><tbody>
        ${s.signInLogs.map(l => `<tr><td class="nowrap">${App.dt(l.time)}</td><td>${esc(l.user)}</td><td><span class="pill ${l.status === 'Success' ? 'ok' : 'bad'}">${esc(l.status)}</span></td><td><code>${esc(l.code)}</code></td><td class="small">${esc(l.reason)}</td><td class="small">${esc((l.roles || []).join(', '))}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">No sign-ins yet.</td></tr>'}
        </tbody></table></div></div>`;

    const act = (fn, msg) => { try { fn(E.graph(App.token())); App.toast(msg, 'ok'); App.route(); } catch (e) { App.handleError(e); } };
    App.$$('[data-g]').forEach(c => c.onchange = () => act(gr => gr.setGroupMember(c.dataset.g, c.dataset.u, c.checked), 'Group membership updated'));
    App.$$('[data-en]').forEach(c => c.onchange = () => act(gr => gr.setAccountEnabled(c.dataset.en, c.checked), c.checked ? 'Account enabled' : 'Account disabled'));
    App.$$('[data-rv]').forEach(b => b.onclick = () => act(gr => gr.revokeSessions(b.dataset.rv), 'Refresh tokens & SSO session revoked'));
    App.$('#assignReq').onchange = (e) => act(gr => gr.setAssignmentRequired(e.target.checked), 'Assignment-required updated');
    App.$('#caMfa').onchange = (e) => act(gr => gr.setConditionalAccess(ca.id, e.target.checked), 'Conditional Access policy updated');
    App.$('#ttlSave').onclick = () => act(gr => gr.setTokenLifetime(App.$('#ttl').value), 'Token lifetime saved — applies to newly issued tokens');
    App.$('#resetData').onclick = () => App.modal({ title: 'Reset procurement data?', body: '<p>Deletes all requests, quotes, notifications and the audit log for every user of this browser.</p>', actions: [{ label: 'Cancel' }, { label: 'Reset', cls: 'danger', onClick: () => { App.api('resetData'); App.toast('Demo data reset', 'ok'); App.route(); } }] });
    App.$('#resetTenant').onclick = () => App.modal({ title: 'Reset the mock tenant?', body: '<p>Restores the seeded users, groups and policies, issues a new signing key (all existing tokens become invalid) and signs you out.</p>', actions: [{ label: 'Cancel' }, { label: 'Reset & sign out', cls: 'danger', onClick: () => { E.resetTenant(); Auth.clearCache(); location.href = 'app.html'; } }] });
  };

  // ------------------------------------------------------------- token
  const CLAIM_HELP = {
    iss: 'Issuer — the tenant that issued the token', aud: 'Audience — who the token is for (client ID for id_token, API URI for access token)', tid: 'Tenant ID', oid: 'Object ID of the user in the directory (stable)',
    sub: 'Pairwise subject identifier', roles: 'App roles assigned (via groups) — used for authorization', groups: 'Security group object IDs', scp: 'Delegated scopes granted', amr: 'Authentication methods (pwd, mfa)',
    nonce: 'Replay protection — must match the sign-in request', exp: 'Expiry (Unix time)', iat: 'Issued at', nbf: 'Not before', azp: 'Client app that requested the token', preferred_username: 'Sign-in name', upn: 'User principal name'
  };
  App.views.token = (view) => {
    const t = Auth.getTokens();
    if (!t) { view.innerHTML = '<div class="card">No tokens.</div>'; return; }
    const at = E.decodeJwt(t.accessToken), it = E.decodeJwt(t.idToken);
    const fmt = (v, k) => (['exp', 'iat', 'nbf'].includes(k) ? `${v} <span class="muted">(${new Date(v * 1000).toLocaleString('en-ZA')})</span>` : esc(Array.isArray(v) ? JSON.stringify(v) : v));
    const claimsTable = (p) => `<table class="claims"><tbody>${Object.entries(p).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${fmt(v, k)}${CLAIM_HELP[k] ? `<br><small class="muted" style="font-family:Segoe UI,sans-serif">${esc(CLAIM_HELP[k])}</small>` : ''}</td></tr>`).join('')}</tbody></table>`;
    view.innerHTML = `
      <div class="page-head"><div class="grow"><h1>My token &amp; access</h1><div class="muted">What the app received from (mock) Entra ID, and how the API uses it. Equivalent to pasting your token into jwt.ms.</div></div>
        <button class="btn" id="refresh">↻ Force silent refresh</button></div>
      <div class="grid g2">
        <div class="card"><div class="tabs"><button class="on" data-t="at">Access token</button><button data-t="id">ID token</button><button data-t="raw">Raw</button></div>
          <div data-p="at"><p class="small muted">Sent as <code>Authorization: Bearer …</code> to the API. Expires in <b id="cd"></b>.</p>${claimsTable(at.payload)}<p class="small muted">Header: <code>${esc(JSON.stringify(at.header))}</code></p></div>
          <div data-p="id" class="hidden"><p class="small muted">Proves who signed in; validated by the client (signature, issuer, audience, nonce, expiry).</p>${claimsTable(it.payload)}</div>
          <div data-p="raw" class="hidden"><pre style="word-break:break-all">${esc(t.accessToken)}</pre></div></div>
        <div class="card"><h2>Test the API authorization</h2>
          <p class="small">Each button calls the mock API with your current access token. The API validates the signature/issuer/audience/expiry and checks the <code>roles</code> claim — independent of what the UI shows.</p>
          <div class="btn-row">
            <button class="btn sm" data-test="list">GET /requests</button>
            <button class="btn sm" data-test="buyer">PATCH /requests (Buyer only)</button>
            <button class="btn sm" data-test="audit">GET /audit (Buyer/Admin)</button>
            <button class="btn sm" data-test="graph">GET /admin/users (Admin only)</button>
            <button class="btn sm danger" data-test="forge">Forge token: add Admin role</button>
          </div>
          <pre id="out" style="margin-top:12px;min-height:140px">Results appear here…</pre></div>
      </div>`;
    App.$$('.tabs button').forEach(b => b.onclick = () => { App.$$('.tabs button').forEach(x => x.classList.toggle('on', x === b)); App.$$('[data-p]').forEach(p => p.classList.toggle('hidden', p.dataset.p !== b.dataset.t)); });
    const cd = () => { const el = App.$('#cd'); if (!el) return clearInterval(timer); const s = Math.max(0, Math.round((at.payload.exp * 1000 - Date.now()) / 1000)); el.textContent = `${Math.floor(s / 60)}m ${s % 60}s`; };
    const timer = setInterval(cd, 1000); cd();
    App.$('#refresh').onclick = () => { try { Auth.acquireTokenSilent({ forceRefresh: true }); App.toast('New tokens issued via refresh_token grant', 'ok'); global.location.reload(); } catch (e) { App.toast(e.message, 'err'); } };
    const out = App.$('#out');
    const log = (label, fn) => {
      let line;
      try { const r = fn(); line = `✔ 200 OK — ${label}\n${typeof r === 'string' ? r : JSON.stringify(r, null, 2).slice(0, 600)}`; }
      catch (e) { line = `✖ ${e.status || 'ERR'} — ${label}\n${e.message}`; }
      out.textContent = line + '\n\n' + out.textContent.replace('Results appear here…', '');
    };
    App.$$('[data-test]').forEach(b => b.onclick = () => {
      const tok = Auth.getTokens().accessToken;
      ({
        list: () => log('GET /requests', () => { const l = Store.listRequests(tok); return `${l.length} request(s) visible to you${l[0] && l[0]._redacted ? ' (commercial fields removed for your role)' : ''}`; }),
        buyer: () => log('PATCH /requests/REQ-000000', () => Store.buyerUpdate(tok, 'REQ-000000', {}, null)),
        audit: () => log('GET /audit', () => `${Store.auditLog(tok).length} audit entries`),
        graph: () => log('GET /admin/users', () => `${E.graph(tok).snapshot().users.length} users`),
        forge: () => {
          const [h, p, sgn] = tok.split('.');
          const payload = JSON.parse(global.DemoCrypto.b64urlDecode(p));
          payload.roles = Array.from(new Set((payload.roles || []).concat(E.ROLE.ADMIN, E.ROLE.BUYER)));
          const forged = [h, global.DemoCrypto.b64urlEncode(JSON.stringify(payload)), sgn].join('.');
          log('GET /admin/users with a tampered token (roles edited, signature unchanged)', () => `${E.graph(forged).snapshot().users.length} users`);
        }
      })[b.dataset.test]();
    });
  };

  // ------------------------------------------------------------- about
  App.aboutHtml = () => `
    <h2>End-to-end journey</h2>
    <svg class="diagram" viewBox="0 0 980 150" role="img" aria-label="Journey">
      <defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#596979"/></marker></defs>
      ${[['End user', 'Request', '#e8f1f9'], ['Agent 1', 'Completeness', '#efedfd'], ['Agent 2', 'Shortlist + vetting', '#efedfd'], ['Agent 3', 'RFQ + email', '#efedfd'], ['Agent 4', 'Price check', '#efedfd'], ['Agent 5', 'Compare + advise', '#efedfd'], ['Buyer', 'Decides', '#e8f1f9'], ['Compliance', '6 manual gates', '#fdf3dc']].map(([a, b, c], i) =>
        `<g transform="translate(${i * 122 + 4},30)"><rect width="104" height="70" rx="12" fill="${c}" stroke="#c9d6e2"/><text x="52" y="30" text-anchor="middle" font-size="13" font-weight="700" fill="#164c79">${a}</text><text x="52" y="50" text-anchor="middle" font-size="11" fill="#596979">${b}</text></g>${i < 7 ? `<line x1="${i * 122 + 110}" y1="65" x2="${i * 122 + 124}" y2="65" stroke="#596979" stroke-width="1.5" marker-end="url(#ar)"/>` : ''}`).join('')}
      <text x="490" y="128" text-anchor="middle" font-size="11" fill="#596979">Agents pass versioned records with evidence IDs — never free-form chat. Agents advise; people decide.</text>
    </svg>
    <h2 style="margin-top:14px">How Entra ID is simulated</h2>
    <table><thead><tr><th>Entra ID concept</th><th>In this demo</th></tr></thead><tbody>
      <tr><td>Tenant, users, security groups</td><td><code>js/mock-entra.js</code> seeds a tenant with 7 users and 4 groups (stored in localStorage)</td></tr>
      <tr><td>App registration + App roles</td><td>“SupplyFlow” with roles <code>Procurement.Requester</code>, <code>Procurement.Buyer</code>, <code>Procurement.Admin</code></td></tr>
      <tr><td>Enterprise app role assignment</td><td>Groups are assigned to roles; “Assignment required” blocks unassigned users (AADSTS50105)</td></tr>
      <tr><td>Sign-in (authorize endpoint)</td><td><code>authorize.html</code> — username/password, SSO account picker, Conditional-Access MFA number match</td></tr>
      <tr><td>OAuth 2.0 auth code + PKCE</td><td><code>js/auth.js</code> (MSAL-style) sends state, nonce, S256 code challenge; exchanges the code at the token endpoint</td></tr>
      <tr><td>ID & access tokens (JWT)</td><td>Signed JWTs with iss, aud, tid, oid, roles, groups, scp, amr, exp… (HS256 in the demo; RS256 in Entra)</td></tr>
      <tr><td>Silent token renewal</td><td>Refresh-token grant near expiry; role changes appear in the next token</td></tr>
      <tr><td>API authorization</td><td><code>js/store.js</code> validates the token and checks <code>roles</code> on every call; requesters get commercial fields removed</td></tr>
    </tbody></table>
    <h2 style="margin-top:14px">Production integration options</h2>
    <p class="small">Copilot Studio agents (Azure OpenAI / AI Foundry) replace <code>agents.js</code>; Dataverse replaces <code>store.js</code>; Power Automate sends the notifications; Power Apps (or an approved web host) replaces the HTML UI; real Entra ID + MSAL replace <code>mock-entra.js</code> + <code>auth.js</code>. The data contracts between agents stay the same.</p>
    <p class="small muted">All vendors, prices, qualification results and quotes are fictitious and labelled SIMULATED. No live ERP, bank, credit or sanctions checks; no real emails; no automatic award.</p>`;
  App.views.about = (view) => { view.innerHTML = `<div class="page-head"><div class="grow"><h1>How it works</h1></div></div><div class="card">${App.aboutHtml()}</div>`; };
})(window);
