/* ============================================================================
 * views-requester.js — End-user (Procurement.Requester) screens:
 *   New/edit request with Agent 1 assistant · My requests · Request detail
 * ========================================================================== */
(function (global) {
  'use strict';
  const App = global.App, A = global.Agents, D = global.MockData, esc = App.esc;
  const CAT = D.CATEGORIES;

  const DEMO = {
    title: 'Gate valves for crude transfer line shutdown',
    description: 'We need 50 DN100 gate valves with test certificates for the Main Plant maintenance shutdown on the crude transfer line.',
    category: '', quantity: '', site: '', requiredBy: '', specs: {}, notes: ''
  };
  const DEMO_GASKETS = {
    title: 'Spiral wound gaskets for exchanger flanges',
    description: 'Please procure 200 spiral wound gaskets DN100 class 300, 316L with graphite filler, for the Regional Distribution Centre heat-exchanger replacement.',
    category: '', quantity: '', site: '', requiredBy: '', specs: {}, notes: ''
  };

  // ------------------------------------------------------------ new / edit
  App.views.newRequest = (view, editId) => {
    let draft = { title: '', description: '', category: '', quantity: '', site: '', requiredBy: '', specs: {}, notes: '' };
    if (editId) {
      draft = App.api('getRequest', editId);
      if (!['Draft', 'Needs info', 'Submitted'].includes(draft.status)) { App.toast(`${editId} is locked — procurement has started sourcing.`, 'err'); App.go('#/req/' + editId); return; }
    }
    let stale = false;

    function readForm() {
      const f = (id) => (App.$('#' + id) || {}).value;
      draft.title = f('r-title').trim();
      draft.description = f('r-desc').trim();
      draft.category = f('r-cat');
      draft.quantity = f('r-qty') ? Number(f('r-qty')) : '';
      draft.site = f('r-site');
      draft.requiredBy = f('r-date');
      draft.notes = f('r-notes');
      const specs = {};
      App.$$('[data-spec]').forEach(el => { if (el.value) specs[el.dataset.spec] = el.value; });
      draft.specs = specs;
    }

    function render() {
      const v = draft.validation;
      const missingKeys = new Set(v && !stale ? v.missing.map(m => m.key) : []);
      const catKey = draft.category || (v && v.category) || '';
      const cat = CAT[catKey];
      const mk = (k) => (missingKeys.has(k) ? 'field-missing' : '');
      view.innerHTML = `
        <div class="page-head"><div class="grow"><h1>${editId ? 'Update request ' + esc(editId) : 'Submit a procurement request'}</h1>
          <div class="muted">Let the AI assistant (Agent 1) check your request for missing information before it goes to a buyer.</div></div>
          ${editId ? '' : '<div class="btn-row"><button class="btn" id="demo">⚡ Demo: gate valves</button><button class="btn" id="demo2" title="No vendor exists in the system for this category — shows the internet-search fallback">⚡ Demo: gaskets (no vendor in system)</button></div>'}</div>
        ${draft.status === 'Submitted' ? `<div class="alert info">✏️ <b>Editing a submitted request.</b> You can change it until the buyer moves it to <i>Sourcing</i>. Agent 1 re-checks your changes, and the buyer is notified when you save. This is amendment #${(draft.amendments || 0) + 1}.</div>` : ''}
        ${draft.status === 'Needs info' ? `<div class="alert warn"><b>The buyer asked for more information:</b> ${esc((draft.messages || []).filter(m => m.kind === 'info-request').slice(-1).map(m => m.text)[0] || '')}</div>` : ''}
        <div class="split">
          <div class="card">
            <h2>Request details</h2>
            <label class="f">Request title *<input id="r-title" value="${esc(draft.title)}" placeholder="e.g. Safety equipment for Unit 12 shutdown"></label>
            <label class="f">Description * <span class="hint">— describe what you need in your own words; Agent 1 will extract the specifications</span>
              <textarea id="r-desc" placeholder="Describe what you need…">${esc(draft.description)}</textarea></label>
            <div class="grid g2">
              <label class="f">Category <span class="hint">(optional — Agent 1 can detect it)</span>
                <select id="r-cat" class="${mk('category')}"><option value="">✦ Let Agent 1 detect</option>${Object.entries(CAT).map(([k, c]) => `<option value="${k}" ${k === draft.category ? 'selected' : ''}>${c.icon} ${esc(c.label)} (${c.type})</option>`).join('')}</select></label>
              <label class="f">Quantity<input id="r-qty" type="number" min="1" class="${mk('quantity')}" value="${esc(draft.quantity)}" placeholder="Enter quantity"></label>
              <label class="f">Delivery site<select id="r-site" class="${mk('site')}"><option value="">Select site…</option>${D.SITES.map(s => `<option ${s === draft.site ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
              <label class="f">Required delivery date<input id="r-date" type="date" class="${mk('requiredBy')}" value="${esc(draft.requiredBy)}"></label>
            </div>
            ${cat ? `<h3 style="margin-top:6px">Technical specifications — ${cat.icon} ${esc(cat.label)}</h3>
              <div class="grid g3">${cat.fields.map(fd => `<label class="f">${esc(fd.label)}<select data-spec="${fd.key}" class="${mk(fd.key)}"><option value="">—</option>${fd.options.map(o => `<option ${draft.specs[fd.key] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`).join('')}</div>`
              : '<p class="muted small">Specification fields appear once the category is known.</p>'}
            <label class="f">Additional notes <span class="hint">(optional)</span><textarea id="r-notes" style="min-height:60px" placeholder="Equipment tag, process fluid, drawings reference…">${esc(draft.notes)}</textarea></label>
            <div class="btn-row">
              <button class="btn ai" id="check">✦ Check with AI assistant</button>
              <button class="btn" id="save">Save draft</button>
              <span class="spacer" style="flex:1"></span>
              <button class="btn primary" id="submit" ${v && v.status === 'Complete' && !stale ? '' : 'disabled'}>${draft.status === 'Submitted' ? 'Save changes &amp; notify buyer →' : 'Submit request →'}</button>
            </div>
            <p class="small muted" style="margin:10px 0 0">${v && v.status === 'Complete' && !stale ? '✔ Agent 1 marked this request complete.' : 'Submit is enabled once Agent 1 marks the request complete.'}</p>
          </div>
          <div>${aiPanel(v)}</div>
        </div>`;
      bind();
    }

    function aiPanel(v) {
      if (!v) return `<div class="ai-panel"><div class="ai-head"><div class="spark">✦</div><div><b>AI request assistant</b><br><small class="muted">Agent 1 · Validate <span class="sim">SIMULATED</span></small></div></div>
        <p>Your request will be checked for missing information before submission. Agent 1 will:</p>
        <ul class="clean"><li>classify it as a product or service and pick the category</li><li>extract specifications from your description</li><li>ask you short questions for anything missing</li><li>flag risks such as tight delivery dates</li></ul></div>`;
      const ringColor = v.score === 100 ? 'var(--ok)' : v.score >= 60 ? 'var(--orange)' : 'var(--bad)';
      return `<div class="ai-panel">
        <div class="ai-head"><div class="spark">✦</div><div><b>Agent 1 · Validate</b><br><small class="muted">${App.dt(v.ts)} <span class="sim">SIMULATED</span></small></div><span class="ev">${esc(v.evidenceId)}</span></div>
        ${stale ? '<div class="alert warn">You changed the form — run the check again.</div>' : ''}
        <div style="display:flex;gap:14px;align-items:center">
          <div class="score-ring" style="--p:${v.score};--c:${ringColor}"><span>${v.score}%</span></div>
          <div><span class="pill ${v.status === 'Complete' ? 'ok' : 'orange'}">${esc(v.status)}</span> ${v.type ? `<span class="pill">${esc(v.type)}</span>` : ''}<p style="margin:6px 0 0" class="small">${esc(v.summary)}</p></div>
        </div>
        ${v.extracted.length ? `<h3 style="margin-top:14px">Extracted from your text</h3><div class="chips">${v.extracted.map(x => `<span class="chip">${esc(x.field)}: <b>${esc(x.value)}</b></span>`).join('')}</div>` : ''}
        ${v.warnings.length ? `<div class="alert warn" style="margin-top:12px">${v.warnings.map(w => '⚠ ' + esc(w)).join('<br>')}</div>` : ''}
        ${v.missing.length ? `<h3 style="margin-top:14px">I need a few more details (${v.missing.length})</h3>
          ${v.missing.map(m => `<div class="question"><b>${esc(m.question)}</b>${answerInput(m)}</div>`).join('')}
          <button class="btn ai" id="apply" style="width:100%;margin-top:6px">Apply answers &amp; re-check</button>` :
          '<div class="alert ok" style="margin-top:12px">✔ All required information is present. You can submit the request to procurement.</div>'}
        <details style="margin-top:12px"><summary class="small muted">Agent reasoning trace</summary><div class="trace">${v.trace.map(t => `<div>${esc(t)}</div>`).join('')}</div></details>
      </div>`;
    }

    function answerInput(m) {
      if (m.key === 'category') return `<select data-ans="category"><option value="">Select…</option>${Object.entries(CAT).map(([k, c]) => `<option value="${k}">${esc(c.label)}</option>`).join('')}</select>`;
      if (m.key === 'quantity') return '<input data-ans="quantity" type="number" min="1" placeholder="Quantity">';
      if (m.key === 'site') return `<select data-ans="site"><option value="">Select…</option>${D.SITES.map(s => `<option>${esc(s)}</option>`).join('')}</select>`;
      if (m.key === 'requiredBy') return '<input data-ans="requiredBy" type="date">';
      return `<select data-ans="${m.key}" data-spec-ans="1"><option value="">Select…</option>${(m.options || []).map(o => `<option>${esc(o)}</option>`).join('')}</select>`;
    }

    function check() {
      readForm();
      if (!draft.title || !draft.description) { App.toast('Please add a title and a description first.', 'err'); return; }
      App.runAgent('Agent 1 · Validating request', () => A.validate(draft)).then(v => {
        draft.validation = v;
        if (draft.firstPassScore == null) draft.firstPassScore = v.score; // for reporting: completeness before Agent 1's help
        if (v.category) draft.category = v.category;
        Object.assign(draft, { quantity: v.normalised.quantity || draft.quantity, site: v.normalised.site || draft.site, requiredBy: v.normalised.requiredBy || draft.requiredBy, specs: v.normalised.specs });
        if (draft.status === 'Submitted') { stale = false; render(); App.toast(v.status === 'Complete' ? 'Changes are complete ✔ — click “Save changes” to send them to the buyer' : `Agent 1 found ${v.missing.length} missing item(s)`); return; }
        const saved = App.api('saveDraft', draft);
        draft.id = saved.id; draft.status = saved.status; draft.messages = saved.messages;
        if (!editId) history.replaceState({}, '', '#/edit/' + saved.id), editId = saved.id;
        stale = false;
        render();
        App.toast(v.status === 'Complete' ? 'Request is complete ✔' : `Agent 1 found ${v.missing.length} missing item(s)`, v.status === 'Complete' ? 'ok' : '');
      }).catch(() => {});
    }

    function bind() {
      const demo = App.$('#demo');
      if (demo) demo.onclick = () => { draft = Object.assign({}, DEMO, { specs: {} }); stale = false; render(); App.toast('Demo scenario loaded — now click “Check with AI assistant”.'); };
      const demo2 = App.$('#demo2');
      if (demo2) demo2.onclick = () => { draft = Object.assign({}, DEMO_GASKETS, { specs: {} }); stale = false; render(); App.toast('Gasket scenario loaded — no supplier exists in the system for this category.'); };
      const save = App.$('#save');
      if (draft.status === 'Submitted' && save) save.classList.add('hidden');
      App.$('#check').onclick = check;
      App.$('#save').onclick = () => { readForm(); if (!draft.title) return App.toast('Add a title first', 'err'); const s = App.api('saveDraft', draft); draft.id = s.id; App.toast('Draft saved (' + s.id + ')'); };
      App.$('#submit').onclick = () => {
        readForm();
        if (draft.status === 'Submitted') {
          try { App.api('saveDraft', draft); } catch (e) { if (e.status === 409) App.go('#/req/' + draft.id); return; }
          App.toast(`${draft.id} updated — the buyer has been notified of your changes`, 'ok');
          App.go('#/req/' + draft.id); return;
        }
        const s = App.api('saveDraft', draft);
        const r = App.api('submitRequest', s.id);
        App.toast(`${r.id} submitted to procurement — buyers notified`, 'ok');
        App.go('#/req/' + r.id);
      };
      const apply = App.$('#apply');
      if (apply) apply.onclick = () => {
        // copy the answers into the main form, then re-run Agent 1 on the updated request
        const formId = { category: 'r-cat', quantity: 'r-qty', site: 'r-site', requiredBy: 'r-date' };
        App.$$('[data-ans]').forEach(el => {
          if (!el.value) return;
          const k = el.dataset.ans;
          const target = el.dataset.specAns ? App.$(`[data-spec="${k}"]`) : App.$('#' + formId[k]);
          if (target) target.value = el.value;
        });
        check();
      };
      App.$$('#view input, #view textarea, #view select').forEach(el => {
        if (el.dataset.ans) return;
        el.addEventListener('change', () => {
          if (el.id === 'r-cat') { readForm(); render(); }
          if (draft.validation && !stale) { stale = true; readForm(); render(); }
        });
      });
    }
    render();
  };

  // ------------------------------------------------------------ my requests
  App.views.myRequests = (view) => {
    const list = App.api('listRequests');
    const mine = list.filter(r => r.requesterOid === App.state.claims.oid);
    view.innerHTML = `
      <div class="page-head"><div class="grow"><h1>My requests</h1><div class="muted">Track progress; respond when the buyer needs more information.</div></div>
        <a class="btn primary" href="#/new">➕ New request</a></div>
      ${mine.filter(r => r.status === 'Needs info').map(r => `<div class="alert warn">⚠ <b>${esc(r.id)}</b> needs more information from you. <a href="#/req/${esc(r.id)}">Open</a></div>`).join('')}
      ${mine.length ? mine.map(r => `
        <div class="req-card" data-id="${esc(r.id)}" data-st="${esc(r.status)}">
          <div class="req-ic">${App.catIcon(r.category)}</div>
          <div><b>${esc(r.title)}</b><div class="small muted">${esc(r.id)} · updated ${App.dt(r.updated)} · ${r.validation ? esc(r.validation.summary) : 'not yet checked'}</div>${r.rejection ? `<div class="small" style="color:var(--bad);margin-top:4px">✕ Not approved at ${esc(r.rejection.gate)} — ${esc(r.rejection.category)}. Open for the full reasoning.</div>` : ''}${r.status === 'Submitted' ? '<div class="small muted" style="margin-top:4px">✏️ Editable until the buyer starts sourcing</div>' : ''}
            ${r.status !== 'Draft' ? App.tracker(r.status) : ''}</div>
          <div>${App.statusPill(r.status)}</div>
        </div>`).join('') : '<div class="card empty">You have no requests yet. <a href="#/new">Create one</a>.</div>'}`;
    App.$$('.req-card').forEach(c => c.onclick = () => App.go(c.dataset.st === 'Draft' ? '#/edit/' + c.dataset.id : '#/req/' + c.dataset.id));
  };

  // ---------------------------------------------------------- request detail
  App.views.requestDetail = (view, id) => {
    const r = App.api('getRequest', id);
    const v = r.validation || { normalised: { specs: {} } };
    const cat = CAT[r.category];
    view.innerHTML = `
      <div class="page-head"><div class="grow"><div class="small muted"><a href="#/my">My requests</a> / ${esc(r.id)}</div><h1>${App.catIcon(r.category)} ${esc(r.title)}</h1></div>
        ${App.statusPill(r.status)} ${['Draft', 'Needs info'].includes(r.status) ? `<a class="btn primary" href="#/edit/${esc(r.id)}">Edit &amp; resubmit</a>` : r.status === 'Submitted' ? `<a class="btn primary" href="#/edit/${esc(r.id)}" id="edit-sub">✏️ Edit request</a>` : ''}</div>
      ${r.status === 'Submitted' ? '<div class="alert info">✏️ You can still edit this request. Editing locks once the buyer moves it to <b>Sourcing</b>.</div>' : !['Draft', 'Needs info'].includes(r.status) ? '<div class="alert info small">🔒 Editing is locked because procurement has started sourcing. Use the messages below to ask the buyer for changes.</div>' : ''}
      ${rejectionHtml(r)}
      <div class="card">${App.tracker(r.status)}${gatesHtml(r)}</div>
      <div class="split" style="margin-top:16px">
        <div>
          <div class="card"><h2>Request</h2><p>${esc(r.description)}</p>
            <table><tbody>
              <tr><th>Category</th><td>${cat ? esc(cat.label + ' (' + cat.type + ')') : '—'}</td></tr>
              <tr><th>Quantity</th><td>${esc(r.quantity)} ${cat ? esc(cat.unit) : ''}</td></tr>
              <tr><th>Delivery site</th><td>${esc(r.site)}</td></tr>
              <tr><th>Required by</th><td>${App.day(r.requiredBy)}</td></tr>
              ${cat ? cat.fields.map(f => `<tr><th>${esc(f.label)}</th><td>${esc(r.specs[f.key] || '—')}</td></tr>`).join('') : ''}
              <tr><th>RFQ reference</th><td>${r.rfq ? `<code>${esc(r.rfq.rfqNumber)}</code>${r.rfq.sent ? ' · sent to vendors (simulated)' : ''}` : '—'}</td></tr>
              <tr><th>Agent 1 evidence</th><td><code>${esc(v.evidenceId || '—')}</code> · completeness ${esc(v.score ?? '—')}%</td></tr>
            </tbody></table>
            ${r._redacted ? '<div class="alert info small">🔒 Vendor names, prices, quotes and scores are visible to the <b>Buyer</b> role only. The API removes those fields from your response based on the <code>roles</code> claim in your token.</div>' : ''}
          </div>
          <div class="card"><h2>Messages with procurement</h2>${thread(r)}
            <div class="btn-row"><input id="msg" placeholder="Write a message to the buyer…" style="flex:1;margin:0"><button class="btn primary" id="send">Send</button></div></div>
        </div>
        <div class="card"><h2>Timeline</h2><ul class="tl">${r.timeline.slice().reverse().map(t => `<li><b>${esc(t.status)}</b><small>${App.dt(t.ts)} · ${esc(t.by)}</small></li>`).join('')}</ul></div>
      </div>`;
    App.$('#send').onclick = () => { const t = App.$('#msg').value.trim(); if (!t) return; App.api('addMessage', r.id, t); App.route(); };
  };

  function rejectionHtml(r) {
    const x = r.rejection;
    if (!x) return '';
    return `<div class="card" style="border:2px solid var(--bad);background:#fffafa">
      <h2 style="color:var(--bad)">✕ Your request was not approved</h2>
      <table><tbody>
        <tr><th style="width:180px">Stopped at</th><td><b>${esc(x.gate)}</b> compliance check (manual)</td></tr>
        <tr><th>Reason category</th><td>${esc(x.category)}</td></tr>
        <tr><th>Reasoning</th><td>${esc(x.reason)}</td></tr>
        ${x.nextSteps ? `<tr><th>What you can do next</th><td>${esc(x.nextSteps)}</td></tr>` : ''}
        <tr><th>Decided by</th><td>${esc(x.by)} · ${App.dt(x.ts)}</td></tr>
        ${x.vendorName ? `<tr><th>Vendor reviewed</th><td>${esc(x.vendorName)}</td></tr>` : ''}
      </tbody></table>
      <p class="small muted" style="margin-bottom:0">This decision was made by a person at a manual compliance gate, not by the AI. Reply below if you have questions or new information.</p></div>`;
  }

  function gatesHtml(r) {
    if (!r.gates || !r.gates.length) return '';
    return `<div class="small muted" style="margin-top:10px">Manual compliance checks</div><div class="gates" style="margin-top:6px">${r.gates.map((g, i) => `<div class="gate ${g.status}"><b>${i + 1}. ${esc(g.name)}</b>${esc(g.status)}</div>`).join('')}</div>`;
  }

  function thread(r) {
    return `<div class="thread">${r.messages.length ? r.messages.map(m => `<div class="msg ${m.role === 'Buyer' ? 'buyer' : ''} ${m.kind === 'info-request' || m.kind === 'rejection' ? 'ireq' : ''}"><div class="meta">${esc(m.from)} · ${esc(m.role)} · ${App.dt(m.ts)}${m.kind === 'info-request' ? ' · <b>information requested</b>' : ''}</div>${esc(m.text)}</div>`).join('') : '<div class="muted small">No messages yet.</div>'}</div>`;
  }
  App.thread = thread;
})(window);
