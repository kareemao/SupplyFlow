/* ============================================================================
 * views-buyer.js — Buyer (Procurement.Buyer) screens:
 *   Dashboard · All requests · Request workspace (Agents 2–5 + decision) · Audit
 * ========================================================================== */
(function (global) {
  'use strict';
  const App = global.App, A = global.Agents, D = global.MockData, esc = App.esc;
  const CAT = D.CATEGORIES;
  const DEFAULT_WEIGHTS = { cost: 35, fit: 30, lead: 25, terms: 10 };
  const GATES = ['Technical', 'HSE', 'Cyber', 'Commercial', 'Conflict of Interest', 'Final Approval'];
  const CLOSED = ['Approved (manual)', 'Rejected', 'Cancelled'];

  // ------------------------------------------------------------- dashboard
  App.views.buyerDashboard = (view) => {
    const list = App.api('listRequests');
    const open = list.filter(r => !CLOSED.includes(r.status));
    const cnt = (arr) => list.filter(r => arr.includes(r.status)).length;
    const subs = list.filter(r => r.validation && r.submitted);
    view.innerHTML = `
      <div class="page-head"><div class="grow"><h1>Buyer dashboard</h1><div class="muted">Monitor requests, review AI insights and make informed decisions.</div></div></div>
      <div class="grid g4">
        <div class="card kpi"><div class="ic">📄</div><div><b>${open.length}</b>Open requests</div></div>
        <div class="card kpi"><div class="ic" style="background:var(--orange-soft)">📨</div><div><b>${cnt(['Submitted'])}</b>New — awaiting triage</div></div>
        <div class="card kpi"><div class="ic" style="background:var(--ai-soft)">⏳</div><div><b>${cnt(['RFQ issued'])}</b>Awaiting quotes</div></div>
        <div class="card kpi"><div class="ic" style="background:var(--ok-soft)">✅</div><div><b>${cnt(['Quotes received', 'Recommended'])}</b>Ready for review</div></div>
      </div>
      <div class="split" style="margin-top:16px">
        <div class="card"><div class="page-head" style="margin:0 0 10px"><h2 class="grow" style="margin:0">Recent requests</h2><a href="#/requests">View all →</a></div>
          ${list.length ? list.slice(0, 8).map(r => `
            <div class="req-card" data-id="${esc(r.id)}"><div class="req-ic">${App.catIcon(r.category)}</div>
              <div><b>${esc(r.title)}</b><div class="small muted">${esc(r.id)} · ${esc(r.requesterName)} · ${App.dt(r.submitted || r.updated)}</div>
              <div class="small" style="margin-top:4px">${esc(r.validation ? r.validation.summary : '')}</div></div>
              <div>${App.statusPill(r.status)}</div></div>`).join('') : '<div class="empty">No submitted requests yet. Sign in as an End user in another tab and submit one.</div>'}
        </div>
        <div>
          <div class="card"><h2>AI processing workflow</h2>
            <ul class="flow">
              ${[['Request validation', 'Agent 1 — checks completeness', 'validation'], ['Supplier discovery', 'Agent 2 — finds & pre-vets vendors', 'discovery'], ['RFQ generation', 'Agent 3 — prepares RFQ & email', 'rfq'], ['Market price analysis', 'Agent 4 — checks market prices', 'benchmark'], ['Quotation comparison', 'Agent 5 — recommends best vendor', 'evaluations']].map(([t, s, k], i) => {
                const n = list.filter(r => r[k] && (!Array.isArray(r[k]) || r[k].length)).length;
                return `<li class="${n ? 'done' : ''}"><span class="n">${n ? '✓' : i + 1}</span><div><b>${t}</b><small>${s} · used on ${n} request(s)</small></div></li>`;
              }).join('')}
            </ul></div>
          ${App.budgetMiniHtml ? App.budgetMiniHtml() : ''}
          <div class="card"><h2>Agent 1 impact</h2>
            <p class="small">Average completeness when requests reached procurement: <b>${subs.length ? Math.round(subs.reduce((a, r) => a + r.validation.score, 0) / subs.length) : '—'}%</b> across ${subs.length} request(s). Requests can only be submitted once Agent 1 marks them complete, removing first-round clarification emails.</p>
            <p class="small muted">Illustrative time saving per request (assumption, not measured): clarification 1.5 h → 0.2 h · vendor search & vetting 3 h → 0.5 h · RFQ drafting 1 h → 0.2 h · price check 1.5 h → 0.3 h · quote comparison 2 h → 0.5 h.</p></div>
        </div>
      </div>`;
    App.$$('.req-card').forEach(c => c.onclick = () => App.go('#/buyer/req/' + c.dataset.id));
  };

  // ---------------------------------------------------------- all requests
  App.views.allRequests = (view) => {
    const list = App.api('listRequests');
    const f = sessionStorage.getItem('dss.filter') || 'Open';
    const shown = list.filter(r => f === 'All' || (f === 'Open' ? !CLOSED.includes(r.status) : r.status === f));
    view.innerHTML = `
      <div class="page-head"><div class="grow"><h1>All requests</h1><div class="muted">${list.length} request(s) visible to your role (drafts stay private to the requester).</div></div>
        <select id="flt" style="width:220px">${['Open', 'All'].concat(global.Store.STATUS.filter(s => s !== 'Draft')).map(s => `<option ${s === f ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      <div class="table-wrap"><table><thead><tr><th>ID</th><th>Title</th><th>Requester</th><th>Category</th><th>Completeness</th><th>Status</th><th>Updated</th></tr></thead><tbody>
        ${shown.map(r => `<tr class="click" data-id="${esc(r.id)}"><td><code>${esc(r.id)}</code></td><td>${esc(r.title)}</td><td>${esc(r.requesterName)}</td><td>${App.catIcon(r.category)} ${esc(r.validation ? r.validation.categoryLabel : '')}</td><td>${r.validation ? r.validation.score + '%' : '—'}</td><td>${App.statusPill(r.status)}</td><td class="nowrap">${App.dt(r.updated)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nothing here.</td></tr>'}
      </tbody></table></div>`;
    App.$('#flt').onchange = (e) => { sessionStorage.setItem('dss.filter', e.target.value); App.route(); };
    App.$$('tr.click').forEach(t => t.onclick = () => App.go('#/buyer/req/' + t.dataset.id));
  };

  // ------------------------------------------------------------ audit log
  App.views.audit = (view) => {
    const log = App.api('auditLog');
    view.innerHTML = `
      <div class="page-head"><div class="grow"><h1>Audit log</h1><div class="muted">Every API write is recorded with the actor's Entra object ID and roles (Dataverse auditing in the target build).</div></div></div>
      <div class="table-wrap" style="max-height:70vh"><table><thead><tr><th>Time</th><th>Actor</th><th>Roles</th><th>Action</th><th>Entity</th><th>Details</th><th>Evidence</th></tr></thead><tbody>
      ${log.map(a => `<tr><td class="nowrap">${App.dt(a.ts)}</td><td>${esc(a.actor)}<br><small class="muted">${esc(a.actorOid)}</small></td><td>${a.roles.map(r => `<span class="pill" style="margin:1px">${esc(r.replace('Procurement.', ''))}</span>`).join('')}</td><td>${esc(a.action)}</td><td><code>${esc(a.entity)}</code></td><td class="small">${esc(a.details)}</td><td class="small">${(a.evidence || []).map(e => `<code>${esc(e)}</code>`).join(' ')}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No activity yet.</td></tr>'}
      </tbody></table></div>`;
  };

  // ============================================================ workspace
  const TABS = [
    ['request', '1', 'Request', 'Agent 1'], ['suppliers', '2', 'Suppliers', 'Agent 2'], ['rfq', '3', 'RFQ', 'Agent 3'],
    ['price', '4', 'Price check', 'Agent 4'], ['quotes', '5', 'Quotes & comparison', 'Agent 5'], ['decision', '6', 'Decision & compliance', 'Manual']
  ];
  function tabDone(r, k) {
    return { request: !!r.validation, suppliers: !!(r.confirmedVendors && r.confirmedVendors.length), rfq: !!(r.rfq && r.rfq.sent), price: !!r.benchmark, quotes: !!(r.evaluations && r.evaluations.length), decision: CLOSED.includes(r.status) }[k];
  }
  function defaultTab(r) {
    if (r.status === 'Submitted' || r.status === 'Needs info') return 'request';
    if (!tabDone(r, 'suppliers')) return 'suppliers';
    if (!tabDone(r, 'rfq')) return 'rfq';
    if (!r.quotes || !r.quotes.length) return r.benchmark ? 'quotes' : 'price';
    if (['In compliance review', ...CLOSED].includes(r.status)) return 'decision';
    return 'quotes';
  }
  const upd = (r, patch, event) => App.api('buyerUpdate', r.id, patch, event);

  App.views.workspace = (view, id, tab) => {
    const r = App.api('getRequest', id);
    tab = tab || defaultTab(r);
    const cat = CAT[r.category];
    view.innerHTML = `
      <div class="page-head"><div class="grow"><div class="small muted"><a href="#/buyer">Dashboard</a> / <a href="#/requests">Requests</a> / ${esc(r.id)}</div>
        <h1>${App.catIcon(r.category)} ${esc(r.title)}</h1>
        <div class="muted small">Requested by <b>${esc(r.requesterName)}</b> · ${esc(r.validation.summary)}${r.rfq ? ` · <code>${esc(r.rfq.rfqNumber)}</code>` : ''}</div></div>
        ${App.statusPill(r.status)}</div>
      <div class="card" style="padding:10px 18px">${App.tracker(r.status)}</div>
      <div class="stepper" style="margin-top:14px">${TABS.map(([k, n, l, ag]) => `<a href="#/buyer/req/${esc(r.id)}/${k}" class="${k === tab ? 'active' : ''} ${tabDone(r, k) ? 'done' : ''}"><span class="n">${tabDone(r, k) ? '✓' : n}</span>${l} <small class="muted">${ag}</small></a>`).join('')}</div>
      <div class="${tab === 'quotes' ? 'grid' : 'split'}"><div id="tab"></div><div id="side" class="${tab === 'quotes' ? 'grid g2' : ''}"></div></div>`;
    const T = App.$('#tab');
    ({ request: tabRequest, suppliers: tabSuppliers, rfq: tabRfq, price: tabPrice, quotes: tabQuotes, decision: tabDecision }[tab] || tabRequest)(T, r, cat);
    renderSide(App.$('#side'), r);
  };

  function renderSide(el, r) {
    const log = App.api('auditLog', r.id);
    el.innerHTML = `
      <div class="card"><h3>Conversation with requester</h3>${App.thread(r)}
        <textarea id="b-msg" style="min-height:60px" placeholder="Message to ${esc(r.requesterName)}…"></textarea>
        <div class="btn-row" style="margin-top:8px"><button class="btn sm" id="b-send">Send note</button><button class="btn sm accent" id="b-info" ${CLOSED.includes(r.status) ? 'disabled' : ''}>Request more info</button></div></div>
      <div class="card"><h3>Audit trail · ${esc(r.id)}</h3><ul class="tl">${log.slice(0, 14).map(a => `<li><b>${esc(a.action)}</b> <span class="small">${esc(a.details)}</span><small>${App.dt(a.ts)} · ${esc(a.actor)}${(a.evidence || []).length ? ' · ' + a.evidence.map(esc).join(', ') : ''}</small></li>`).join('')}</ul></div>`;
    App.$('#b-send').onclick = () => { const t = App.$('#b-msg').value.trim(); if (!t) return; App.api('addMessage', r.id, t, 'note'); App.route(); };
    App.$('#b-info').onclick = () => { const t = App.$('#b-msg').value.trim(); if (!t) return App.toast('Type what information you need first', 'err'); App.api('addMessage', r.id, t, 'info-request'); App.toast('Requester notified — status set to “Needs info”'); App.route(); };
  }

  const aiHead = (title, ev, ts) => `<div class="ai-head"><div class="spark">✦</div><div><b>${esc(title)}</b><br><small class="muted">${App.dt(ts)} · advisory output <span class="sim">SIMULATED</span></small></div><span class="ev">${esc(ev || '')}</span></div>`;
  const traceBox = (t) => `<details style="margin-top:10px"><summary class="small muted">Agent reasoning trace</summary><div class="trace">${(t || []).map(x => `<div>${esc(x)}</div>`).join('')}</div></details>`;

  // ---------------------------------------------------------------- tab 1
  function tabRequest(T, r, cat) {
    const v = r.validation;
    T.innerHTML = `
      <div class="ai-panel">${aiHead('Agent 1 · Validate', v.evidenceId, v.ts)}
        <div style="display:flex;gap:14px;align-items:center"><div class="score-ring" style="--p:${v.score}"><span>${v.score}%</span></div>
        <div><span class="pill ${v.status === 'Complete' ? 'ok' : 'orange'}">${esc(v.status)}</span> <span class="pill">${esc(v.type)}</span> <span class="pill">${esc(v.categoryLabel)}</span><p class="small" style="margin:6px 0 0">${esc(v.summary)}</p></div></div>
        ${v.warnings.length ? `<div class="alert warn">${v.warnings.map(w => '⚠ ' + esc(w)).join('<br>')}</div>` : ''}
        ${traceBox(v.trace)}
      </div>
      ${r.amendments ? `<div class="alert warn" style="margin-top:16px">✏️ The requester amended this request <b>${r.amendments}</b> time(s) after submitting it (now v${r.version}). Requesters can edit until you move it to Sourcing; after that it is locked.</div>` : ''}
      <div class="card" style="margin-top:16px"><h2>Normalised request</h2><p class="small">${esc(r.description)}</p>
        <table><tbody>
          <tr><th>Quantity</th><td>${esc(r.quantity)} ${esc(cat.unit)}</td><th>Site</th><td>${esc(r.site)}</td></tr>
          <tr><th>Required by</th><td>${App.day(r.requiredBy)}</td><th>Submitted</th><td>${App.dt(r.submitted)}</td></tr>
          ${cat.fields.map((f, i) => i % 2 ? '' : `<tr><th>${esc(f.label)}</th><td>${esc(r.specs[f.key] || '—')}</td>${cat.fields[i + 1] ? `<th>${esc(cat.fields[i + 1].label)}</th><td>${esc(r.specs[cat.fields[i + 1].key] || '—')}</td>` : '<td></td><td></td>'}</tr>`).join('')}
          ${r.notes ? `<tr><th>Notes</th><td colspan="3">${esc(r.notes)}</td></tr>` : ''}
        </tbody></table>
        <div class="btn-row" style="margin-top:14px">
          ${r.status === 'Submitted' ? '<button class="btn primary" id="to-sourcing">Accept &amp; move to sourcing →</button>' : `<span class="muted small">Status: ${esc(r.status)}</span>`}
          <span class="muted small">Need something else? Use “Request more info” on the right.</span></div></div>`;
    const b = App.$('#to-sourcing');
    if (b) b.onclick = () => { upd(r, { status: 'Sourcing' }, { action: 'Moved to sourcing', details: 'Buyer accepted request', notifyRequester: `${r.id} accepted by procurement and moved to sourcing` }); App.go(`#/buyer/req/${r.id}/suppliers`); };
  }

  // ---------------------------------------------------------------- tab 2
  function tabSuppliers(T, r) {
    const d = r.discovery;
    if (r.status === 'Needs info') { T.innerHTML = '<div class="card alert warn">Waiting for the requester to provide more information.</div>'; return; }
    if (!d) {
      T.innerHTML = `<div class="ai-panel">${aiHead('Agent 2 · Supplier discovery & pre-vetting', '', new Date().toISOString())}
        <p>Agent 2 searches the <b>mock ERP supplier master</b> and the <b>mock B2B directory</b> for up to 10 suppliers that fit the validated specification, then reads simulated qualification results: ${D.VETTING_CHECKS.join(' → ')}.</p>
        <button class="btn ai" id="run2">✦ Run Agent 2 — find &amp; pre-vet vendors</button></div>`;
      App.$('#run2').onclick = () => run2(r);
      return;
    }
    const conf = new Set(r.confirmedVendors || d.shortlist.filter(s => s.include).map(s => s.vendorId));
    const locked = !!(r.rfq && r.rfq.sent);
    T.innerHTML = `
      <div class="ai-panel">${aiHead('Agent 2 · Supplier discovery & pre-vetting', d.evidenceId, d.ts)}
        <p class="small">Returned <b>${d.found}</b> of ${d.requested} requested vendors. ${d.shortlist.filter(s => s.vettingOverall === 'Fail').length ? '<b>Vendors that failed vetting are unticked</b> — Agent 2 recommends excluding them.' : ''} Hover a vetting chip for the simulated check result.</p>
        ${d.shortage && !d.webSearch ? `<div class="alert warn">⚠ <b>${d.found ? 'Shortage' : 'No vendor match in the system'}:</b> ${esc(d.shortage)}
          ${locked ? '' : '<div style="margin-top:8px"><button class="btn ai sm" id="web2">🌐 Search the internet for suppliers</button></div>'}</div>` : ''}
        ${d.webSearch ? `<div class="alert info">🌐 <b>Internet search</b> <span class="sim">SIMULATED RESULTS</span> — query <code>${esc(d.webSearch.query)}</code> added ${d.webSearch.added} unverified supplier(s). Verify live: ${d.webSearch.liveLinks.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)} ↗</a>`).join(' · ')}<br><small class="muted">Internet suppliers must register in the ERP vendor master and pass all seven qualification checks before any award. Evidence ${esc(d.webSearch.evidenceId)}</small></div>` : ''}
        ${traceBox(d.trace.concat(d.webSearch ? d.webSearch.trace : []))}</div>
      <div class="card" style="margin-top:16px">
        <div class="page-head" style="margin:0 0 10px"><h2 class="grow" style="margin:0">Shortlist — buyer confirms</h2>
          <a class="btn sm" href="#/catalogue?cat=${esc(r.category)}&req=${esc(r.id)}">🗂️ Browse ${esc(CAT[r.category].label)} catalogue</a>
          ${locked ? '<span class="pill ok">Locked — RFQ sent</span>' : '<button class="btn sm" id="rerun2">Re-run Agent 2</button>'}</div>
        <div class="table-wrap"><table><thead><tr><th></th><th>Vendor</th><th>Source</th><th>Match</th><th>Why / gaps</th><th>Pre-vetting (simulated)</th></tr></thead><tbody>
        ${d.shortlist.map(s => `<tr class="${s.vettingOverall === 'Fail' ? 'inel' : ''}">
          <td><input type="checkbox" data-v="${esc(s.vendorId)}" ${conf.has(s.vendorId) ? 'checked' : ''} ${locked ? 'disabled' : ''}></td>
          <td><a href="#" data-catv="${esc(s.vendorId)}"><b>${esc(s.name)}</b></a> <small>${s.web ? '🌐' : '🗂️'}</small><br><small class="muted">${esc(s.vendorId)} · ${esc(s.city)} · ★ ${s.rating ?? '—'} · Diversity tier ${s.diversityLevel}</small>${s.web ? `<br><small class="muted">${esc(s.snippet)}</small>` : ''}</td>
          <td><span class="pill ${s.source === 'ERP registered' ? '' : s.web ? 'warn' : 'orange'}">${esc(s.source)}</span></td>
          <td class="nowrap"><b>${s.matchScore}</b><div class="sbar"><i style="width:${s.matchScore}%"></i></div><small class="muted">fit ${s.capabilityFit}%</small></td>
          <td class="small">${s.reasons.slice(0, 4).map(esc).join(' · ')}${s.gaps.length ? `<br><span style="color:var(--bad)">${s.gaps.map(esc).join(' · ')}</span>` : ''}</td>
          <td><div class="vet">${D.VETTING_CHECKS.map(c => `<span class="${s.vetting[c].status.split(' ')[0]}" title="${esc(c + ': ' + s.vetting[c].status + ' — ' + s.vetting[c].detail + ' [' + s.vetting[c].ref + ']')}">${esc(c)}</span>`).join('')}</div>
            <span class="pill ${s.vettingOverall === 'Pass' ? 'ok' : s.vettingOverall === 'Fail' ? 'bad' : 'warn'}" style="margin-top:4px">${esc(s.vettingOverall)}</span></td></tr>`).join('')}
        ${d.shortlist.length ? '' : '<tr><td colspan="6" class="empty">No vendors yet — run the internet search above.</td></tr>'}
        </tbody></table></div>
        <p class="small muted" style="margin:8px 0 0">Click a vendor name to open its product catalogue.</p>
        ${locked ? '' : `<div class="btn-row" style="margin-top:12px"><button class="btn primary" id="confirm">Confirm shortlist (<span id="nconf">${conf.size}</span>) →</button><span class="small muted">Buyer remains accountable for vendor selection; vetting is SIMULATED and full checks remain manual.</span></div>`}
      </div>`;
    App.$$('[data-catv]').forEach(a => a.onclick = (e) => { e.preventDefault(); App.vendorCatalogueModal(d.shortlist.find(x => x.vendorId === a.dataset.catv), r); });
    if (locked) return;
    const w2 = App.$('#web2'); if (w2) w2.onclick = () => run2web(r);
    App.$('#rerun2').onclick = () => run2(r);
    App.$$('[data-v]').forEach(c => c.onchange = () => { App.$('#nconf').textContent = App.$$('[data-v]:checked').length; });
    App.$('#confirm').onclick = () => {
      const ids = App.$$('[data-v]:checked').map(c => c.dataset.v);
      if (!ids.length) return App.toast('Select at least one vendor', 'err');
      const failed = d.shortlist.filter(s => ids.includes(s.vendorId) && s.vettingOverall === 'Fail');
      const go = () => { upd(r, { confirmedVendors: ids }, { action: 'Shortlist confirmed', details: `${ids.length} vendor(s): ${ids.join(', ')}`, evidence: [d.evidenceId] }); App.toast('Shortlist confirmed', 'ok'); App.go(`#/buyer/req/${r.id}/rfq`); };
      if (failed.length) App.modal({ title: 'Include vendors that failed vetting?', body: `<p>${failed.map(f => `<b>${esc(f.name)}</b>`).join(', ')} failed a simulated pre-vetting check. Including them requires a documented override.</p>`, actions: [{ label: 'Cancel' }, { label: 'Override & confirm', cls: 'danger', onClick: go }] });
      else go();
    };
  }
  function run2web(r) {
    const d = r.discovery;
    App.runAgent('Agent 2 · Searching the internet for suppliers', () => A.webSearchVendors(r, d.shortlist)).then(w => {
      const room = Math.max(0, d.requested - d.shortlist.length);
      const add = w.results.slice(0, room);
      const nd = Object.assign({}, d, { shortlist: d.shortlist.concat(add), found: d.shortlist.length + add.length,
        webSearch: { query: w.query, liveLinks: w.liveLinks, evidenceId: w.evidenceId, ts: w.ts, added: add.length, trace: w.trace } });
      nd.shortage = nd.found < d.requested ? `Only ${nd.found} candidate(s) after adding internet results (requested ${d.requested}).` : null;
      upd(r, { discovery: nd, confirmedVendors: null }, { action: 'Agent 2 internet search', details: `“${w.query}” → ${add.length} unverified supplier(s) added`, evidence: [w.evidenceId] });
      App.route();
    }).catch(() => {});
  }
  function run2(r) {
    App.runAgent('Agent 2 · Discovering & pre-vetting suppliers', () => A.discover(r)).then(d => {
      const patch = { discovery: d, confirmedVendors: null };
      if (r.status === 'Submitted') patch.status = 'Sourcing';
      upd(r, patch, { action: 'Agent 2 run', details: `${d.found} vendor(s) found${d.shortage ? ' (shortage)' : ''}`, evidence: [d.evidenceId], notifyRequester: r.status === 'Submitted' ? `${r.id} is now in sourcing` : null });
      App.route();
    }).catch(() => {});
  }

  // ---------------------------------------------------------------- tab 3
  function tabRfq(T, r) {
    if (!r.confirmedVendors || !r.confirmedVendors.length) { T.innerHTML = `<div class="card alert info">Confirm the supplier shortlist first. <a href="#/buyer/req/${esc(r.id)}/suppliers">Go to Suppliers</a></div>`; return; }
    const q = r.rfq;
    if (!q) {
      T.innerHTML = `<div class="ai-panel">${aiHead('Agent 3 · Draft RFQ', '', new Date().toISOString())}
        <p>Agent 3 prepares the RFQ with a <b>unique reference number</b>, an email to the ${r.confirmedVendors.length} confirmed vendor(s), the compliance-document checklist, and a follow-up template.</p>
        <button class="btn ai" id="run3">✦ Run Agent 3 — draft RFQ</button></div>`;
      App.$('#run3').onclick = () => run3(r);
      return;
    }
    T.innerHTML = `
      <div class="ai-panel">${aiHead('Agent 3 · Draft RFQ', q.evidenceId, q.ts)}
        <div class="grid g3">
          <div><small class="muted">RFQ reference</small><div style="font-size:20px;font-weight:800;color:var(--navy)"><code style="font-size:18px">${esc(q.rfqNumber)}</code></div></div>
          <div><small class="muted">Closing date</small><div style="font-size:18px;font-weight:700">${App.day(q.closingDate)}</div></div>
          <div><small class="muted">Status</small><div>${q.sent ? `<span class="pill ok">Sent ${App.dt(q.sent.ts)} (simulated)</span>` : '<span class="pill orange">Draft — awaiting buyer approval</span>'}</div></div>
        </div>${traceBox(q.trace)}</div>
      <div class="card" style="margin-top:16px">
        <div class="tabs"><button class="on" data-t="email">RFQ email</button><button data-t="docs">Compliance checklist</button><button data-t="vendors">Recipients (${q.vendors.length})</button><button data-t="follow">Follow-up</button></div>
        <div data-p="email"><p><b>Subject:</b> ${esc(q.email.subject)}</p><pre>${esc(q.email.body)}</pre></div>
        <div data-p="docs" class="hidden"><ul class="clean">${q.complianceDocs.map(d => `<li>☐ ${esc(d)}</li>`).join('')}</ul></div>
        <div data-p="vendors" class="hidden"><table><thead><tr><th>Vendor</th><th>Email (mock)</th><th>Delivery</th></tr></thead><tbody>${q.vendors.map(v => `<tr><td>${esc(v.name)}</td><td><code>${esc(v.email)}</code></td><td>${q.sent ? '<span class="pill ok">Delivered (simulated)</span>' : '<span class="pill grey">Not sent</span>'}</td></tr>`).join('')}</tbody></table></div>
        <div data-p="follow" class="hidden"><p><b>Subject:</b> ${esc(q.followUp.subject)}</p><pre>${esc(q.followUp.body)}</pre>${(q.followUps || []).map(f => `<p class="small muted">Reminder sent ${App.dt(f.ts)} by ${esc(f.by)} (simulated)</p>`).join('')}</div>
        <div class="btn-row" style="margin-top:14px">
          ${App.mailPicker()}
          ${q.sent ? `<button class="btn" id="reopen">✉ Open RFQ email again</button><button class="btn" id="follow">✉ Send follow-up reminder</button><a class="btn primary" href="#/buyer/req/${esc(r.id)}/price">Next: price check →</a>` : `<button class="btn" id="regen">Regenerate</button><button class="btn primary" id="send">✉ Approve &amp; send RFQ in Outlook →</button>`}</div>
        <p class="small muted" style="margin:8px 0 0">Approving opens a new email in your chosen mail app with the subject, RFQ text and vendor addresses (in BCC, so vendors don't see each other) already filled in. Review it and press <b>Send</b> in Outlook. Demo vendor addresses use the reserved <code>.example</code> domain, so nothing reaches a real company.</p>
      </div>`;
    App.$$('.tabs button').forEach(b => b.onclick = () => { App.$$('.tabs button').forEach(x => x.classList.toggle('on', x === b)); App.$$('[data-p]').forEach(p => p.classList.toggle('hidden', p.dataset.p !== b.dataset.t)); });
    if (q.sent) {
      App.$('#reopen').onclick = () => App.openEmail(rfqEmail(q));
      App.$('#follow').onclick = () => {
        App.openEmail({ to: [App.state.account.username], bcc: q.vendors.map(v => v.email), subject: q.followUp.subject, body: q.followUp.body });
        const f = (q.followUps || []).concat({ ts: new Date().toISOString(), by: App.state.account.name });
        upd(r, { rfq: Object.assign({}, q, { followUps: f }) }, { action: 'RFQ follow-up opened in email client', details: q.rfqNumber });
        App.route();
      };
    } else {
      App.$('#regen').onclick = () => run3(r);
      App.$('#send').onclick = () => {
        App.openEmail(rfqEmail(q));
        upd(r, { rfq: Object.assign({}, q, { sent: { ts: new Date().toISOString(), by: App.state.account.name, vendors: q.vendors.map(v => v.vendorId) } }), status: 'RFQ issued' },
          { action: 'RFQ approved — email opened in ' + App.mailClient(), details: `${q.rfqNumber} → ${q.vendors.length} vendor(s)`, evidence: [q.evidenceId], notifyRequester: `RFQ ${q.rfqNumber} issued to ${q.vendors.length} vendors for ${r.id}` });
        App.route();
      };
    }
  }
  const rfqEmail = (q) => ({ to: [App.state.account.username], bcc: q.vendors.map(v => v.email), subject: q.email.subject, body: q.email.body });
  function run3(r) {
    const vendors = r.discovery.shortlist.filter(s => r.confirmedVendors.includes(s.vendorId));
    const seq = App.api('nextId', 'rfq');
    App.runAgent('Agent 3 · Drafting RFQ & email', () => A.draftRfq(r, vendors, seq, App.state.account.name, r.weights || DEFAULT_WEIGHTS)).then(q => {
      upd(r, { rfq: q }, { action: 'Agent 3 run', details: `RFQ drafted ${q.rfqNumber}`, evidence: [q.evidenceId] });
      App.route();
    }).catch(() => {});
  }

  // ---------------------------------------------------------------- tab 4
  function tabPrice(T, r) {
    const b = r.benchmark;
    if (!b) {
      T.innerHTML = `<div class="ai-panel">${aiHead('Agent 4 · Market price benchmark', '', new Date().toISOString())}
        <p>Agent 4 compares approved reference prices (mock catalogue, mock B2B listings, historical POs) for the same specification. It normalises currency, pack sizes, size/pressure-class differences and price age, and excludes references that are not like-for-like.</p>
        <button class="btn ai" id="run4">✦ Run Agent 4 — benchmark price</button></div>`;
      App.$('#run4').onclick = () => run4(r);
      return;
    }
    T.innerHTML = `
      <div class="ai-panel">${aiHead('Agent 4 · Market price benchmark', b.evidenceId, b.ts)}
        <div class="grid g3">
          <div><small class="muted">Median unit price</small><div style="font-size:22px;font-weight:800">${App.zar(b.median)}</div><small class="muted">per ${esc(b.unit)}, excl. VAT</small></div>
          <div><small class="muted">Estimated total (${esc(b.quantity)} ${esc(b.unit)})</small><div style="font-size:22px;font-weight:800">${App.zar(b.totalEstimate)}</div></div>
          <div><small class="muted">Confidence</small><div><span class="pill ${b.confidence === 'High' ? 'ok' : b.confidence === 'Medium' ? 'warn' : 'bad'}">${esc(b.confidence)}</span></div><small class="muted">${b.rows.filter(x => x.included).length} references used</small></div>
        </div>
        ${b.needsWebSearch ? `<div class="alert warn">⚠ <b>${b.median ? 'Too few' : 'No'} comparable price references in the system</b> for this specification. Agent 4 can search the internet for current price listings.<div style="margin-top:8px"><button class="btn ai sm" id="web4">🌐 Search the internet for prices</button></div></div>` : ''}
        ${b.webSearched ? '<div class="alert info small">🌐 Internet price listings included <span class="sim">SIMULATED</span> — sellers are unverified; treat as indicative only.</div>' : ''}
        ${rangeViz(b, r.quotes)}
        ${traceBox(b.trace)}</div>
      <div class="card" style="margin-top:16px"><div class="page-head" style="margin:0 0 10px"><h2 class="grow" style="margin:0">Traceable price references</h2>${b.webSearched ? '' : '<button class="btn sm" id="web4b">🌐 Include internet listings</button>'}<button class="btn sm" id="rerun4">Re-run Agent 4</button></div>
        <div class="table-wrap"><table><thead><tr><th>Ref</th><th>Description / source</th><th>Date</th><th>Original</th><th>Adjustments</th><th class="right">Normalised</th><th>Used?</th></tr></thead><tbody>
        ${b.rows.map(x => `<tr class="${x.included ? '' : 'inel'}"><td><code>${esc(x.id)}</code></td><td>${x.web ? '<span class="pill warn">🌐 web</span> ' : ''}${esc(x.desc)}<br><small class="muted">${esc(x.source)}</small></td><td class="nowrap">${esc(x.date)}</td><td class="nowrap">${esc(x.original)}</td><td class="small">${x.adjustments.map(esc).join('<br>') || '—'}</td><td class="right nowrap">${x.included ? App.zar(x.normalised) : '—'}</td><td>${x.included ? `<span class="pill ok">${x.exact ? 'Exact' : 'Adjusted'}</span>` : `<span class="pill bad" title="${esc(x.reason)}">Excluded</span><br><small class="muted">${esc(x.reason)}</small>`}</td></tr>`).join('')}
        </tbody></table></div>
        <h3 style="margin-top:14px">Limitations</h3><ul class="clean small">${b.limitations.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
        <div class="btn-row" style="margin-top:12px"><a class="btn primary" href="#/buyer/req/${esc(r.id)}/quotes">Next: quotes &amp; comparison →</a></div></div>`;
    App.$('#rerun4').onclick = () => run4(r);
    ['#web4', '#web4b'].forEach(id => { const el = App.$(id); if (el) el.onclick = () => run4(r, { web: true }); });
  }
  function rangeViz(b, quotes) {
    if (!b.median) return '';
    const qs = (quotes || []).map(q => ({ n: (q.vendorName || q.vendorId).split(' ')[0], p: q.unitPrice * ((q.currency || 'ZAR') === 'USD' ? D.USD_ZAR : 1) }));
    const all = [b.low, b.high, ...qs.map(q => q.p)];
    const lo = Math.min(...all) * 0.95, hi = Math.max(...all) * 1.05;
    const pos = (p) => ((p - lo) / (hi - lo)) * 100;
    return `<div class="range">
      <div class="bar" style="left:${pos(b.low)}%;width:${pos(b.high) - pos(b.low)}%"></div>
      <div class="tick" style="left:${pos(b.median)}%"></div>
      <div class="lbl" style="left:${pos(b.low)}%">low ${App.zar(b.low)}</div><div class="lbl" style="left:${pos(b.median)}%;top:44px;font-weight:700;color:var(--ink)">median</div><div class="lbl" style="left:${pos(b.high)}%">high ${App.zar(b.high)}</div>
      ${qs.map(q => `<div class="q" style="left:${pos(q.p)}%" title="${esc(App.zar(q.p))}">${esc(q.n)}</div>`).join('')}
    </div>${qs.length ? '<p class="small muted" style="margin:14px 0 0">Orange markers: quoted unit prices.</p>' : ''}`;
  }
  function run4(r, opts) {
    App.runAgent(opts && opts.web ? 'Agent 4 · Searching the internet for prices' : 'Agent 4 · Benchmarking market price', () => A.benchmark(r, opts || {})).then(b => {
      upd(r, { benchmark: b }, { action: opts && opts.web ? 'Agent 4 run (with internet search)' : 'Agent 4 run', details: `Median ${App.zar(b.median)} / ${b.unit} (${b.confidence})`, evidence: [b.evidenceId] });
      App.route();
    }).catch(() => {});
  }


  // ---------------------------------------------------------------- tab 5
  function tabQuotes(T, r) {
    if (!r.rfq || !r.rfq.sent) { T.innerHTML = `<div class="card alert info">Send the RFQ first. <a href="#/buyer/req/${esc(r.id)}/rfq">Go to RFQ</a></div>`; return; }
    const quotes = r.quotes || [];
    const w = r.weights || DEFAULT_WEIGHTS;
    const evs = r.evaluations || [];
    const ev = evs[evs.length - 1];
    const prev = evs[evs.length - 2];
    const pending = r.confirmedVendors.filter(v => !quotes.some(q => q.vendorId === v));
    const vname = (id) => (r.discovery.shortlist.find(s => s.vendorId === id) || {}).name || id;
    const locked = ['In compliance review', ...CLOSED].includes(r.status);
    T.innerHTML = `
      ${!r.benchmark ? `<div class="alert warn">Agent 4 has not run yet — Agent 5 will run the price benchmark automatically before comparing.</div>` : ''}
      <div class="card">
        <h2>Vendor responses <span class="muted small">(${quotes.length} received · ${pending.length} outstanding)</span></h2>
        ${locked ? '' : `<div class="drop" id="drop"><b>Upload vendor quotations</b> — drop .json or .csv files here or
          <label class="btn sm" style="display:inline-flex;margin:0 6px">Choose files<input type="file" id="file" accept=".json,.csv" multiple hidden></label>
          <div class="small muted" style="margin-top:6px">Sample files are in <code>sample-data/quotes/</code>. Each upload re-runs Agent 5.</div></div>
          <div class="btn-row" style="margin-top:10px"><select id="simv" style="width:auto;margin:0">${pending.map(v => `<option value="${esc(v)}">${esc(vname(v))}</option>`).join('') || '<option value="">All vendors have responded</option>'}</select>
            <button class="btn sm" id="sim" ${pending.length ? '' : 'disabled'}>Simulate a vendor response</button></div>`}
        ${quotes.length ? `<div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>Quote</th><th>Vendor</th><th class="right">Unit</th><th>Incoterm</th><th>Lead</th><th>Pay / valid / warranty</th><th>Certs</th><th>Source</th>${locked ? '' : '<th></th>'}</tr></thead><tbody>
          ${quotes.map(q => `<tr><td><code>${esc(q.id)}</code><br><small class="muted">${App.dt(q.received)}</small></td><td>${esc(q.vendorName)}</td><td class="right nowrap">${esc(q.currency)} ${Number(q.unitPrice).toLocaleString('en-ZA')}</td><td>${esc(q.incoterm)}</td><td>${esc(q.leadTimeDays)} d</td><td class="small">${esc(q.paymentTermsDays)} d / ${esc(q.validityDays)} d / ${esc(q.warrantyMonths)} m</td><td>${q.includesCertificates === false ? '<span class="pill warn">Excluded</span>' : '<span class="pill ok">Incl.</span>'}</td><td class="small">${esc(q.source || 'Upload')}</td>${locked ? '' : `<td><button class="btn sm danger" data-del="${esc(q.id)}">✕</button></td>`}</tr>`).join('')}
        </tbody></table></div>` : ''}
      </div>
      <div class="card"><h3>Buyer-approved scoring weights</h3>
        <div class="weights">${[['cost', 'Cost'], ['fit', 'Technical & compliance fit'], ['lead', 'Lead time'], ['terms', 'Commercial terms']].map(([k, l]) => `<label>${l}<input type="number" min="0" max="100" data-w="${k}" value="${w[k]}" ${locked ? 'disabled' : ''}></label>`).join('')}</div>
        <div class="btn-row" style="margin-top:8px"><span class="small muted" id="wsum">Total ${w.cost + w.fit + w.lead + w.terms}%</span>${locked ? '' : `<button class="btn sm" id="applyw" ${quotes.length ? '' : 'disabled'}>Apply weights &amp; re-run Agent 5</button>`}</div>
        <p class="small muted" style="margin:6px 0 0">Scores use a fixed, deterministic formula; the AI only explains the result. Changing weights is audited.</p></div>
      ${ev ? evaluationHtml(r, ev, prev) : '<div class="card empty">Upload or simulate at least one quotation to run Agent 5.</div>'}
      ${evs.length ? `<div class="card"><h3>Agent 5 run history</h3><table><thead><tr><th>#</th><th>Time</th><th>Trigger</th><th>Recommended</th><th>Evidence</th></tr></thead><tbody>${evs.slice().reverse().map((e, i) => `<tr><td>${evs.length - i}</td><td class="nowrap">${App.dt(e.ts)}</td><td class="small">${esc(e.trigger)}</td><td>${esc(e.recommendedVendorName || '—')}</td><td><code class="small">${esc(e.evidenceId)}</code></td></tr>`).join('')}</tbody></table></div>` : ''}`;

    App.$$('[data-w]').forEach(i => i.oninput = () => { const s = App.$$('[data-w]').reduce((a, x) => a + (+x.value || 0), 0); App.$('#wsum').textContent = `Total ${s}%` + (s !== 100 ? ' — will be normalised' : ''); });
    const best = App.$('#to-decision'); if (best) best.onclick = () => App.go(`#/buyer/req/${r.id}/decision`);
    App.$$('.row-toggle').forEach(t => t.onclick = () => { const d = App.$('#det-' + t.dataset.q); d.classList.toggle('hidden'); });
    if (locked) return;
    const applyw = App.$('#applyw');
    if (applyw) applyw.onclick = () => {
      const nw = {}; App.$$('[data-w]').forEach(i => { nw[i.dataset.w] = Math.max(0, +i.value || 0); });
      if (!Object.values(nw).some(x => x > 0)) return App.toast('At least one weight must be > 0', 'err');
      evaluateAndSave(Object.assign({}, r, { weights: nw }), `Weights changed to cost ${nw.cost} / fit ${nw.fit} / lead ${nw.lead} / terms ${nw.terms}`, { weights: nw });
    };
    App.$('#sim').onclick = () => {
      const vid = App.$('#simv').value; if (!vid) return;
      const raw = A.simulateQuote(r, vid, quotes.length + 1);
      addQuotes(r, [raw], `Simulated response from ${raw.vendorName}`);
    };
    App.$$('[data-del]').forEach(b => b.onclick = () => {
      const left = quotes.filter(q => q.id !== b.dataset.del);
      if (!left.length) { upd(r, { quotes: [], status: 'RFQ issued' }, { action: 'Quote removed', details: b.dataset.del }); return App.route(); }
      evaluateAndSave(Object.assign({}, r, { quotes: left }), `Quote ${b.dataset.del} removed`, { quotes: left });
    });
    const file = App.$('#file'); const drop = App.$('#drop');
    file.onchange = () => readFiles(r, file.files);
    ['dragenter', 'dragover'].forEach(ev2 => drop.addEventListener(ev2, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev2 => drop.addEventListener(ev2, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => readFiles(r, e.dataTransfer.files));
  }

  function readFiles(r, files) {
    const arr = Array.from(files || []);
    if (!arr.length) return;
    Promise.all(arr.map(f => new Promise(res => { const fr = new FileReader(); fr.onload = () => res({ name: f.name, text: fr.result }); fr.onerror = () => res({ name: f.name, text: '' }); fr.readAsText(f); }))).then(list => {
      const raws = [];
      list.forEach(({ name, text }) => {
        try {
          if (/\.csv$/i.test(name)) A.parseCsv(text).forEach(x => raws.push(Object.assign(x, { source: 'Upload: ' + name })));
          else { const j = JSON.parse(text); (Array.isArray(j) ? j : [j]).forEach(x => raws.push(Object.assign(x, { source: 'Upload: ' + name }))); }
        } catch (e) { App.toast(`Could not read ${name}: ${e.message}`, 'err'); }
      });
      if (raws.length) addQuotes(r, raws, `Uploaded ${list.map(l => l.name).join(', ')}`);
    });
  }

  function addQuotes(r, raws, trigger) {
    const quotes = (r.quotes || []).slice();
    const added = [];
    raws.forEach(raw => {
      const { quote, errors } = A.normaliseQuote(raw, r);
      if (errors.length) { App.toast(`Quote rejected: ${errors.join('; ')}`, 'err'); return; }
      if (!quote.rfqReference) quote.rfqReference = r.rfq.rfqNumber;
      quote.id = 'Q-' + String(App.api('nextId', 'quote')).padStart(4, '0');
      quote.received = new Date().toISOString();
      const i = quotes.findIndex(q => q.vendorId === quote.vendorId);
      if (i >= 0) { quote.revisionOf = quotes[i].id; quotes[i] = quote; App.toast(`${quote.vendorName}: revised quote replaces ${quote.revisionOf}`); }
      else quotes.push(quote);
      added.push(quote.vendorName);
    });
    if (!added.length) return;
    let base = Object.assign({}, r, { quotes });
    const patch = { quotes };
    if (!base.benchmark) { const b = A.benchmark(base); base.benchmark = b; patch.benchmark = b; }
    evaluateAndSave(base, `${trigger} → ${added.join(', ')}`, patch);
  }

  function evaluateAndSave(r, trigger, patch) {
    const w = r.weights || DEFAULT_WEIGHTS;
    App.runAgent('Agent 5 · Comparing quotations', () => A.evaluate(r, r.quotes, w, trigger, getBudgetSafe())).then(ev => {
      const evaluations = (r.evaluations || []).concat(ev);
      const status = ev.recommendedVendorId ? 'Recommended' : 'Quotes received';
      upd(r, Object.assign({}, patch, { evaluations, status }), {
        action: 'Agent 5 run', details: `${trigger} | recommended: ${ev.recommendedVendorName || 'none'}`, evidence: [ev.evidenceId, r.benchmark && r.benchmark.evidenceId].filter(Boolean),
        notifyRequester: r.status !== status && status === 'Recommended' ? `${r.id}: quotations evaluated — buyer reviewing recommendation` : null
      });
      App.toast(ev.recommendedVendorName ? `Agent 5 recommends ${ev.recommendedVendorName}` : 'No eligible quotation', 'ok');
      App.route();
    }).catch(() => {});
  }

  function evaluationHtml(r, ev, prev) {
    const prevRank = {}; (prev ? prev.rows : []).forEach(x => { prevRank[x.vendorId] = x.rank; });
    const best = ev.rows.find(x => x.vendorId === ev.recommendedVendorId);
    const locked = ['In compliance review', ...CLOSED].includes(r.status);
    const delta = (x) => { const p = prevRank[x.vendorId]; if (!prev || !x.rank) return ''; if (p == null) return '<span class="pill ai">new</span>'; if (p > x.rank) return `<span style="color:var(--ok)">▲${p - x.rank}</span>`; if (p < x.rank) return `<span style="color:var(--bad)">▼${x.rank - p}</span>`; return ''; };
    return `
      ${best ? `<div class="best-card" style="margin-top:16px">
        ${aiHead('Agent 5 · Recommendation', ev.evidenceId, ev.ts)}
        <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div class="score-ring" style="--p:${best.total}"><span>${Math.round(best.total)}</span></div>
          <div class="grow" style="flex:1"><small class="muted">Recommended vendor (advisory)</small><div style="font-size:20px;font-weight:800">${esc(best.vendorName)}</div>
          <div class="small">Delivered ${App.zar(best.delivered)} · unit ${App.zar(best.unitZar)}${best.vsBench != null ? ` (${best.vsBench >= 0 ? '+' : ''}${best.vsBench}% vs median)` : ''} · ${best.leadTimeDays} days · ${esc(best.incoterm)}</div></div>
          ${locked ? '' : '<button class="btn primary" id="to-decision">Review &amp; decide →</button>'}</div>
        <div class="alert ai" style="margin-top:12px">${esc(ev.explanation)}</div>
        ${ev.budgetCheck ? `<div class="alert ${ev.budgetCheck.within ? 'ok' : 'bad'}">💰 <b>Budget check (${esc(ev.budgetCheck.fy)}, read-only):</b> ${App.zar(ev.budgetCheck.delivered)} against ${App.zar(ev.budgetCheck.available)} available for ${esc(ev.budgetCheck.category)} — ${ev.budgetCheck.within ? `${App.zar(ev.budgetCheck.remainingAfter)} would remain.` : `<b>over by ${App.zar(-ev.budgetCheck.remainingAfter)}</b>; a budget exception is needed at decision time.`}</div>` : ''}
        <div class="grid g3">
          <div><h3>❓ Points needing clarification</h3><ul class="clean small">${best.clarifications.map(x => `<li>${esc(x)}</li>`).join('') || '<li>None</li>'}</ul></div>
          <div><h3>🤝 Negotiation factors</h3><ul class="clean small">${best.negotiation.map(x => `<li>${esc(x)}</li>`).join('') || '<li>None</li>'}</ul></div>
          <div><h3>🕳 Potential loopholes</h3><ul class="clean small">${best.loopholes.map(x => `<li>${esc(x)}</li>`).join('') || '<li>None found</li>'}</ul></div>
        </div>${traceBox(ev.trace)}</div>` : '<div class="card alert warn">No eligible quotation to recommend.</div>'}
      <div class="card" style="margin-top:16px"><h2>Comparison matrix <span class="muted small">— run ${App.dt(ev.ts)} · weights cost ${ev.weights.cost} / fit ${ev.weights.fit} / lead ${ev.weights.lead} / terms ${ev.weights.terms}</span></h2>
        <div class="table-wrap"><table><thead><tr><th>#</th><th>Vendor</th><th>Vetting</th><th class="right">Delivered cost</th><th class="right">vs median</th><th>Cost</th><th>Fit</th><th>Lead</th><th>Terms</th><th>Total</th><th></th></tr></thead><tbody>
        ${ev.rows.map(x => `<tr class="${x.vendorId === ev.recommendedVendorId ? 'best' : ''} ${x.eligible ? '' : 'inel'}">
          <td class="nowrap"><b>${x.rank || '—'}</b> ${delta(x)}</td><td><b>${esc(x.vendorName)}</b>${x.flags.length ? `<br><small style="color:var(--bad)">${x.flags.map(esc).join(' · ')}</small>` : ''}</td>
          <td><span class="pill ${x.vetting === 'Pass' ? 'ok' : x.vetting === 'Fail' ? 'bad' : 'warn'}">${esc(x.vetting)}</span></td>
          <td class="right nowrap">${App.zar(x.delivered)}${x.adds.length ? '<br><small class="muted">incl. adjustments</small>' : ''}</td>
          <td class="right">${x.vsBench == null ? '—' : (x.vsBench >= 0 ? '+' : '') + x.vsBench + '%'}</td>
          ${['costScore', 'fit', 'leadScore', 'terms'].map(k => `<td style="min-width:70px"><small>${Math.round(x[k])}</small><div class="sbar"><i style="width:${x[k]}%"></i></div></td>`).join('')}
          <td><b>${x.eligible ? x.total : 'Ineligible'}</b></td><td><button class="btn sm row-toggle" data-q="${esc(x.quoteId)}">Details</button></td></tr>
          <tr id="det-${esc(x.quoteId)}" class="hidden"><td></td><td colspan="10" class="small">
            <b>Cost build-up:</b> goods ${App.zar(x.goods)} + delivery ${App.zar(x.delivery)}${x.certCost ? ' + certificates ' + App.zar(x.certCost) : ''} = <b>${App.zar(x.delivered)}</b>${x.adds.length ? ' — ' + x.adds.map(esc).join('; ') : ''}<br>
            <b>Spec deviations:</b> ${x.deviations.map(esc).join('; ') || 'none'} · <b>Missing docs:</b> ${x.missingDocs.map(esc).join(', ') || 'none'}<br>
            <b>Clarify:</b> ${x.clarifications.map(esc).join('; ') || '—'}<br><b>Negotiate:</b> ${x.negotiation.map(esc).join('; ') || '—'}<br><b>Loopholes:</b> ${x.loopholes.map(esc).join('; ') || '—'}</td></tr>`).join('')}
        </tbody></table></div></div>`;
  }

  // ------------------------------------------------------------ budget (read-only for buyers)
  function getBudgetSafe() { try { return App.api('getBudget'); } catch (e) { return null; } }
  App.budgetCardHtml = (cat, amount, opts = {}) => {
    const b = getBudgetSafe(); if (!b) return '';
    const u = b.usage[cat]; if (!u) return '';
    const pct = (x) => (u.allocated ? Math.max(0, Math.min(100, (x / u.allocated) * 100)) : 0);
    const after = u.available - (amount || 0);
    const over = amount != null && after < 0;
    const warn = u.usedPct >= b.threshold;
    return `<div class="card budget-card ${over ? 'over' : ''}">
      <div class="page-head" style="margin:0 0 6px"><h3 class="grow" style="margin:0">💰 ${esc(CAT[cat].label)} budget · ${esc(b.fy)}</h3><span class="pill grey" title="Budgets are set by the Administrator">🔒 Set by Admin${App.has(global.MockEntra.ROLE.ADMIN) ? '' : ' — view only'}</span></div>
      <div class="bbar"><i class="c" style="width:${pct(u.committed)}%" title="Committed ${App.zar(u.committed)}"></i><i class="p" style="width:${pct(u.pending)}%" title="Pending ${App.zar(u.pending)}"></i>${amount != null ? `<i class="t" style="width:${Math.min(100 - pct(u.committed) - pct(u.pending), pct(amount))}%" title="This purchase ${App.zar(amount)}"></i>` : ''}</div>
      <div class="grid g4 small" style="margin-top:8px;gap:8px">
        <div><span class="muted">Allocated</span><br><b>${App.zar(u.allocated)}</b></div>
        <div><span class="muted">Committed (approved)</span><br><b>${App.zar(u.committed)}</b></div>
        <div><span class="muted">Pending (in compliance)</span><br><b>${App.zar(u.pending)}</b></div>
        <div><span class="muted">Available</span><br><b style="color:${u.available < 0 ? 'var(--bad)' : 'inherit'}">${App.zar(u.available)}</b></div>
      </div>
      ${amount != null ? `<div class="alert ${over ? 'bad' : warn ? 'warn' : 'ok'}" style="margin:10px 0 0">${over ? `✕ <b>Over budget:</b> this purchase (${App.zar(amount)}) exceeds the available ${esc(CAT[cat].label)} budget by <b>${App.zar(-after)}</b>. A budget exception and justification are required.` : `✔ This purchase (${App.zar(amount)}) fits. ${App.zar(after)} would remain${warn ? ` — note: category already at ${u.usedPct}% (alert threshold ${b.threshold}%).` : '.'}`}</div>` : ''}
      ${opts.note ? `<p class="small muted" style="margin:8px 0 0">${opts.note}</p>` : ''}</div>`;
  };

  // ------------------------------------------------------------ invoice
  const VAT = 0.15;
  function buildInvoice(r, dec, seq) {
    const ev = r.evaluations[r.evaluations.length - 1];
    const row = ev.rows.find(x => x.vendorId === dec.vendorId) || {};
    const q = (r.quotes || []).find(x => x.vendorId === dec.vendorId) || {};
    const v = (r.discovery.shortlist || []).find(x => x.vendorId === dec.vendorId) || {};
    const cat = CAT[r.category];
    const issued = new Date();
    const due = new Date(issued.getTime() + (q.paymentTermsDays || 30) * 86400000);
    const lines = [{ desc: `${cat.label} — ${cat.fields.map(f => r.specs[f.key]).filter(Boolean).join(', ')}`, qty: r.quantity, unit: cat.unit, price: row.unitZar, amount: row.goods }];
    if (row.delivery) lines.push({ desc: `Delivery / freight to ${r.site} (${q.incoterm || '—'})`, qty: 1, unit: 'lot', price: row.delivery, amount: row.delivery });
    if (row.certCost) lines.push({ desc: 'Test certificates (excluded from unit price in quotation)', qty: 1, unit: 'lot', price: row.certCost, amount: row.certCost });
    const subtotal = lines.reduce((a, l) => a + l.amount, 0);
    return {
      number: `INV-${issued.getFullYear()}-${String(seq).padStart(5, '0')}`, issued: issued.toISOString(), due: due.toISOString(),
      vendor: { id: dec.vendorId, name: dec.vendorName, email: v.email || '', city: v.city || '' },
      billTo: ['Purchasing organization (demo entity)', 'Accounts Payable · Supply Chain', r.site],
      refs: { request: r.id, rfq: r.rfq && r.rfq.rfqNumber, quote: q.id, decision: dec.evaluationId, requester: r.requesterName, buyer: App.state.account.name },
      paymentTerms: `${q.paymentTermsDays || 30} days from invoice`, lines, subtotal, vat: subtotal * VAT, total: subtotal * (1 + VAT),
      requesterUpn: r.requesterUpn
    };
  }
  const R2 = (n) => 'R ' + Number(n || 0).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function invoiceInner(inv) {
    return `<div class="inv">
      <div class="inv-wm">SIMULATED · NOT A TAX INVOICE</div>
      <div class="inv-head"><div><div class="inv-title">PRO-FORMA INVOICE</div><div class="inv-sub">Generated from the approved quotation · SupplyFlow demo</div></div>
        <table class="inv-meta"><tr><td>Invoice no.</td><td><b>${esc(inv.number)}</b></td></tr><tr><td>Date</td><td>${App.day(inv.issued)}</td></tr><tr><td>Due</td><td>${App.day(inv.due)}</td></tr><tr><td>Terms</td><td>${esc(inv.paymentTerms)}</td></tr></table></div>
      <div class="inv-parties"><div><small>SUPPLIER</small><b>${esc(inv.vendor.name)}</b><br>${esc(inv.vendor.city)}<br>${esc(inv.vendor.email)}<br><small>Vendor ID ${esc(inv.vendor.id)}</small></div>
        <div><small>BILL TO / DELIVER TO</small>${inv.billTo.map(esc).join('<br>')}</div>
        <div><small>REFERENCES</small>Request ${esc(inv.refs.request)}<br>RFQ ${esc(inv.refs.rfq)}<br>Quote ${esc(inv.refs.quote)}<br>Buyer ${esc(inv.refs.buyer)}</div></div>
      <table class="inv-lines"><thead><tr><th>#</th><th>Description</th><th>Qty</th><th>Unit</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>
        ${inv.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.desc)}</td><td>${esc(l.qty)}</td><td>${esc(l.unit)}</td><td>${R2(l.price)}</td><td>${R2(l.amount)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="5">Subtotal (excl. VAT)</td><td>${R2(inv.subtotal)}</td></tr><tr><td colspan="5">VAT 15%</td><td>${R2(inv.vat)}</td></tr><tr class="tot"><td colspan="5">TOTAL (ZAR)</td><td>${R2(inv.total)}</td></tr></tfoot></table>
      <p class="inv-note">Prices per the approved quotation ${esc(inv.refs.quote)} and decision evidence ${esc(inv.refs.decision)}. In production, a purchase order is raised in the ERP and the supplier submits its own tax invoice on delivery; this pro-forma lets the supplier confirm the amounts.</p></div>`;
  }
  const INV_CSS = `.inv{position:relative;font-family:Segoe UI,Arial,sans-serif;color:#1b2430;font-size:13px;background:#fff;padding:28px;border:1px solid #dbe4ec;border-radius:10px;overflow:hidden}.inv-wm{position:absolute;top:42%;left:-10%;width:120%;text-align:center;transform:rotate(-18deg);font-size:40px;font-weight:800;color:rgba(192,57,43,.09);pointer-events:none}.inv-head{display:flex;justify-content:space-between;gap:20px;border-bottom:3px solid #164c79;padding-bottom:12px}.inv-title{font-size:24px;font-weight:800;color:#164c79}.inv-sub{color:#596979;font-size:12px}.inv-meta td{padding:2px 8px;border:0}.inv-parties{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin:16px 0}.inv-parties small{display:block;color:#596979;font-size:10px;letter-spacing:.08em;margin-bottom:3px}.inv-lines{width:100%;border-collapse:collapse}.inv-lines th,.inv-lines td{padding:7px 8px;border-bottom:1px solid #dbe4ec;text-align:left}.inv-lines th:nth-child(n+3),.inv-lines td:nth-child(n+3){text-align:right;white-space:nowrap}.inv-lines tfoot td{text-align:right}.inv-lines tr.tot td{font-weight:800;font-size:15px;border-top:2px solid #164c79}.inv-note{color:#596979;font-size:11px;margin-top:14px}`;
  function invoiceDoc(inv) { return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(inv.number)}</title><style>body{margin:24px;background:#fff}${INV_CSS}@media print{.inv{border:0}}</style></head><body>${invoiceInner(inv)}</body></html>`; }
  function invoiceEmail(inv) {
    const pad = (t, n) => (t + ' '.repeat(n)).slice(0, n);
    return {
      to: [inv.vendor.email], cc: [inv.requesterUpn, App.state.account.username].filter(Boolean),
      subject: `${inv.number} | Pro-forma invoice for ${inv.refs.rfq} | ${inv.refs.request}`,
      body: `Dear ${inv.vendor.name},

Your quotation ${inv.refs.quote} for ${inv.refs.rfq} has passed our compliance review. Please find the pro-forma invoice below and confirm the amounts and delivery date by return email.

INVOICE ${inv.number}   Date: ${App.day(inv.issued)}   Due: ${App.day(inv.due)}   Terms: ${inv.paymentTerms}
Deliver to: ${inv.billTo[2]}

${inv.lines.map((l, i) => `${i + 1}. ${l.desc}\n   ${l.qty} ${l.unit} x ${R2(l.price)} = ${R2(l.amount)}`).join('\n')}

${pad('Subtotal (excl. VAT):', 24)}${R2(inv.subtotal)}
${pad('VAT 15%:', 24)}${R2(inv.vat)}
${pad('TOTAL (ZAR):', 24)}${R2(inv.total)}

References: request ${inv.refs.request} · RFQ ${inv.refs.rfq} · quote ${inv.refs.quote}

Kind regards,
${App.state.account.name}
Procurement — Supply Chain
[SIMULATED — demo only, not a tax invoice]`
    };
  }
  App.showInvoice = (r) => {
    const inv = r.invoice;
    const m = App.modal({ title: `Invoice ${inv.number}`, wide: true, body: `<style>${INV_CSS}</style>${invoiceInner(inv)}<div class="btn-row" style="margin-top:14px">${App.mailPicker()}<button class="btn primary" id="inv-mail">✉ Email invoice to supplier</button><button class="btn" id="inv-print">🖨 Print / save PDF</button><button class="btn" id="inv-dl">⬇ Download (.html)</button></div>` });
    m.el.querySelector('#inv-mail').onclick = () => { App.openEmail(invoiceEmail(inv)); try { upd(r, {}, { action: 'Invoice emailed (opened in ' + App.mailClient() + ')', details: inv.number }); } catch (e) { /* ignore */ } };
    m.el.querySelector('#inv-print').onclick = () => { const w = global.open('', '_blank'); if (!w) return App.toast('Pop-up blocked — allow pop-ups to print', 'err'); w.document.write(invoiceDoc(inv)); w.document.close(); w.focus(); setTimeout(() => w.print(), 300); };
    m.el.querySelector('#inv-dl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([invoiceDoc(inv)], { type: 'text/html' })); a.download = inv.number + '.html'; a.click(); };
  };

  // ---------------------------------------------------------------- tab 6
  const REJECT_CATS = ['Technical non-conformance', 'HSE / safety concern', 'Cyber / IT security risk', 'Commercial terms or price', 'Conflict of interest declared', 'Budget or approval authority', 'Vendor vetting / compliance documents', 'Other'];
  function tabDecision(T, r) {
    const evs = r.evaluations || [];
    const ev = evs[evs.length - 1];
    if (!ev) { T.innerHTML = `<div class="card alert info">Run the quote comparison first. <a href="#/buyer/req/${esc(r.id)}/quotes">Go to Quotes</a></div>`; return; }
    const dec = r.decision;
    const elig = ev.rows.filter(x => x.eligible);
    if (!dec) {
      const budget = getBudgetSafe();
      const avail = budget && budget.usage[r.category] ? budget.usage[r.category].available : Infinity;
      T.innerHTML = `
        <div class="alert info">🧑‍⚖️ <b>The buyer decides.</b> Agent 5's recommendation is advisory. Recording a decision routes the file to the manual compliance gates; nothing is awarded automatically.</div>
        <div class="card"><h2>Buyer decision</h2>
          <label class="f">Preferred vendor<select id="dv">${elig.map(x => `<option value="${esc(x.vendorId)}" data-amt="${x.delivered}" ${x.vendorId === ev.recommendedVendorId ? 'selected' : ''}>${esc(x.vendorName)} — score ${x.total} — ${App.zar(x.delivered)}${x.vendorId === ev.recommendedVendorId ? ' (AI recommended)' : ''}</option>`).join('')}</select></label>
          <div id="dbudget"></div>
          <label class="f" id="bex-wrap" style="display:none;gap:8px;align-items:center"><input type="checkbox" id="bex"> I request a <b>budget exception</b> (routed to the Commercial and Final Approval gates)</label>
          <label class="f">Justification <span class="hint">(required if you deviate from the recommendation or exceed the budget)</span><textarea id="dj" placeholder="e.g. Agree with recommendation; negotiate volume discount and confirm delivery date."></textarea></label>
          <div class="btn-row"><button class="btn primary" id="dsub">Record decision &amp; send to compliance →</button></div></div>`;
      const showBudget = () => {
        const amt = +App.$('#dv').selectedOptions[0].dataset.amt;
        App.$('#dbudget').innerHTML = App.budgetCardHtml(r.category, amt);
        App.$('#bex-wrap').style.display = amt > avail ? 'flex' : 'none';
      };
      App.$('#dv').onchange = showBudget; showBudget();
      App.$('#dsub').onclick = () => {
        const vid = App.$('#dv').value; const just = App.$('#dj').value.trim();
        const followed = vid === ev.recommendedVendorId;
        const row = ev.rows.find(x => x.vendorId === vid);
        const over = row.delivered > avail;
        if (!followed && just.length < 10) return App.toast('Please justify deviating from the AI recommendation', 'err');
        if (over && (!App.$('#bex').checked || just.length < 10)) return App.toast('This exceeds the available budget: tick “budget exception” and add a justification', 'err');
        const gates = GATES.map(g => ({ name: g, status: 'Pending' }));
        upd(r, { decision: { vendorId: vid, vendorName: row.vendorName, total: row.total, delivered: row.delivered, justification: just, followedAI: followed, budgetException: over, ts: new Date().toISOString(), by: App.state.account.name, evaluationId: ev.evidenceId, status: 'In compliance review' }, gates, status: 'In compliance review' },
          { action: 'Buyer decision recorded', details: `${row.vendorName} ${App.zar(row.delivered)} (${followed ? 'followed' : 'deviated from'} AI recommendation${over ? '; BUDGET EXCEPTION' : ''})`, evidence: [ev.evidenceId], notifyRequester: `${r.id}: preferred vendor selected — now in compliance review` });
        App.route();
      };
      return;
    }
    const gates = r.gates || [];
    const next = gates.findIndex(g => g.status === 'Pending');
    const rejected = gates.some(g => g.status === 'Rejected');
    T.innerHTML = `
      <div class="card"><h2>Buyer decision</h2>
        <p><b>${esc(dec.vendorName)}</b> · score ${dec.total} · delivered ${App.zar(dec.delivered)} · ${dec.followedAI ? '<span class="pill ok">Followed AI recommendation</span>' : '<span class="pill warn">Deviated from AI recommendation</span>'} ${dec.budgetException ? '<span class="pill bad">Budget exception</span>' : ''}</p>
        <p class="small">${esc(dec.justification || '—')}</p><p class="small muted">Recorded by ${esc(dec.by)} · ${App.dt(dec.ts)} · based on <code>${esc(dec.evaluationId)}</code></p></div>
      ${App.budgetCardHtml(r.category, r.status === 'In compliance review' ? null : null, { note: r.status === 'Approved (manual)' ? 'This purchase is now counted as committed spend.' : r.status === 'In compliance review' ? 'This purchase is counted as pending spend while it is in compliance review.' : '' })}
      <div class="card"><h2>Manual compliance gates <span class="muted small">— outside AI</span></h2>
        <p class="small muted">Technical → HSE → Cyber → Commercial → Conflict of Interest → Final Approval. In production each gate is actioned by its own team/role; in this demo the buyer clicks through them. A rejection needs a reason, which is sent to the requester.</p>
        <div class="gates">${gates.map((g, i) => `<div class="gate ${g.status}"><b>${i + 1}. ${esc(g.name)}</b>${esc(g.status)}${g.by ? `<br><small>${esc(g.by)}<br>${App.dt(g.ts)}</small>` : ''}${g.reason ? `<br><small><b>${esc(g.category)}:</b> ${esc(g.reason)}</small>` : ''}
          ${i === next && !rejected ? `<div class="btn-row" style="margin-top:6px"><button class="btn sm" data-g="${i}" data-s="Approved">✔</button><button class="btn sm danger" data-g="${i}" data-s="Rejected">✕</button></div>` : ''}</div>`).join('')}</div>
        ${r.status === 'Approved (manual)' ? '<div class="alert ok" style="margin-top:12px">✔ All gates approved manually. The pro-forma invoice below was generated automatically.</div>' : ''}
        ${rejected && r.rejection ? `<div class="alert bad" style="margin-top:12px"><b>Rejected at ${esc(r.rejection.gate)}</b> — ${esc(r.rejection.category)}: ${esc(r.rejection.reason)}<br><small>The requester has been notified with this reasoning.</small></div>` : ''}</div>
      ${r.invoice ? `<div class="card"><h2 style="margin:0">🧾 Invoice ${esc(r.invoice.number)}</h2><div class="small muted">Generated automatically ${App.dt(r.invoice.issued)} · ${esc(r.invoice.vendor.name)} · total incl. VAT <b>${R2(r.invoice.total)}</b></div>
        <div class="btn-row" style="margin-top:12px">${App.mailPicker()}<button class="btn" id="inv-view">View invoice</button><button class="btn primary" id="inv-send">✉ Email invoice to supplier</button></div></div>` : ''}`;
    if (r.invoice) {
      App.$('#inv-view').onclick = () => App.showInvoice(r);
      App.$('#inv-send').onclick = () => { App.openEmail(invoiceEmail(r.invoice)); upd(r, {}, { action: 'Invoice emailed (opened in ' + App.mailClient() + ')', details: r.invoice.number }); };
    }
    App.$$('[data-g]').forEach(b => b.onclick = () => {
      const i = +b.dataset.g, s = b.dataset.s;
      const by = App.state.account.name + ' (demo)', ts = new Date().toISOString();
      if (s === 'Rejected') {
        App.modal({ title: `Reject at ${GATES[i]} gate`, body: `<p class="small">The requester (${esc(r.requesterName)}) will receive this reasoning. Be specific and factual.</p>
          <label class="f">Reason category<select id="rc">${REJECT_CATS.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
          <label class="f">Reasoning *<textarea id="rr" placeholder="e.g. Supplier's HSE file does not cover confined-space work required for this installation."></textarea></label>
          <label class="f">What the requester can do next <span class="hint">(optional)</span><textarea id="rn" style="min-height:60px" placeholder="e.g. Procurement will re-source with the next-ranked vendor; no action needed from you."></textarea></label>`,
          actions: [{ label: 'Cancel' }, { label: 'Reject & notify requester', cls: 'danger', onClick: (el) => {
            const reason = el.querySelector('#rr').value.trim();
            if (reason.length < 15) { App.toast('Please give a clear reason (at least 15 characters)', 'err'); return false; }
            const category = el.querySelector('#rc').value, nextSteps = el.querySelector('#rn').value.trim();
            const ng = gates.map((g, j) => j === i ? Object.assign({}, g, { status: 'Rejected', by, ts, category, reason }) : g);
            upd(r, { gates: ng, status: 'Rejected', decision: Object.assign({}, dec, { status: 'Rejected' }), rejection: { gate: GATES[i], category, reason, nextSteps, by, ts, vendorName: dec.vendorName } },
              { action: `Compliance gate ${GATES[i]}: Rejected`, details: `${category} — ${reason}`, notifyRequester: `${r.id} was not approved at the ${GATES[i]} check — ${category}: ${reason}` });
            App.route();
          } }] });
        return;
      }
      const ng = gates.map((g, j) => j === i ? Object.assign({}, g, { status: 'Approved', by, ts }) : g);
      const done = ng.every(g => g.status === 'Approved');
      const patch = { gates: ng, status: done ? 'Approved (manual)' : r.status, decision: Object.assign({}, dec, { status: done ? 'Approved (manual)' : dec.status }) };
      if (done) patch.invoice = buildInvoice(r, dec, App.api('nextId', 'inv'));
      upd(r, patch, { action: `Compliance gate ${GATES[i]}: Approved`, details: dec.vendorName + (done ? ` — invoice ${patch.invoice.number} generated` : ''), notifyRequester: done ? `${r.id}: approved — ${dec.vendorName} selected; invoice ${patch.invoice.number} issued` : null });
      if (done) { App.toast(`All gates approved — invoice ${patch.invoice.number} generated`, 'ok'); App.route(); setTimeout(() => App.showInvoice(App.api('getRequest', r.id)), 200); }
      else App.route();
    });
  }
})(window);
