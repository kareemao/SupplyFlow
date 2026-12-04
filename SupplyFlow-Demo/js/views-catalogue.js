/* ============================================================================
 * views-catalogue.js — Supplier product catalogue (Buyer).
 * Reached from Agent 2's shortlist (click a vendor) or the sidebar.
 * In the target build this reads ERP vendor info records / catalogue (or a
 * punch-out catalogue) through a Dataverse virtual table or connector.
 * ========================================================================== */
(function (global) {
  'use strict';
  const App = global.App, A = global.Agents, D = global.MockData, esc = App.esc;
  const CAT = D.CATEGORIES;

  function itemsFor(cat) {
    return D.SUPPLIERS.filter(v => v.categories.includes(cat)).flatMap(v => D.catalogueFor(v).filter(i => i.cat === cat).map(i => Object.assign(i, { source: v.source, vetting: A.vettingOverall(v.vetting), rating: v.rating })));
  }
  const vetPill = (v) => `<span class="pill ${v === 'Pass' ? 'ok' : v === 'Fail' ? 'bad' : 'warn'}">${esc(v)}</span>`;
  const stockTxt = (n) => (n > 0 ? `<span class="pill ok">${n} in stock</span>` : '<span class="pill grey">On order</span>');

  // ---------------------------------------------------------- vendor modal
  App.vendorCatalogueModal = (row, r) => {
    if (!row) return;
    if (row.web) {
      App.modal({ title: row.name, body: `<div class="alert warn">🌐 Found by internet search — <b>not registered</b> in the ERP vendor master, so there is no catalogue in the system.</div>
        <p>${esc(row.snippet)}</p><p class="small">Website: <a href="${esc(row.url)}" target="_blank" rel="noopener">${esc(row.url)}</a> <span class="muted">(fictitious .example address in the demo)</span></p>
        <p class="small muted">Next step in production: invite the supplier to register, then run the full seven qualification checks before any award.</p>` });
      return;
    }
    const v = D.SUPPLIERS.find(s => s.id === row.vendorId);
    const specs = r ? r.validation.normalised.specs : {};
    const items = D.catalogueFor(v).map(i => Object.assign(i, { match: A.catalogueMatch(i, specs) })).sort((a, b) => (b.cat === r.category) - (a.cat === r.category) || b.match - a.match || a.price - b.price);
    App.modal({ title: `${v.name} — product catalogue`, wide: true, body: `
      <div class="chips" style="margin-bottom:10px"><span class="chip">${esc(v.id)}</span><span class="chip">${esc(v.source)}</span><span class="chip">${esc(v.city)}</span><span class="chip">★ ${v.rating}</span><span class="chip">Diversity tier ${v.diversityLevel}</span><span class="chip">Categories: ${v.categories.map(c => esc(CAT[c].label)).join(', ')}</span></div>
      <p class="small muted">${items.length} catalogue item(s) <span class="sim">SIMULATED</span>. Items matching ${esc(r.id)}'s specification are marked ★ and listed first.</p>
      <div class="table-wrap" style="max-height:52vh"><table><thead><tr><th></th><th>SKU</th><th>Product</th><th>Category</th><th class="right">List price</th><th>Lead</th><th>Stock</th></tr></thead><tbody>
      ${items.map(i => `<tr class="${i.match === 1 && i.cat === r.category ? 'best' : ''}"><td>${i.cat === r.category && i.match === 1 ? '★' : i.cat === r.category && i.match >= 0.5 ? '☆' : ''}</td><td><code>${esc(i.sku)}</code></td><td>${esc(i.name)}</td><td class="small">${esc(CAT[i.cat].label)}</td><td class="right nowrap">${App.zar(i.price)} <small class="muted">/ ${esc(i.unit)}</small></td><td>${i.leadDays} d</td><td>${stockTxt(i.stock)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="btn-row" style="margin-top:12px"><a class="btn" href="#/catalogue?cat=${esc(r.category)}&req=${esc(r.id)}&vendor=${esc(v.id)}" data-x>Open in full catalogue →</a></div>` });
  };

  // ---------------------------------------------------------- full catalogue page
  App.views.catalogue = (view, query) => {
    const params = new URLSearchParams(query || '');
    const reqs = App.api('listRequests').filter(r => r.validation && !['Approved (manual)', 'Rejected', 'Cancelled', 'Draft'].includes(r.status));
    const st = { req: params.get('req') || '', cat: params.get('cat') || '', vendor: params.get('vendor') || '', q: '', stock: false, sort: 'match' };
    if (st.req && !st.cat) { const r = reqs.find(x => x.id === st.req); if (r) st.cat = r.category; }
    if (!st.cat) st.cat = 'valves';

    function render() {
      const r = reqs.find(x => x.id === st.req);
      const specs = r && r.category === st.cat ? r.validation.normalised.specs : {};
      let items = itemsFor(st.cat).map(i => Object.assign(i, { match: A.catalogueMatch(i, specs) }));
      const vendors = Array.from(new Set(items.map(i => i.vendorId))).map(id => D.SUPPLIERS.find(s => s.id === id));
      if (st.vendor) items = items.filter(i => i.vendorId === st.vendor);
      if (st.q) { const q = st.q.toLowerCase(); items = items.filter(i => (i.name + ' ' + i.vendorName + ' ' + i.sku).toLowerCase().includes(q)); }
      if (st.stock) items = items.filter(i => i.stock > 0);
      items.sort(st.sort === 'price' ? (a, b) => a.price - b.price : st.sort === 'lead' ? (a, b) => a.leadDays - b.leadDays : (a, b) => b.match - a.match || a.price - b.price);
      const canAdd = r && r.discovery && !(r.rfq && r.rfq.sent) && r.category === st.cat;
      const inList = new Set(r && r.discovery ? r.discovery.shortlist.map(s => s.vendorId) : []);
      view.innerHTML = `
        <div class="page-head"><div class="grow"><h1>🗂️ Supplier catalogue</h1><div class="muted">Browse products from registered and directory vendors <span class="sim">SIMULATED</span>. Compare against an open request to highlight matching items.</div></div>
          ${r ? `<a class="btn" href="#/buyer/req/${esc(r.id)}/suppliers">← Back to ${esc(r.id)}</a>` : ''}</div>
        <div class="card"><div class="grid g4" style="align-items:end">
          <label class="f" style="margin:0">Compare with request<select id="c-req"><option value="">— none —</option>${reqs.map(x => `<option value="${esc(x.id)}" ${x.id === st.req ? 'selected' : ''}>${esc(x.id)} · ${esc(x.title)}</option>`).join('')}</select></label>
          <label class="f" style="margin:0">Category<select id="c-cat">${Object.entries(CAT).map(([k, c]) => `<option value="${k}" ${k === st.cat ? 'selected' : ''}>${c.icon} ${esc(c.label)}</option>`).join('')}</select></label>
          <label class="f" style="margin:0">Vendor<select id="c-ven"><option value="">All vendors (${vendors.length})</option>${vendors.map(v => `<option value="${esc(v.id)}" ${v.id === st.vendor ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
          <label class="f" style="margin:0">Search<input id="c-q" value="${esc(st.q)}" placeholder="SKU, product, vendor…"></label>
        </div>
        <div class="btn-row" style="margin-top:10px"><label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="c-stock" ${st.stock ? 'checked' : ''}> In stock only</label>
          <span class="small muted">Sort:</span>${[['match', 'Best match'], ['price', 'Lowest price'], ['lead', 'Shortest lead time']].map(([k, l]) => `<button class="btn sm ${st.sort === k ? 'primary' : ''}" data-sort="${k}">${l}</button>`).join('')}
          <span class="spacer" style="flex:1"></span><span class="small muted">${items.length} item(s)</span></div></div>
        ${r && r.category === st.cat ? `<div class="alert info">Comparing with <b>${esc(r.id)}</b>: ${esc(r.validation.summary)}. ★ = exact spec match, ☆ = partial.</div>` : ''}
        ${!items.length ? `<div class="card empty">No catalogue items for ${esc(CAT[st.cat].label)} in the system${st.cat === 'gaskets' ? ' — no registered vendor supplies this category. Use Agent 2’s internet search on the request.' : '.'}</div>` : `
        <div class="table-wrap" style="max-height:66vh"><table><thead><tr><th></th><th>SKU</th><th>Product</th><th>Vendor</th><th>Vetting</th><th class="right">List price</th><th>Lead</th><th>Stock</th>${canAdd ? '<th></th>' : ''}</tr></thead><tbody>
        ${items.slice(0, 300).map(i => `<tr class="${r && i.match === 1 ? 'best' : ''}"><td>${r ? (i.match === 1 ? '★' : i.match >= 0.5 ? '☆' : '') : ''}</td><td><code>${esc(i.sku)}</code></td><td>${esc(i.name)}</td>
          <td><a href="#" data-v="${esc(i.vendorId)}">${esc(i.vendorName)}</a><br><small class="muted">${esc(i.source)} · ★ ${i.rating}</small></td><td>${vetPill(i.vetting)}</td>
          <td class="right nowrap">${App.zar(i.price)} <small class="muted">/ ${esc(i.unit)}</small></td><td>${i.leadDays} d</td><td>${stockTxt(i.stock)}</td>
          ${canAdd ? `<td>${inList.has(i.vendorId) ? '<span class="pill ok">On shortlist</span>' : `<button class="btn sm" data-add="${esc(i.vendorId)}">+ Shortlist</button>`}</td>` : ''}</tr>`).join('')}
        </tbody></table></div>`}`;
      App.$('#c-req').onchange = (e) => { st.req = e.target.value; const x = reqs.find(y => y.id === st.req); if (x) st.cat = x.category; st.vendor = ''; render(); };
      App.$('#c-cat').onchange = (e) => { st.cat = e.target.value; st.vendor = ''; render(); };
      App.$('#c-ven').onchange = (e) => { st.vendor = e.target.value; render(); };
      App.$('#c-q').onchange = (e) => { st.q = e.target.value; render(); };
      App.$('#c-stock').onchange = (e) => { st.stock = e.target.checked; render(); };
      App.$$('[data-sort]').forEach(b => b.onclick = () => { st.sort = b.dataset.sort; render(); });
      App.$$('[data-v]').forEach(a => a.onclick = (e) => { e.preventDefault(); const rr = r || { id: '—', category: st.cat, validation: { normalised: { specs: {} } } }; App.vendorCatalogueModal({ vendorId: a.dataset.v }, rr); });
      App.$$('[data-add]').forEach(b => b.onclick = () => {
        const all = A.discover(r, { max: 999 }).shortlist;
        const row = all.find(x => x.vendorId === b.dataset.add);
        const d = Object.assign({}, r.discovery, { shortlist: r.discovery.shortlist.concat(Object.assign(row, { reasons: ['Added by buyer from catalogue'].concat(row.reasons) })), found: r.discovery.found + 1 });
        App.api('buyerUpdate', r.id, { discovery: d }, { action: 'Vendor added from catalogue', details: `${row.name} (${row.vendorId})` });
        Object.assign(r, App.api('getRequest', r.id));
        App.toast(`${row.name} added to ${r.id}'s shortlist — confirm it on the Suppliers tab`, 'ok');
        render();
      });
    }
    render();
  };
})(window);
