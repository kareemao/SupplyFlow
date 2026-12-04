/* ============================================================================
 * views-reports.js — Budget (Admin edits · Buyer read-only) and
 * Reports & analytics (Admin + Report viewer) with sharing.
 * Target build: Dataverse budget table + Power BI report shared via a
 * Report-viewer security group, or exported/emailed snapshots.
 * ========================================================================== */
(function (global) {
  'use strict';
  const App = global.App, D = global.MockData, E = global.MockEntra, esc = App.esc;
  const CAT = D.CATEGORIES, R = E.ROLE;
  const CLOSED = ['Approved (manual)', 'Rejected', 'Cancelled'];
  const DAY = 86400000;

  // ---------------------------------------------------------------- tooltip
  let tip;
  document.addEventListener('mouseover', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { if (tip) tip.style.display = 'none'; return; }
    if (!tip) { tip = document.createElement('div'); tip.className = 'chart-tip'; document.body.appendChild(tip); }
    tip.innerHTML = t.getAttribute('data-tip'); tip.style.display = 'block';
  });
  document.addEventListener('mousemove', (e) => { if (tip && tip.style.display === 'block') { tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; } });

  // ================================================================ BUDGET
  const bStatus = (u, thr) => (u.available < 0 ? ['bad', 'Over budget'] : u.usedPct >= thr ? ['warn', 'Near limit'] : ['ok', 'On track']);
  App.views.budget = (view) => {
    const b = App.api('getBudget');
    const editable = App.has(R.ADMIN);
    const t = b.totals;
    const overAlloc = t.allocatedLines > b.total;
    view.innerHTML = `
      <div class="page-head"><div class="grow"><h1>💰 Procurement budget · ${esc(b.fy)}</h1>
        <div class="muted">${esc(b.period)} · ${editable ? 'Set the budget the business has available. Change it whenever the real amounts change; every change is audited and buyers are notified.' : 'Set by the Administrator. You can see it, but you can’t change it. Agent 5 and the decision step check purchases against it.'}</div></div>
        ${editable ? '' : '<span class="pill grey">🔒 View only</span>'}</div>
      <div class="grid g4">
        <div class="card kpi"><div class="ic">🏦</div><div><b>${App.zar(b.total)}</b>Total budget</div></div>
        <div class="card kpi"><div class="ic" style="background:var(--ok-soft)">✅</div><div><b>${App.zar(t.committed)}</b>Committed (approved)</div></div>
        <div class="card kpi"><div class="ic" style="background:var(--warn-soft)">⏳</div><div><b>${App.zar(t.pending)}</b>Pending (in compliance)</div></div>
        <div class="card kpi"><div class="ic" style="background:var(--info-soft)">💵</div><div><b>${App.zar(t.available)}</b>Available</div></div>
      </div>
      ${overAlloc ? `<div class="alert warn">⚠ Category allocations (${App.zar(t.allocatedLines)}) exceed the total budget (${App.zar(b.total)}).</div>` : ''}
      <div class="card" style="margin-top:16px">
        <div class="page-head" style="margin:0 0 10px"><h2 class="grow" style="margin:0">Allocation by category</h2>
          ${editable ? `<label class="small">Total budget (ZAR) <input type="number" id="b-total" value="${b.total}" style="width:160px;display:inline-block;margin:0 0 0 6px"></label>
          <label class="small">Alert at <input type="number" id="b-thr" value="${b.threshold}" min="1" max="100" style="width:70px;display:inline-block;margin:0 4px"> % used</label>` : `<span class="small muted">Alert threshold ${b.threshold}% used</span>`}</div>
        <div class="table-wrap"><table><thead><tr><th>Category</th><th class="right">Allocated</th><th class="right">Committed</th><th class="right">Pending</th><th class="right">Available</th><th style="width:220px">Used</th><th>Status</th></tr></thead><tbody>
        ${Object.entries(b.usage).map(([k, u]) => { const [cls, lbl] = bStatus(u, b.threshold); return `<tr>
          <td>${CAT[k].icon} ${esc(CAT[k].label)}</td>
          <td class="right">${editable ? `<input type="number" min="0" step="10000" data-line="${k}" value="${u.allocated}" style="width:140px;margin:0;text-align:right">` : App.zar(u.allocated)}</td>
          <td class="right">${App.zar(u.committed)}</td><td class="right">${App.zar(u.pending)}</td><td class="right"><b style="color:${u.available < 0 ? 'var(--bad)' : 'inherit'}">${App.zar(u.available)}</b></td>
          <td><div class="ubar" data-tip="${esc(CAT[k].label)}: ${u.usedPct}% used<br>Committed ${App.zar(u.committed)} · Pending ${App.zar(u.pending)}"><i style="width:${Math.min(100, u.usedPct)}%" class="${cls}"></i><s style="left:${b.threshold}%"></s></div><small class="muted">${u.usedPct}%</small></td>
          <td><span class="pill ${cls}">${cls === 'ok' ? '✔' : cls === 'warn' ? '⚠' : '✕'} ${lbl}</span></td></tr>`; }).join('')}
        </tbody></table></div>
        ${editable ? `<label class="f" style="margin-top:12px">Reason for change * <span class="hint">(audited — e.g. “Q3 reforecast approved by CFO”)</span><input id="b-reason" placeholder="Reason for this change"></label>
          <div class="btn-row"><button class="btn primary" id="b-save">Save budget</button><span class="small muted">Buyers see the new figures immediately (read-only) and receive a notification.</span></div>` : ''}
      </div>
      <div class="card"><h2>Change history</h2>${b.history.length ? `<ul class="tl">${b.history.map(h => `<li><b>${esc(h.changes.join('; '))}</b><br><span class="small">${esc(h.reason)}</span><small>${App.dt(h.ts)} · ${esc(h.by)}</small></li>`).join('')}</ul>` : '<p class="muted small">No changes yet — showing the default FY budget.</p>'}</div>`;
    if (!editable) return;
    App.$('#b-save').onclick = () => {
      const lines = {}; App.$$('[data-line]').forEach(i => { lines[i.dataset.line] = Number(i.value); });
      try { App.api('setBudget', { total: Number(App.$('#b-total').value), threshold: Number(App.$('#b-thr').value), lines }, App.$('#b-reason').value); App.toast('Budget saved — buyers notified', 'ok'); App.route(); } catch (e) { /* toast shown */ }
    };
  };

  App.budgetMiniHtml = () => {
    let b; try { b = App.api('getBudget'); } catch (e) { return ''; }
    return `<div class="card"><div class="page-head" style="margin:0 0 8px"><h2 class="grow" style="margin:0">💰 Budget ${esc(b.fy)}</h2><a href="#/budget" class="small">Details →</a></div>
      <p class="small muted" style="margin:0 0 8px">Set by the Administrator — view only. ${App.zar(b.totals.available)} of ${App.zar(b.total)} available.</p>
      ${Object.entries(b.usage).map(([k, u]) => { const [cls] = bStatus(u, b.threshold); return `<div class="small" style="display:grid;grid-template-columns:130px 1fr 44px;gap:8px;align-items:center;margin:5px 0"><span>${CAT[k].icon} ${esc(CAT[k].label.split(' ')[0])}</span><div class="ubar" data-tip="${esc(CAT[k].label)}: ${App.zar(u.available)} available of ${App.zar(u.allocated)}"><i class="${cls}" style="width:${Math.min(100, u.usedPct)}%"></i><s style="left:${b.threshold}%"></s></div><span class="right">${Math.round(u.usedPct)}%</span></div>`; }).join('')}</div>`;
  };

  // ================================================================ HISTORY
  function generateHistory() {
    const r = D.seeded('history-v1');
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const now = Date.now();
    const weights = [['valves', 0.3], ['pumps', 0.14], ['ppe', 0.2], ['calibration', 0.12], ['scaffolding', 0.15], ['gaskets', 0.09]];
    const qty = { valves: [10, 60], pumps: [1, 4], ppe: [50, 400], calibration: [20, 80], scaffolding: [2, 10], gaskets: [100, 400] };
    const people = [['Thandi Mokoena', 'thandi.mokoena@supplyflow-demo.test'], ['Pieter van Wyk', 'pieter.vanwyk@supplyflow-demo.test'], ['Sipho Ndlovu', 'sipho.ndlovu@supplyflow-demo.test'], ['Annelie Botha', 'annelie.botha@supplyflow-demo.test']];
    const buyers = ['Ayanda Dlamini', 'Rajesh Naidoo'];
    const gatesW = [['Technical', 0.3], ['HSE', 0.2], ['Cyber', 0.08], ['Commercial', 0.25], ['Conflict of Interest', 0.07], ['Final Approval', 0.1]];
    const reasonFor = { Technical: ['Technical non-conformance', 'Offered material grade does not meet the line class specification.'], HSE: ['HSE / safety concern', 'Supplier HSE file does not cover confined-space work on site.'], Cyber: ['Cyber / IT security risk', 'Calibration software requires remote access that IT security cannot approve.'], Commercial: ['Commercial terms or price', 'Price 22% above market median and supplier would not negotiate.'], 'Conflict of Interest': ['Conflict of interest declared', 'Evaluator declared a relationship with the supplier; re-sourcing required.'], 'Final Approval': ['Budget or approval authority', 'Exceeds the approver’s delegation of authority for this quarter.'] };
    const wpick = (ws) => { let x = r(), acc = 0; for (const [k, w] of ws) { acc += w; if (x <= acc) return k; } return ws[ws.length - 1][0]; };
    const GATES = ['Technical', 'HSE', 'Cyber', 'Commercial', 'Conflict of Interest', 'Final Approval'];
    const out = [];
    for (let i = 0; i < 46; i++) {
      const age = 5 + Math.floor(r() * 175);                 // days ago
      const progress = 1 - age / 180;                        // 0 = oldest, 1 = newest
      const cat = wpick(weights); const c = CAT[cat];
      const sub = new Date(now - age * DAY);
      const q = Math.round(qty[cat][0] + r() * (qty[cat][1] - qty[cat][0]));
      const base = { valves: 10950, pumps: 135000, ppe: 760, calibration: 1250, scaffolding: 40500, gaskets: 420 }[cat];
      const median = Math.round(base * (0.95 + r() * 0.12));
      const unit = median * (0.84 + r() * 0.26);
      const delivered = Math.round(unit * q * 1.015);
      const [pn, pu] = pick(people);
      const needsInfo = r() < 0.38 - 0.3 * progress;        // Agent 1 adoption: fewer clarification loops over time
      const cycle = Math.round(36 - 18 * progress + r() * 8); // and faster cycles
      const vendors = cat === 'gaskets' ? D.WEB_VENDORS.gaskets.map(w => [w.name, 'WEB']) : D.SUPPLIERS.filter(s => s.categories.includes(cat)).map(s => [s.name, s.id]);
      const [vn, vid] = pick(vendors);
      let status;
      const end = new Date(sub.getTime() + cycle * DAY);
      if (end.getTime() > now) status = pick(['Sourcing', 'RFQ issued', 'Quotes received', 'Recommended', 'In compliance review']);
      else { const x = r(); status = x < 0.82 ? 'Approved (manual)' : x < 0.94 ? 'Rejected' : 'Cancelled'; }
      const timeline = [{ ts: sub.toISOString(), status: 'Submitted', by: pn }];
      if (needsInfo) timeline.push({ ts: new Date(sub.getTime() + 2 * DAY).toISOString(), status: 'Needs info', by: pick(buyers) });
      const rec = {
        id: 'HIS-' + String(i + 1).padStart(5, '0'), simulatedHistory: true, title: `${c.label} — historical request`, category: cat, site: pick(D.SITES), quantity: q,
        requesterName: pn, requesterUpn: pu, created: sub.toISOString(), submitted: sub.toISOString(), updated: sub.toISOString(), status, timeline,
        firstPassScore: Math.round(45 + r() * 40), validation: { score: 100, status: 'Complete', category: cat, categoryLabel: c.label, summary: `${q} × ${c.label}` },
        benchmark: { median, unit: c.unit }, messages: [], specs: {}
      };
      if (['Recommended', 'In compliance review', 'Approved (manual)', 'Rejected'].includes(status)) {
        const followed = r() < 0.86;
        const decTs = new Date(sub.getTime() + (cycle - 6) * DAY).toISOString();
        rec.decision = { vendorId: vid, vendorName: vn, delivered, followedAI: followed, ts: status === 'Approved (manual)' ? end.toISOString() : decTs, status };
        if (status === 'Recommended') delete rec.decision;
      }
      if (status === 'In compliance review') rec.decision.ts = new Date(Math.min(now - DAY, sub.getTime() + (cycle - 6) * DAY)).toISOString();
      if (status === 'Approved (manual)') { timeline.push({ ts: end.toISOString(), status, by: pick(buyers) }); rec.gates = GATES.map(g => ({ name: g, status: 'Approved' })); }
      if (status === 'Rejected') {
        const g = wpick(gatesW); const [rc, rr] = reasonFor[g];
        timeline.push({ ts: end.toISOString(), status, by: pick(buyers) });
        rec.rejection = { gate: g, category: rc, reason: rr, ts: end.toISOString() };
        rec.gates = GATES.map((x, j) => ({ name: x, status: j < GATES.indexOf(g) ? 'Approved' : j === GATES.indexOf(g) ? 'Rejected' : 'Pending' }));
      }
      out.push(rec);
    }
    return out;
  }

  // ================================================================ REPORTS
  const PERIODS = [['30', 'Last 30 days'], ['90', 'Last 90 days'], ['180', 'Last 6 months'], ['fy', 'Financial year to date'], ['all', 'All time']];
  const approvedAt = (r) => { const t = (r.timeline || []).find(x => x.status === 'Approved (manual)'); return t ? t.ts : (r.status === 'Approved (manual)' && r.decision ? r.decision.ts : null); };
  const closedAt = (r) => { const t = (r.timeline || []).slice().reverse().find(x => CLOSED.includes(x.status)); return t ? t.ts : null; };
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const avg = (a) => (a.length ? sum(a) / a.length : null);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
  const fmtPct = (x) => (x == null ? '—' : x + '%');

  function compute(all, f) {
    const now = Date.now();
    let from = 0;
    if (f.period === 'fy') from = Date.parse('2026-07-01');
    else if (f.period !== 'all') from = now - Number(f.period) * DAY;
    const span = f.period === 'all' ? null : now - from;
    const match = (r) => (!f.cat || r.category === f.cat) && (!f.site || r.site === f.site);
    const base = all.filter(r => r.submitted && match(r));
    const inP = (ts) => ts && Date.parse(ts) >= from;
    const cur = base.filter(r => inP(r.submitted));
    const prev = span ? base.filter(r => Date.parse(r.submitted) >= from - span && Date.parse(r.submitted) < from) : [];
    const approved = base.filter(r => r.status === 'Approved (manual)' && inP(approvedAt(r)));
    const rejected = base.filter(r => r.status === 'Rejected' && inP(closedAt(r)));
    const decided = base.filter(r => r.decision && inP(r.decision.ts));
    const spend = sum(approved.map(r => r.decision.delivered || 0));
    const cycles = approved.map(r => (Date.parse(approvedAt(r)) - Date.parse(r.submitted)) / DAY);
    const half = (arr, firstHalf) => { const s = arr.slice().sort((a, b) => a.submitted.localeCompare(b.submitted)); const m = Math.floor(s.length / 2); return firstHalf ? s.slice(0, m) : s.slice(m); };
    const cyc = (arr) => avg(arr.map(r => (Date.parse(approvedAt(r)) - Date.parse(r.submitted)) / DAY));
    const needInfo = cur.filter(r => (r.timeline || []).some(t => t.status === 'Needs info'));
    const savings = sum(approved.filter(r => r.benchmark && r.benchmark.median).map(r => r.benchmark.median * r.quantity - r.decision.delivered));
    const fp = cur.map(r => r.firstPassScore).filter(x => x != null);

    // series
    const weeks = Math.min(26, Math.max(4, Math.ceil((span || 180 * DAY) / (7 * DAY))));
    const wk = []; for (let i = weeks - 1; i >= 0; i--) { const end = now - i * 7 * DAY, start = end - 7 * DAY; wk.push({ label: new Date(start).toLocaleDateString('en-ZA', { day: '2-digit', month: 'short' }), value: base.filter(r => Date.parse(r.submitted) >= start && Date.parse(r.submitted) < end).length }); }
    const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); const k = d.toISOString().slice(0, 7); months.push({ label: d.toLocaleDateString('en-ZA', { month: 'short', year: '2-digit' }), value: sum(base.filter(r => r.status === 'Approved (manual)' && (approvedAt(r) || '').slice(0, 7) === k).map(r => r.decision.delivered)) }); }
    const byCat = Object.keys(CAT).map(k => ({ key: k, label: CAT[k].label, value: sum(approved.filter(r => r.category === k).map(r => r.decision.delivered)), count: cur.filter(r => r.category === k).length })).sort((a, b) => b.value - a.value);
    const pipeline = ['Submitted', 'Needs info', 'Sourcing', 'RFQ issued', 'Quotes received', 'Recommended', 'In compliance review'].map(s => ({ label: s, value: base.filter(r => r.status === s).length }));
    const vendors = {}; approved.forEach(r => { const v = vendors[r.decision.vendorName] = vendors[r.decision.vendorName] || { name: r.decision.vendorName, value: 0, n: 0, cats: new Set() }; v.value += r.decision.delivered; v.n++; v.cats.add(CAT[r.category].label); });
    const topVendors = Object.values(vendors).sort((a, b) => b.value - a.value).slice(0, 8);
    const rej = {}; rejected.forEach(r => { const k = `${r.rejection.gate}|${r.rejection.category}`; rej[k] = (rej[k] || 0) + 1; });
    const rejRows = Object.entries(rej).map(([k, n]) => ({ gate: k.split('|')[0], cat: k.split('|')[1], n })).sort((a, b) => b.n - a.n);

    // insights
    const ins = [];
    if (prev.length) { const ch = pct(cur.length - prev.length, prev.length); ins.push(`Request volume is ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch)}% vs the previous period (${cur.length} vs ${prev.length}).`); }
    if (spend && byCat[0].value) ins.push(`${byCat[0].label} is the largest spend category: ${pct(byCat[0].value, spend)}% of approved spend (${App.zar(byCat[0].value)}).`);
    const c1 = cyc(half(approved, true)), c2 = cyc(half(approved, false));
    if (approved.length >= 6 && c1 && c2) ins.push(`Cycle time (submitted → approved) ${c2 < c1 ? 'improved' : 'worsened'} from ${Math.round(c1)} to ${Math.round(c2)} days between the earlier and later half of the period.`);
    const n1 = half(cur, true), n2 = half(cur, false);
    if (cur.length >= 8) { const a = pct(n1.filter(r => (r.timeline || []).some(t => t.status === 'Needs info')).length, n1.length), b = pct(n2.filter(r => (r.timeline || []).some(t => t.status === 'Needs info')).length, n2.length); ins.push(`Requests sent back for more information fell from ${a}% to ${b}% — Agent 1 is catching gaps before submission.`); }
    if (decided.length) ins.push(`Buyers followed the AI recommendation in ${pct(decided.filter(r => r.decision.followedAI).length, decided.length)}% of decisions; the rest were justified deviations.`);
    if (savings) ins.push(`Approved purchases came in ${savings >= 0 ? App.zar(savings) + ' below' : App.zar(-savings) + ' above'} the market-median benchmark in total.`);
    if (rejRows.length) ins.push(`Most common compliance rejection: ${rejRows[0].gate} — ${rejRows[0].cat} (${rejRows[0].n}×).`);
    let budget = null; try { budget = App.api('getBudget'); } catch (e) { /* report viewer has read access */ }
    if (budget) Object.entries(budget.usage).forEach(([k, u]) => { if (u.usedPct >= budget.threshold) ins.push(`⚠ ${CAT[k].label} budget is ${u.usedPct}% used (alert threshold ${budget.threshold}%) — ${App.zar(u.available)} left in ${budget.fy}.`); });

    return {
      kpis: [
        ['Requests submitted', cur.length, prev.length ? `${cur.length - prev.length >= 0 ? '▲' : '▼'} ${Math.abs(cur.length - prev.length)} vs prev.` : ''],
        ['Approved spend', App.zar(spend), `${approved.length} approval(s)`],
        ['Avg cycle time', cycles.length ? Math.round(avg(cycles)) + ' days' : '—', 'submitted → approved'],
        ['Returned for info', fmtPct(pct(needInfo.length, cur.length)), 'requests needing clarification'],
        ['Agent 1 first-pass', fp.length ? Math.round(avg(fp)) + '% → 100%' : '—', 'completeness before → at submission'],
        ['AI advice followed', fmtPct(pct(decided.filter(r => r.decision.followedAI).length, decided.length)), `${decided.length} decision(s)`],
        ['Saving vs market', savings ? App.zar(savings) : '—', 'median benchmark − delivered'],
        ['Gate rejection rate', fmtPct(pct(rejected.length, rejected.length + approved.length)), `${rejected.length} rejected`]
      ],
      wk, months, byCat, pipeline, topVendors, rejRows, ins, budget, rows: cur, spend
    };
  }

  // ---- charts (single-hue, thin bars, hover tooltips) ----
  function vbars(data, { fmt = (x) => x, h = 180 } = {}) {
    const W = 640, pad = 28, bw = (W - pad) / data.length, max = Math.max(1, ...data.map(d => d.value));
    const every = Math.ceil(data.length / 8);
    return `<svg viewBox="0 0 ${W} ${h + 34}" class="chart" role="img">
      <line x1="${pad}" y1="${h}" x2="${W}" y2="${h}" stroke="#c9d6e2"/>
      <text x="${pad + 4}" y="4" dominant-baseline="hanging" class="ax">max ${esc(fmt(max))}</text><line x1="${pad}" y1="12" x2="${W}" y2="12" stroke="#eef2f6" stroke-dasharray="3 3"/>
      ${data.map((d, i) => { const bh = (d.value / max) * (h - 12); const x = pad + i * bw + bw * 0.18; return `<g data-tip="<b>${esc(d.label)}</b><br>${esc(fmt(d.value))}"><rect x="${pad + i * bw}" y="0" width="${bw}" height="${h}" fill="transparent"/><path d="M${x},${h} v${-Math.max(0, bh - 4)} q0,-4 4,-4 h${bw * 0.64 - 8} q4,0 4,4 v${Math.max(0, bh - 4)} z" fill="#164c79" class="bar"/></g>${i % every === 0 ? `<text x="${pad + i * bw + bw / 2}" y="${h + 16}" text-anchor="middle" class="ax">${esc(d.label)}</text>` : ''}`; }).join('')}
    </svg>`;
  }
  function hbars(data, { fmt = (x) => x, extra } = {}) {
    const max = Math.max(1, ...data.map(d => d.value));
    return `<div class="hbars">${data.map(d => `<div class="hb" data-tip="<b>${esc(d.label)}</b><br>${esc(fmt(d.value))}${extra ? '<br>' + esc(extra(d)) : ''}"><span class="l">${esc(d.label)}</span><span class="t"><i style="width:${(d.value / max) * 100}%"></i></span><span class="v">${esc(fmt(d.value))}</span></div>`).join('')}</div>`;
  }

  function reportBody(m, f, forExport) {
    const label = PERIODS.find(p => p[0] === f.period)[1];
    return `
      <div class="grid g4 rep-kpis">${m.kpis.map(([l, v, s]) => `<div class="card"><small class="muted">${esc(l)}</small><div class="kv">${esc(v)}</div><small class="muted">${esc(s)}</small></div>`).join('')}</div>
      <div class="card"><h2>🔎 Trends &amp; insights</h2>${m.ins.length ? `<ul class="clean">${m.ins.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted">Not enough data in this period. Load the simulated history to see trends.</p>'}</div>
      <div class="grid g2">
        <div class="card"><h3>Requests submitted per week</h3>${vbars(m.wk)}</div>
        <div class="card"><h3>Approved spend per month (ZAR)</h3>${vbars(m.months, { fmt: App.zar })}</div>
        <div class="card"><h3>Approved spend by category · ${esc(label)}</h3>${hbars(m.byCat, { fmt: App.zar, extra: (d) => `${d.count} request(s) submitted` })}</div>
        <div class="card"><h3>Open pipeline by stage</h3>${hbars(m.pipeline, { fmt: (x) => x + ' request(s)' })}</div>
      </div>
      ${m.budget ? `<div class="card"><h3>Budget utilisation · ${esc(m.budget.fy)}</h3><table><thead><tr><th>Category</th><th class="right">Allocated</th><th class="right">Committed</th><th class="right">Pending</th><th class="right">Available</th><th style="width:200px">Used</th></tr></thead><tbody>
        ${Object.entries(m.budget.usage).map(([k, u]) => `<tr><td>${esc(CAT[k].label)}</td><td class="right">${App.zar(u.allocated)}</td><td class="right">${App.zar(u.committed)}</td><td class="right">${App.zar(u.pending)}</td><td class="right">${App.zar(u.available)}</td><td><div class="ubar"><i class="${u.available < 0 ? 'bad' : u.usedPct >= m.budget.threshold ? 'warn' : 'ok'}" style="width:${Math.min(100, u.usedPct)}%"></i><s style="left:${m.budget.threshold}%"></s></div><small>${u.usedPct}%</small></td></tr>`).join('')}
      </tbody></table></div>` : ''}
      <div class="grid g2">
        <div class="card"><h3>Top vendors by approved value</h3><table><thead><tr><th>Vendor</th><th>Categories</th><th class="right">Awards</th><th class="right">Value</th></tr></thead><tbody>${m.topVendors.map(v => `<tr><td>${esc(v.name)}</td><td class="small">${esc(Array.from(v.cats).join(', '))}</td><td class="right">${v.n}</td><td class="right">${App.zar(v.value)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No approvals in period</td></tr>'}</tbody></table></div>
        <div class="card"><h3>Compliance rejections by gate &amp; reason</h3><table><thead><tr><th>Gate</th><th>Reason</th><th class="right">Count</th></tr></thead><tbody>${m.rejRows.map(x => `<tr><td>${esc(x.gate)}</td><td>${esc(x.cat)}</td><td class="right">${x.n}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">No rejections in period</td></tr>'}</tbody></table></div>
      </div>
      ${forExport ? '' : ''}`;
  }

  const REPORT_CSS = `.rep-kpis .card{padding:14px}.kv{font-size:22px;font-weight:800;color:#164c79;margin:2px 0}.chart{width:100%;height:auto}.chart .ax{font-size:10px;fill:#596979}.chart .bar:hover{opacity:.8}.hbars .hb{display:grid;grid-template-columns:150px 1fr 110px;gap:8px;align-items:center;margin:6px 0;font-size:12px}.hbars .t{height:10px;background:#eef2f6;border-radius:99px;overflow:hidden}.hbars .t i{display:block;height:100%;background:#164c79;border-radius:0 4px 4px 0}.hbars .v{text-align:right}.ubar{position:relative;height:10px;background:#eef2f6;border-radius:99px}.ubar i{position:absolute;left:0;top:0;bottom:0;border-radius:99px}.ubar i.ok{background:#1e8e5a}.ubar i.warn{background:#b7791f}.ubar i.bad{background:#c0392b}.ubar s{position:absolute;top:-3px;bottom:-3px;width:2px;background:#1b2430}`;

  function reportText(m, f) {
    const label = PERIODS.find(p => p[0] === f.period)[1];
    return `Procurement analytics — SupplyFlow
Period: ${label}${f.cat ? ' · ' + CAT[f.cat].label : ''}${f.site ? ' · ' + f.site : ''} · generated ${new Date().toLocaleString('en-ZA')}

KEY FIGURES
${m.kpis.map(([l, v, s]) => `• ${l}: ${v}${s ? ' (' + s + ')' : ''}`).join('\n')}

TRENDS & INSIGHTS
${m.ins.map(x => '• ' + x).join('\n') || '• Not enough data in this period.'}

SPEND BY CATEGORY
${m.byCat.filter(c => c.value).map(c => `• ${c.label}: ${App.zar(c.value)}`).join('\n') || '• None'}

Open the live report (requires the Report viewer role): ${location.href.split('#')[0]}#/reports?${new URLSearchParams(f).toString()}

[SIMULATED DATA — demo only]`;
  }

  function standalone(m, f) {
    const label = PERIODS.find(p => p[0] === f.period)[1];
    const css = Array.from(document.styleSheets).map(s => { try { return Array.from(s.cssRules).map(r => r.cssText).join('\n'); } catch (e) { return ''; } }).join('\n');
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Procurement analytics — ${esc(label)}</title><style>${css}\n${REPORT_CSS}\nbody{padding:28px;background:#f0f5f8}</style></head><body>
      <h1>Procurement analytics</h1><p class="muted">${esc(label)}${f.cat ? ' · ' + esc(CAT[f.cat].label) : ''}${f.site ? ' · ' + esc(f.site) : ''} · snapshot generated ${new Date().toLocaleString('en-ZA')} by ${esc(App.state.account.name)} · <span class="sim">SIMULATED DATA</span></p>
      ${reportBody(m, f, true)}</body></html>`;
  }

  App.views.reports = (view, query) => {
    const p = new URLSearchParams(query || '');
    const f = { period: p.get('period') || '180', cat: p.get('cat') || '', site: p.get('site') || '' };
    if (!PERIODS.some(x => x[0] === f.period)) f.period = '180';
    const data = App.api('reportData');
    const m = compute(data.requests, f);
    const isAdmin = App.has(R.ADMIN);
    let viewers = [];
    if (isAdmin) { try { viewers = E.graph(App.token()).snapshot().users.filter(u => u.roles.includes(R.REPORTS) || u.roles.includes(R.ADMIN)); } catch (e) { /* ignore */ } }
    const defaultTo = viewers.filter(u => u.roles.includes(R.REPORTS)).map(u => u.upn).join(', ');
    view.innerHTML = `<style>${REPORT_CSS}</style>
      <div class="page-head"><div class="grow"><h1>📈 Reports &amp; analytics</h1><div class="muted">Spend, cycle time, AI adoption, compliance outcomes and budget — share with anyone who needs to know.</div></div></div>
      ${!data.hasHistory ? `<div class="alert info">Only ${data.requests.length} live request(s) so far — trends need history. ${isAdmin ? '<button class="btn sm ai" id="hist">Load 6 months of simulated history</button>' : 'Ask an Administrator to load the simulated history.'}</div>` : isAdmin ? '<div class="alert info small">Includes 46 <b>simulated historical</b> requests (IDs HIS-…) for trend analysis. <button class="btn sm" id="unhist">Remove simulated history</button></div>' : ''}
      <div class="card"><div class="btn-row">
        <label class="small">Period <select id="f-p" style="width:auto;display:inline-block;margin:0 0 0 4px">${PERIODS.map(([k, l]) => `<option value="${k}" ${k === f.period ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="small">Category <select id="f-c" style="width:auto;display:inline-block;margin:0 0 0 4px"><option value="">All</option>${Object.entries(CAT).map(([k, c]) => `<option value="${k}" ${k === f.cat ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label>
        <label class="small">Site <select id="f-s" style="width:auto;display:inline-block;margin:0 0 0 4px"><option value="">All</option>${D.SITES.map(s => `<option ${s === f.site ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
        <span class="spacer" style="flex:1"></span>
        <button class="btn sm primary" id="sh-open">📤 Share report</button></div></div>
      ${reportBody(m, f)}`;
    const go = () => App.go('#/reports?' + new URLSearchParams({ period: App.$('#f-p').value, cat: App.$('#f-c').value, site: App.$('#f-s').value }).toString());
    ['#f-p', '#f-c', '#f-s'].forEach(id => { App.$(id).onchange = go; });
    const h = App.$('#hist'); if (h) h.onclick = () => { App.api('loadHistory', generateHistory()); App.toast('Simulated history loaded', 'ok'); App.route(); };
    const uh = App.$('#unhist'); if (uh) uh.onclick = () => { App.api('clearHistory'); App.route(); };
    const link = location.href.split('#')[0] + '#/reports?' + new URLSearchParams(f).toString();

    App.$('#sh-open').onclick = () => {
      const md = App.modal({ title: 'Share this report', wide: true, body: `
        <div class="grid g2">
          <div><h3>✉ Email a summary</h3>
            <label class="f">To <span class="hint">(comma-separated)</span><input id="sh-to" value="${esc(defaultTo)}" placeholder="name@company.co.za"></label>
            <div class="btn-row">${App.mailPicker()}<button class="btn primary" id="sh-mail">Open email</button></div>
            <p class="small muted">Opens your mail app with the key figures, insights and a link to the live report. Download the HTML/PDF snapshot to attach it.</p>
            <h3 style="margin-top:14px">⬇ Export</h3>
            <div class="btn-row"><button class="btn" id="sh-html">Report snapshot (.html)</button><button class="btn" id="sh-print">Print / save as PDF</button><button class="btn" id="sh-csv">Data (.csv)</button></div>
            <h3 style="margin-top:14px">🔗 Live link</h3>
            <div class="btn-row"><input id="sh-link" value="${esc(link)}" readonly style="flex:1;margin:0"><button class="btn" id="sh-copy">Copy</button></div>
            <p class="small muted">The link opens this report with the same filters. Recipients sign in through Entra ID and need the <code>Procurement.ReportViewer</code> role.</p></div>
          <div><h3>👥 Who can open the live report</h3>
            ${isAdmin ? `<table><thead><tr><th>User</th><th>Access via</th></tr></thead><tbody>${viewers.map(u => `<tr><td>${esc(u.displayName)}<br><small class="muted">${esc(u.upn)}</small></td><td class="small">${u.roles.includes(R.ADMIN) ? 'Administrator' : 'Report viewer'}<br><small class="muted">${esc(u.groups.join(', '))}</small></td></tr>`).join('')}</tbody></table>
              <p class="small">To give someone access, add them to <b>SG-Procurement-Managers</b> (grants <code>Procurement.ReportViewer</code>: read-only reports, no requests, quotes or admin).</p><a class="btn sm" href="#/admin" data-x>Manage access →</a>`
              : '<p class="small">Access is granted by an Administrator through the <b>SG-Procurement-Managers</b> group (Report viewer role).</p>'}
          </div></div>` });
      const q = (s) => md.el.querySelector(s);
      q('#sh-mail').onclick = () => { const to = q('#sh-to').value.split(',').map(x => x.trim()).filter(Boolean); App.openEmail({ to, subject: `Procurement analytics — ${PERIODS.find(x => x[0] === f.period)[1]}`, body: reportText(m, f) }); App.api('logShare', 'email', to.join(', ')); };
      q('#sh-html').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([standalone(m, f)], { type: 'text/html' })); a.download = `procurement-report-${new Date().toISOString().slice(0, 10)}.html`; a.click(); App.api('logShare', 'download html'); };
      q('#sh-print').onclick = () => { const w = global.open('', '_blank'); if (!w) return App.toast('Pop-up blocked — allow pop-ups to print', 'err'); w.document.write(standalone(m, f)); w.document.close(); setTimeout(() => w.print(), 400); App.api('logShare', 'print/pdf'); };
      q('#sh-csv').onclick = () => {
        const cols = ['id', 'submitted', 'category', 'site', 'status', 'requester', 'vendor', 'delivered_zar', 'followed_ai', 'rejected_at', 'rejection_reason'];
        const rows = m.rows.map(r => [r.id, r.submitted, CAT[r.category].label, r.site, r.status, r.requesterName, r.decision ? r.decision.vendorName : '', r.decision ? Math.round(r.decision.delivered) : '', r.decision ? r.decision.followedAI : '', r.rejection ? r.rejection.gate : '', r.rejection ? r.rejection.category : '']);
        const csv = [cols].concat(rows).map(x => x.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'procurement-requests.csv'; a.click(); App.api('logShare', 'download csv');
      };
      q('#sh-copy').onclick = () => { App.copyText(link); App.toast('Link copied', 'ok'); App.api('logShare', 'copy link'); };
    };
  };
})(window);
