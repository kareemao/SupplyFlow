/* ============================================================================
 * agents.js — the five Decision-Support agents (SIMULATED).
 *
 * In the target solution each agent is a Copilot Studio agent backed by
 * Azure OpenAI (AI Foundry). For a self-contained demo they are implemented
 * as deterministic rule-based functions with the SAME inputs/outputs and
 * hand-off contract the proposal describes:
 *   • every output carries an evidenceId, a timestamp and `simulated: true`
 *   • agents pass structured records (request / shortlist / RFQ / quotes),
 *     never free-form chat
 *   • Agent 5 uses fixed, buyer-approved weights; the "AI" part explains
 *     the result in plain language and lists clarifications/negotiation
 *     points/loopholes
 * Agents ADVISE. They never award, send real email or write to an ERP.
 * ========================================================================== */
(function (global) {
  'use strict';
  const D = global.MockData;
  const CAT = D.CATEGORIES;

  let evSeq = 0;
  const evid = (a) => `EV-${a}-${Date.now().toString(36).toUpperCase()}${(++evSeq).toString(36).toUpperCase()}`;
  const nowIso = () => new Date().toISOString();
  const lc = (s) => String(s || '').toLowerCase();
  const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
  const median = (arr) => { const s = [...arr].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const round = (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n;
  function hashStr(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
  function rng(seed) { let h = hashStr(String(seed)) || 1; return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; }

  // ======================================================================
  // AGENT 1 — Validate: classify, extract, check completeness, ask questions
  // ======================================================================
  const EXTRACTORS = {
    valves: {
      valveType: (t) => { const m = t.match(/\b(gate|globe|ball|butterfly|check)\b/i); return m && m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(); },
      size: (t) => {
        let m = t.match(/\bDN\s?-?(\d{2,3})\b/i); if (m) return 'DN' + m[1];
        m = t.match(/\b(\d{1,2})\s?(?:"|inch|in\b|”)/i); const map = { 1: 25, 2: 50, 3: 80, 4: 100, 6: 150, 8: 200 };
        return m && map[m[1]] ? 'DN' + map[m[1]] : null;
      },
      pressureClass: (t) => { let m = t.match(/\b(?:class|asme|ansi|#)\s?(150|300|600)\b/i) || t.match(/\b(150|300|600)\s?(?:#|lb)\b/i); if (m) return 'ASME ' + m[1]; m = t.match(/\bPN\s?(16|40)\b/i); return m ? 'PN' + m[1] : null; },
      material: (t) => /\bwcb\b|carbon steel/i.test(t) ? 'Carbon steel (WCB)' : /cf8m|\b316\b|stainless/i.test(t) ? 'Stainless steel (CF8M)' : /duplex/i.test(t) ? 'Duplex' : /cast iron/i.test(t) ? 'Cast iron' : null,
      endConnection: (t) => /flange|\brf\b|raised face/i.test(t) ? 'Flanged RF' : /butt\s?-?weld|\bbw\b/i.test(t) ? 'Butt weld' : /thread|\bnpt\b/i.test(t) ? 'Threaded' : /socket\s?-?weld|\bsw\b/i.test(t) ? 'Socket weld' : null,
      certificates: (t) => /3\.1/.test(t) && /api\s?598|pressure test/i.test(t) ? 'EN 10204 3.1 + API 598 test' : /3\.1/.test(t) ? 'EN 10204 3.1' : /2\.2/.test(t) ? 'EN 10204 2.2' : /test cert|certificate|mtc/i.test(t) ? { value: 'EN 10204 3.1 + API 598 test', interpreted: '“test certificates” interpreted as EN 10204 3.1 material certs + API 598 pressure test — please confirm' } : null
    },
    pumps: {
      pumpType: (t) => /centrifugal/i.test(t) ? 'Centrifugal' : /positive displacement|\bpd\b|gear pump|screw pump/i.test(t) ? 'Positive displacement' : /submersible/i.test(t) ? 'Submersible' : null,
      flowRate: (t) => { const m = t.match(/(\d+)\s?m(?:3|³)\s?\/\s?h/i); if (!m) return null; const v = +m[1]; return [25, 50, 100, 200].reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a) + ' m³/h'; },
      head: (t) => { const m = t.match(/head\s?(?:of)?\s?(\d+)\s?m\b/i) || t.match(/(\d+)\s?m\s?head/i); if (!m) return null; const v = +m[1]; return [20, 40, 60, 80].reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a) + ' m'; },
      material: (t) => /316|stainless/i.test(t) ? 'Stainless steel 316' : /duplex/i.test(t) ? 'Duplex' : /cast iron/i.test(t) ? 'Cast iron' : null,
      atex: (t) => /zone\s?1\b/i.test(t) ? 'Zone 1 (ATEX)' : /zone\s?2\b/i.test(t) ? 'Zone 2 (ATEX)' : /non[-\s]?hazardous|safe area/i.test(t) ? 'Non-hazardous' : null
    },
    ppe: {
      itemType: (t) => /coverall/i.test(t) ? 'Flame-retardant coveralls' : /boot/i.test(t) ? 'Safety boots' : /glove/i.test(t) ? 'Chemical gloves' : /hard\s?hat|helmet/i.test(t) ? 'Hard hats' : null,
      standard: (t) => { const m = t.match(/\b(ISO(?:\/IEC)?\s?\d{3,5}|ANSI\/ISEA\s?\d{3}|EN\s?\d{3})\b/i); return m ? m[1].toUpperCase().replace(/(ISO(?:\/IEC)?|ANSI\/ISEA|EN)\s?/, '$1 ') : null; },
      sizes: (t) => /sizes?\s?(?:breakdown|list|:)/i.test(t) ? 'Mixed (supply size list)' : null
    },
    calibration: {
      instruments: (t) => /pressure transmitter/i.test(t) ? 'Pressure transmitters' : /temperature/i.test(t) ? 'Temperature transmitters' : /flow ?meter/i.test(t) ? 'Flow meters' : null,
      accreditation: (t) => /17025/i.test(t) ? 'ISO/IEC 17025' : null,
      location: (t) => /on[-\s]?site/i.test(t) ? 'On-site' : /off[-\s]?site|vendor lab/i.test(t) ? 'Off-site (vendor lab)' : null
    },
    gaskets: {
      gasketType: (t) => /spiral\s?wound|\bswg\b/i.test(t) ? 'Spiral wound' : /\brtj\b|ring[-\s]?type/i.test(t) ? 'Ring-type joint (RTJ)' : /fibre|fiber|sheet/i.test(t) ? 'Compressed fibre sheet' : null,
      size: (t) => { const m = t.match(/\bDN\s?-?(\d{2,3})\b/i); return m ? 'DN' + m[1] : null; },
      pressureClass: (t) => { const m = t.match(/\b(?:class|asme|ansi|#)\s?(150|300|600)\b/i); return m ? 'ASME ' + m[1] : null; },
      material: (t) => /ptfe/i.test(t) ? '316L / PTFE' : /graphite/i.test(t) ? '316L / graphite' : /soft iron/i.test(t) ? 'Soft iron (RTJ)' : null
    },
    scaffolding: {
      scope: (t) => /column/i.test(t) ? 'Column access' : /tank/i.test(t) ? 'Tank access' : /pipe ?rack/i.test(t) ? 'Pipe rack' : /shutdown/i.test(t) ? 'Mixed shutdown scope' : null,
      height: (t) => { const m = t.match(/(\d+)\s?m\b(?!³)/i); if (!m) return null; const v = +m[1]; return v <= 10 ? 'Up to 10 m' : v <= 30 ? '10–30 m' : 'Above 30 m'; },
      certification: (t) => /12811/i.test(t) ? 'EN 12811 + competent inspector' : null
    }
  };

  function classify(text) {
    const t = lc(text);
    const scores = Object.entries(CAT).map(([k, c]) => [k, c.keywords.reduce((s, kw) => s + (t.includes(kw) ? (kw.length > 4 ? 2 : 1) : 0), 0)]).sort((a, b) => b[1] - a[1]);
    return scores[0][1] > 0 ? { key: scores[0][0], confidence: Math.min(0.98, 0.55 + scores[0][1] * 0.1) } : null;
  }

  function validate(req) {
    const text = `${req.title || ''}. ${req.description || ''}. ${req.notes || ''}`;
    const cls = req.category ? { key: req.category, confidence: 1, chosenByUser: true } : classify(text);
    const trace = [];
    trace.push(cls ? `Classified as ${CAT[cls.key].label} (${CAT[cls.key].type}) — confidence ${Math.round(cls.confidence * 100)}%${cls.chosenByUser ? ' (selected by requester)' : ''}` : 'Could not classify the request from the text');
    const specs = Object.assign({}, req.specs || {});
    const extracted = []; const warnings = [];
    let quantity = req.quantity, site = req.site, requiredBy = req.requiredBy;

    if (!quantity) { const m = text.match(/\b(\d{1,5})\s?(?:x\s?)?(?:(?!\d)[\w"”-]+\s+){0,3}?(?:units?|pcs|pieces|no\.?|off|valves?|pumps?|pairs?|instruments?|transmitters?|coveralls?|boots?|gloves|hard hats|gaskets?|seals?|items?|weeks?)\b/i); if (m) { quantity = +m[1]; extracted.push({ field: 'Quantity', value: quantity, from: m[0] }); } }
    if (!site) {
      const m = text.match(/\b(main plant|regional distribution cent(?:re|er)|service hub)\b/i);
      if (m) {
        site = D.SITES.find(s => s.toLowerCase() === m[0].toLowerCase()) || m[0];
        extracted.push({ field: 'Delivery site', value: site, from: m[0] });
      }
    }
    if (!requiredBy) { const m = text.match(/\b(20\d\d-\d\d-\d\d)\b/); if (m) { requiredBy = m[1]; extracted.push({ field: 'Required-by date', value: requiredBy, from: m[0] }); } }

    let fields = [];
    if (cls) {
      fields = CAT[cls.key].fields;
      const ex = EXTRACTORS[cls.key] || {};
      fields.forEach(f => {
        if (specs[f.key]) return;
        const r = ex[f.key] && ex[f.key](text);
        if (r) {
          const v = typeof r === 'object' ? r.value : r;
          specs[f.key] = v;
          extracted.push({ field: f.label, value: v, from: 'description' });
          if (r.interpreted) warnings.push(r.interpreted);
        }
      });
    }
    const missing = [];
    if (!cls) missing.push({ key: 'category', label: 'Category', question: 'What kind of product or service is this? Please pick a category.' });
    D.COMMON_FIELDS.forEach(f => { const v = { quantity, site, requiredBy }[f.key]; if (!v) missing.push({ key: f.key, label: f.label, question: f.q }); });
    fields.forEach(f => { if (!specs[f.key]) missing.push({ key: f.key, label: f.label, question: f.q, options: f.options, spec: true }); });

    if (quantity && quantity <= 0) warnings.push('Quantity must be greater than zero.');
    if (requiredBy) {
      const days = daysBetween(new Date().toISOString().slice(0, 10), requiredBy);
      if (days < 0) warnings.push('Required-by date is in the past.');
      else if (days < 21) warnings.push(`Only ${days} days until required date — typical lead time for this category is 3–6 weeks (urgency flag).`);
    }
    if ((req.description || '').trim().length < 25) warnings.push('Description is very short — add context such as the equipment tag, process fluid or purpose.');

    const total = D.COMMON_FIELDS.length + fields.length + (cls ? 0 : 1);
    const score = Math.round(((total - missing.length) / Math.max(total, 1)) * 100);
    trace.push(`Extracted ${extracted.length} value(s) from free text`);
    trace.push(`${missing.length} required field(s) missing → completeness ${score}%`);
    const status = missing.length === 0 ? 'Complete' : 'Incomplete';
    const c = cls && CAT[cls.key];
    const specLine = c ? fields.map(f => specs[f.key]).filter(Boolean).join(', ') : '';
    return {
      agent: 'Agent 1 · Validate', evidenceId: evid('A1'), ts: nowIso(), simulated: true,
      category: cls ? cls.key : null, categoryLabel: c ? c.label : null, type: c ? c.type : null, confidence: cls ? cls.confidence : 0,
      normalised: { quantity, unit: c ? c.unit : '', site, requiredBy, specs },
      summary: c ? `${quantity || '?'} × ${c.label}${specLine ? ' — ' + specLine : ''}; deliver to ${site || '?'} by ${requiredBy || '?'}` : 'Unclassified request',
      extracted, missing, warnings, score, status, trace
    };
  }

  // ======================================================================
  // AGENT 2 — Discover & pre-vet suppliers
  // ======================================================================
  const NEAR = {
    'Main Plant': ['Vanderbijlpark', 'Vereeniging', 'Germiston', 'Johannesburg', 'Boksburg', 'Midrand'],
    'Regional Distribution Centre': ['Durban', 'Witbank', 'Boksburg', 'Kempton Park'],
    'Service Hub': ['Cape Town', 'Kimberley', 'Welkom']
  };
  function vettingOverall(v) {
    const st = Object.values(v).map(x => x.status);
    return st.includes('Fail') ? 'Fail' : st.includes('Flag') ? 'Flag' : st.includes('Review required') ? 'Review required' : 'Pass';
  }
  function discover(req, { max = 10 } = {}) {
    const val = req.validation; const cat = val.category; const specs = val.normalised.specs;
    const siteKey = val.normalised.site;
    const pool = D.SUPPLIERS.filter(s => s.categories.includes(cat));
    const trace = [`Searched mock ERP supplier master + mock B2B directory for “${CAT[cat].label}” → ${pool.length} candidate(s)`];
    const scored = pool.map(s => {
      const reasons = []; const gaps = []; let hit = 0, miss = 0;
      Object.entries(specs).forEach(([k, v]) => {
        const cap = s.capabilities[k];
        if (!cap) return;
        if (cap.includes(v)) { hit++; reasons.push(`${v}`); } else { miss++; gaps.push(`No ${v} in catalogue`); }
      });
      const capScore = hit + miss ? hit / (hit + miss) : 0.7;
      const overall = vettingOverall(s.vetting);
      const near = (NEAR[siteKey] || []).includes(s.city);
      let score = capScore * 60 + (s.source === 'ERP registered' ? 10 : 0) + (s.rating / 5) * 20 + (near ? 10 : 0);
      score -= { Fail: 8, Flag: 4, 'Review required': 2, Pass: 0 }[overall];
      if (s.source === 'ERP registered') reasons.push('ERP-registered supplier'); else reasons.push('Found in B2B directory (not yet registered)');
      if (near) reasons.push(`Near ${siteKey} (${s.city})`);
      return { vendorId: s.id, name: s.name, source: s.source, city: s.city, email: s.email, rating: s.rating, diversityLevel: s.diversityLevel, avgLeadDays: s.avgLeadDays,
        matchScore: Math.max(0, Math.min(100, Math.round(score))), capabilityFit: Math.round(capScore * 100), reasons, gaps, vetting: s.vetting, vettingOverall: overall,
        include: overall !== 'Fail' && capScore >= 0.5 };
    }).sort((a, b) => b.matchScore - a.matchScore);
    const shortlist = scored.slice(0, max);
    const fails = shortlist.filter(s => s.vettingOverall === 'Fail').length;
    trace.push(`Ranked by capability fit (60), registration (10), rating (20), proximity (10), minus vetting penalty`);
    trace.push(`Pre-vetted ${shortlist.length} vendor(s) across ${D.VETTING_CHECKS.join(' → ')} (SIMULATED)`);
    if (fails) trace.push(`${fails} vendor(s) failed a vetting check → recommended for exclusion`);
    return {
      agent: 'Agent 2 · Discover', evidenceId: evid('A2'), ts: nowIso(), simulated: true,
      requested: max, found: shortlist.length,
      shortage: shortlist.length === 0 ? `No supplier in the ERP vendor master or the B2B directory matches “${CAT[cat].label}”. Run an internet search to find candidate suppliers.`
        : shortlist.length < max ? `Only ${shortlist.length} suitable supplier(s) exist in the ERP master and B2B directory for this category (requested ${max}). You can extend the list with an internet search.` : null,
      shortlist, trace
    };
  }

  // ======================================================================
  // AGENT 3 — Draft RFQ + email + follow-up, unique reference
  // ======================================================================
  function rfqNumber(seq, reqId) {
    const y = new Date().getFullYear();
    const chk = 'ABCDEFGHJKLMNPQRSTUVWXYZ'[hashStr(reqId + seq) % 24];
    return `RFQ-${y}-${String(seq).padStart(5, '0')}-${chk}`;
  }
  function draftRfq(req, vendors, seq, buyer, weights) {
    const val = req.validation; const c = CAT[val.category]; const n = val.normalised;
    const ref = rfqNumber(seq, req.id);
    const closing = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    const docs = D.COMPLIANCE_DOCS.common.concat(D.COMPLIANCE_DOCS[c.type]);
    const specRows = c.fields.map(f => ({ label: f.label, value: n.specs[f.key] }));
    const w = weights || { cost: 35, fit: 30, lead: 25, terms: 10 };
    const body =
`Dear Supplier,

REQUEST FOR QUOTATION — ${ref}

Your procurement team invites you to quote for the supply described below. Please quote the reference ${ref} on all correspondence.

1. Scope: ${n.quantity} ${c.unit}(s) — ${c.label}
${specRows.map(r => `   • ${r.label}: ${r.value}`).join('\n')}
2. Delivery: ${n.site}, required on site by ${n.requiredBy}. Please quote DDP site (Incoterms® 2020) or state the alternative.
3. Price: unit price and total in ZAR excl. VAT; delivery, certification and packaging costs shown separately.
4. Please state: lead time (calendar days), payment terms, quote validity (min. 60 days), warranty, and any exceptions or conditions.
5. Compliance documents required with the quotation:
${docs.map(d => `   ☐ ${d}`).join('\n')}
6. Evaluation (for information): cost ${w.cost}% · technical fit ${w.fit}% · lead time ${w.lead}% · commercial terms ${w.terms}%. Lowest price does not guarantee award.
7. Closing date: ${closing} 12:00 SAST. Submit to the buyer below.

Kind regards,
${buyer}
Procurement — Supply Chain
[SIMULATED RFQ — demo only, not a real solicitation]`;
    return {
      agent: 'Agent 3 · Draft RFQ', evidenceId: evid('A3'), ts: nowIso(), simulated: true,
      rfqNumber: ref, closingDate: closing, complianceDocs: docs, specRows, vendors: vendors.map(v => ({ vendorId: v.vendorId, name: v.name, email: v.email })),
      email: { subject: `${ref} | Request for Quotation | ${n.quantity} × ${c.label} | closes ${closing}`, body },
      followUp: { subject: `Reminder: ${ref} closes ${closing}`, body: `Dear Supplier,\n\nThis is a reminder that quotations for ${ref} close on ${closing} at 12:00 SAST. If you do not intend to quote, please let us know so that we can update our records.\n\nOutstanding compliance documents must accompany your quotation:\n${docs.map(d => '  • ' + d).join('\n')}\n\nKind regards,\n${buyer}\n[SIMULATED]` },
      status: 'Draft — awaiting buyer approval',
      trace: [`Generated unique reference ${ref}`, `Built RFQ from validated specification (${specRows.length} spec lines)`, `Requested ${docs.length} compliance documents (${c.type} checklist)`, `Prepared email + follow-up for ${vendors.length} vendor(s)`]
    };
  }

  // ======================================================================
  // AGENT 4 — Market price benchmark (like-for-like normalisation)
  // ======================================================================
  const CLASS_F = { 'ASME 150': 1, 'ASME 300': 1.38, 'ASME 600': 2.1, 'PN16': 0.9, 'PN40': 1.2 };
  function benchmark(req, opts = {}) {
    const val = req.validation; const cat = val.category; const n = val.normalised; const unit = CAT[cat].unit;
    const today = new Date();
    const refs = D.PRICE_REFS.filter(r => r.category === cat).concat(opts.web ? D.WEB_PRICES.filter(r => r.category === cat).map(r => Object.assign({ web: true }, r)) : []);
    const typeKey = cat === 'gaskets' ? 'gasketType' : 'valveType';
    const rows = refs.map(r => {
      const out = { id: r.id, web: !!r.web, desc: r.desc, source: r.source, date: r.date, original: `${r.currency} ${r.price.toLocaleString('en-ZA')} / ${r.unit}`, adjustments: [], included: true, exact: true };
      let p = r.price;
      if (r.currency === 'USD') { p *= D.USD_ZAR; out.adjustments.push(`USD→ZAR @ ${D.USD_ZAR} (mock rate)`); }
      const months = (today - new Date(r.date)) / (30.4 * 86400000);
      if (months > 18) { out.included = false; out.reason = `Older than 18 months (${r.date}) — stale`; }
      const box = r.unit.match(/box of (\d+)/i);
      if (box) { p /= +box[1]; out.adjustments.push(`Per-${unit} from ${r.unit}`); }
      else if (r.unit !== unit) { out.included = false; out.reason = `Unit “${r.unit}” is not like-for-like with “${unit}”`; }
      if ((cat === 'valves' || cat === 'gaskets') && out.included) {
        const a = r.attrs, s = n.specs;
        if (a[typeKey] !== s[typeKey]) { out.included = false; out.reason = `Different type (${a[typeKey]})`; }
        else if (a.material !== s.material) { out.included = false; out.reason = `Different material (${a.material}) — not comparable`; }
        else {
          if (a.size !== s.size) { const f = Math.pow(parseInt(s.size.slice(2)) / parseInt(a.size.slice(2)), 1.3); p *= f; out.adjustments.push(`Size ${a.size}→${s.size} ×${f.toFixed(2)}`); out.exact = false; }
          if (a.pressureClass !== s.pressureClass && CLASS_F[a.pressureClass] && CLASS_F[s.pressureClass]) { const f = CLASS_F[s.pressureClass] / CLASS_F[a.pressureClass]; p *= f; out.adjustments.push(`${a.pressureClass}→${s.pressureClass} ×${f.toFixed(2)}`); out.exact = false; }
        }
      } else if (out.included) {
        const key = Object.keys(r.attrs)[0];
        if (key && n.specs[key] && r.attrs[key] !== n.specs[key]) { out.exact = false; out.adjustments.push(`Different ${key} (${r.attrs[key]}) — low weight`); }
      }
      if (out.included && months > 0.5) { const f = 1 + 0.005 * months; p *= f; out.adjustments.push(`Escalated ${months.toFixed(1)} mo @ 0.5%/mo`); }
      out.normalised = round(p);
      return out;
    });
    const inc = rows.filter(r => r.included);
    const prices = inc.map(r => r.normalised);
    const med = prices.length ? median(prices) : null;
    const exactCount = inc.filter(r => r.exact).length;
    const confidence = inc.length >= 4 && exactCount >= 2 ? 'High' : inc.length >= 2 ? 'Medium' : inc.length === 1 ? 'Low' : 'None';
    return {
      agent: 'Agent 4 · Benchmark', evidenceId: evid('A4'), ts: nowIso(), simulated: true,
      unit, currency: 'ZAR', quantity: n.quantity,
      low: prices.length ? Math.min(...prices) : null, median: med ? round(med) : null, high: prices.length ? Math.max(...prices) : null,
      totalEstimate: med ? round(med * n.quantity) : null, confidence, rows, webSearched: !!opts.web,
      needsWebSearch: !opts.web && inc.length < 2,
      limitations: [
        opts.web ? 'Includes SIMULATED internet price listings (unverified sellers) — confirm before relying on them.' : 'Approved internal/mock references only — internet price search not run.',
        'Excludes VAT, delivery and certification costs unless stated.',
        `Currency converted at a fixed mock rate (USD 1 = ZAR ${D.USD_ZAR}).`,
        'Size/class adjustments use simple engineering ratios — indicative, buyer to review.'
      ],
      trace: [opts.web ? `Searched the internet (SIMULATED) for “${CAT[cat].label} ${Object.values(n.specs).join(' ')} price” → ${rows.filter(x => x.web).length} listing(s)` : 'Searched approved price references', `Considered ${rows.length} reference(s)`, `${inc.length} used (${exactCount} exact match), ${rows.length - inc.length} excluded`, med ? `Median ZAR ${round(med).toLocaleString('en-ZA')} per ${unit}` : 'No usable references']
    };
  }

  // ======================================================================
  // AGENT 5 — Compare quotes, score, recommend, explain
  // ======================================================================
  const INCOTERM_SCORE = { DDP: 100, DAP: 85, CPT: 70, FCA: 50, EXW: 30 };
  function termsScore(q) {
    const pay = q.paymentTermsDays >= 60 ? 100 : q.paymentTermsDays >= 45 ? 85 : q.paymentTermsDays >= 30 ? 70 : 30;
    const valid = q.validityDays >= 60 ? 100 : q.validityDays >= 30 ? 80 : 40;
    const war = q.warrantyMonths >= 18 ? 100 : q.warrantyMonths >= 12 ? 75 : 40;
    const inc = INCOTERM_SCORE[(q.incoterm || '').split(' ')[0].toUpperCase()] ?? 50;
    return round(pay * 0.4 + valid * 0.2 + war * 0.2 + inc * 0.2, 1);
  }
  const LOOPHOLE_PATTERNS = [
    [/exchange rate|forex|currency fluct/i, 'Price can move with exchange rate — request fixed ZAR price or agreed base rate'],
    [/subject to (prior sale|stock|availability)/i, 'Availability not committed (“subject to prior sale/stock”) — request a firm reservation'],
    [/escalat/i, 'Price escalation clause — cap or remove escalation'],
    [/partial deliver/i, 'Partial deliveries allowed — align with site need for complete set'],
    [/exclud/i, 'Quote has exclusions — confirm full scope is priced'],
    [/ex works|exw/i, 'Ex-works pricing — freight, insurance and risk are not included']
  ];

  function evaluate(req, quotes, weights, trigger, budget) {
    const val = req.validation; const n = val.normalised; const c = CAT[val.category];
    const bm = req.benchmark; const shortlist = (req.discovery && req.discovery.shortlist) || [];
    const confirmed = new Set((req.confirmedVendors || []));
    const rfqRef = req.rfq && req.rfq.rfqNumber;
    const daysAvail = Math.max(1, daysBetween(new Date().toISOString().slice(0, 10), n.requiredBy));
    const reqDocs = req.rfq ? req.rfq.complianceDocs : D.COMPLIANCE_DOCS.common;
    const w = weights;

    const rows = quotes.map(q => {
      const v = shortlist.find(s => s.vendorId === q.vendorId);
      const flags = []; const clar = []; const nego = []; const loop = [];
      let eligible = true;
      if (!v) { flags.push('Vendor not on the confirmed shortlist'); clar.push('Vendor was not shortlisted by Agent 2 — buyer to confirm eligibility'); }
      else if (!confirmed.has(q.vendorId)) { flags.push('Vendor not confirmed by buyer'); }
      const vet = v ? v.vettingOverall : 'Review required';
      if (vet === 'Fail') { eligible = false; flags.push('Failed pre-vetting (SIMULATED) — ineligible'); }
      else if (vet !== 'Pass' && v) { const items = Object.entries(v.vetting).filter(([, x]) => x.status !== 'Pass').map(([k, x]) => `${k}: ${x.detail}`); clar.push(`Vetting ${vet.toLowerCase()} — ${items.join('; ')}`); }
      if (rfqRef && q.rfqReference && q.rfqReference !== rfqRef) clar.push(`Quote references ${q.rfqReference}, expected ${rfqRef}`);

      const fx = (q.currency || 'ZAR').toUpperCase() === 'USD' ? D.USD_ZAR : 1;
      const unitZar = q.unitPrice * fx;
      const qty = q.quantity || n.quantity;
      if (qty !== n.quantity) clar.push(`Quoted quantity ${qty} ≠ requested ${n.quantity}`);
      const goods = unitZar * n.quantity;
      let delivery = (q.deliveryCost || 0) * fx; const adds = [];
      const inc = (q.incoterm || '').split(' ')[0].toUpperCase();
      if ((inc === 'EXW' || inc === 'FCA') && !q.deliveryCost) { const est = goods * 0.025; delivery += est; adds.push(`+ est. freight/insurance ZAR ${round(est).toLocaleString('en-ZA')} (${inc})`); loop.push(`${inc} terms — freight, insurance and transfer of risk not included in price`); }
      const certsNeeded = n.specs.certificates && n.specs.certificates !== 'None';
      let certCost = 0;
      if (certsNeeded && q.includesCertificates === false) { certCost = q.certificateCost ? q.certificateCost * fx * n.quantity : goods * 0.04; adds.push(`+ certificates ZAR ${round(certCost).toLocaleString('en-ZA')} (excluded from unit price)`); loop.push('Test certificates excluded from unit price — headline price is not like-for-like'); }
      const delivered = goods + delivery + certCost;

      // technical fit
      const specKeys = c.fields.map(f => f.key);
      const dev = [];
      specKeys.forEach(k => { const qv = q.specs && q.specs[k]; if (!qv) dev.push(`${c.fields.find(f => f.key === k).label}: not stated`); else if (lc(qv) !== lc(n.specs[k])) dev.push(`${c.fields.find(f => f.key === k).label}: offered “${qv}”, required “${n.specs[k]}”`); });
      const specPct = (specKeys.length - dev.length) / specKeys.length;
      const missingDocs = reqDocs.filter(d => !(q.complianceDocs || []).some(x => lc(x).slice(0, 12) === lc(d).slice(0, 12)));
      const docPct = (reqDocs.length - missingDocs.length) / reqDocs.length;
      const fit = round((specPct * 0.8 + docPct * 0.2) * 100, 1);
      dev.forEach(x => clar.push('Spec deviation — ' + x));
      if (dev.some(x => /pressure class|material|valve type|size/i.test(x))) flags.push('Critical spec deviation');
      if (missingDocs.length) clar.push(`Missing compliance documents: ${missingDocs.join(', ')}`);

      // lead time
      const lt = q.leadTimeDays;
      const leadScore = round(lt <= daysAvail ? 100 - (lt / daysAvail) * 30 : Math.max(0, 60 - (lt - daysAvail) * 3), 1);
      if (lt > daysAvail) { flags.push(`Late: ${lt} days vs ${daysAvail} available`); nego.push(`Expedite delivery — quoted ${lt} days, need ≤ ${daysAvail}`); }

      const terms = termsScore(q);
      if (q.validityDays < 30) loop.push(`Short quote validity (${q.validityDays} days) — price may lapse before approvals complete`);
      if (q.paymentTermsDays < 30) nego.push(`Payment terms ${q.paymentTermsDays} days — request standard 60 days`);
      (q.conditions || []).forEach(cond => LOOPHOLE_PATTERNS.forEach(([re, msg]) => { if (re.test(cond) && !loop.includes(msg)) loop.push(msg); }));

      // benchmark
      let vsBench = null;
      if (bm && bm.median) {
        vsBench = round(((unitZar - bm.median) / bm.median) * 100, 1);
        if (vsBench > 10) nego.push(`Unit price ${vsBench}% above market median (ZAR ${bm.median.toLocaleString('en-ZA')}) — target ≤ ZAR ${round(bm.median * 1.03).toLocaleString('en-ZA')}`);
        if (vsBench < -25) loop.push(`Unit price ${Math.abs(vsBench)}% below market median — verify specification, scope and quality (risk of abnormally low bid)`);
      }
      if (n.quantity >= 20) nego.push(`Volume of ${n.quantity} units — ask for a volume discount`);
      if (q.paymentTermsDays >= 60 && q.validityDays >= 60 && !nego.length) nego.push('Commercially strong — confirm firm delivery date in the order');

      return { quoteId: q.id, vendorId: q.vendorId, vendorName: q.vendorName || (v && v.name) || q.vendorId, eligible, vetting: vet,
        unitZar: round(unitZar), goods: round(goods), delivery: round(delivery), certCost: round(certCost), delivered: round(delivered), adds,
        leadTimeDays: lt, incoterm: q.incoterm, paymentTermsDays: q.paymentTermsDays, validityDays: q.validityDays, warrantyMonths: q.warrantyMonths,
        vsBench, fit, leadScore, terms, deviations: dev, missingDocs, flags, clarifications: clar, negotiation: nego, loopholes: loop };
    });

    const elig = rows.filter(r => r.eligible);
    const minCost = elig.length ? Math.min(...elig.map(r => r.delivered)) : 1;
    rows.forEach(r => {
      r.costScore = r.eligible ? round((minCost / r.delivered) * 100, 1) : 0;
      r.total = r.eligible ? round((r.costScore * w.cost + r.fit * w.fit + r.leadScore * w.lead + r.terms * w.terms) / (w.cost + w.fit + w.lead + w.terms), 1) : 0;
    });
    rows.sort((a, b) => (b.eligible - a.eligible) || (b.total - a.total));
    rows.forEach((r, i) => { r.rank = r.eligible ? i + 1 : null; });

    const best = rows.find(r => r.eligible);
    const second = rows.filter(r => r.eligible)[1];
    let budgetCheck = null;
    if (budget && budget.usage && budget.usage[val.category]) {
      const u = budget.usage[val.category];
      rows.forEach(x => { if (x.eligible && x.delivered > u.available) x.flags.push('Exceeds remaining category budget'); });
      if (best) budgetCheck = { fy: budget.fy, category: c.label, allocated: u.allocated, available: u.available, delivered: best.delivered, remainingAfter: u.available - best.delivered, within: best.delivered <= u.available, pctOfAvailable: u.available > 0 ? round((best.delivered / u.available) * 100, 1) : null };
    }
    let explanation = 'No eligible quotation yet.';
    if (best) {
      const parts = [`${best.vendorName} scores highest (${best.total}/100) on the buyer-approved weights (cost ${w.cost}%, fit ${w.fit}%, lead time ${w.lead}%, terms ${w.terms}%).`];
      parts.push(`Normalised delivered cost is ZAR ${best.delivered.toLocaleString('en-ZA')}${best.vsBench != null ? ` (unit ${best.vsBench >= 0 ? '+' : ''}${best.vsBench}% vs market median)` : ''}, technical fit ${best.fit}%, lead time ${best.leadTimeDays} days.`);
      if (second) {
        const why = [];
        if (best.fit > second.fit) why.push(`better technical/compliance fit (${best.fit}% vs ${second.fit}%)`);
        if (best.delivered < second.delivered) why.push(`lower delivered cost (by ZAR ${(second.delivered - best.delivered).toLocaleString('en-ZA')})`);
        else if (best.delivered > second.delivered) why.push(`despite costing ZAR ${(best.delivered - second.delivered).toLocaleString('en-ZA')} more delivered`);
        if (best.terms > second.terms) why.push(`stronger commercial terms`);
        if (best.leadScore > second.leadScore) why.push(`shorter lead time`);
        const lowestHeadline = rows.filter(r => r.eligible).reduce((a, b) => (a.unitZar < b.unitZar ? a : b));
        if (lowestHeadline.vendorId !== best.vendorId) why.push(`${lowestHeadline.vendorName} had the lowest headline unit price, but after normalising ${lowestHeadline.adds.length ? 'hidden costs and ' : ''}${lowestHeadline.deviations.length ? 'spec deviations' : 'terms'} it ranks lower`);
        parts.push(`Compared with ${second.vendorName} (${second.total}): ${why.join('; ') || 'marginally better overall'}.`);
      }
      if (best.vetting !== 'Pass') parts.push(`Note: vetting is “${best.vetting}” — resolve before award.`);
      if (budgetCheck) parts.push(budgetCheck.within ? `Budget: fits within the remaining ${budgetCheck.category} budget (${budgetCheck.pctOfAvailable}% of ZAR ${Math.round(budgetCheck.available).toLocaleString('en-ZA')} available, ${budgetCheck.fy}).` : `Budget: EXCEEDS the remaining ${budgetCheck.category} budget by ZAR ${Math.round(-budgetCheck.remainingAfter).toLocaleString('en-ZA')} — a budget exception is needed.`);
      parts.push('This is advice only: the buyer decides and manual compliance gates still apply.');
      explanation = parts.join(' ');
    }
    return {
      agent: 'Agent 5 · Recommend', evidenceId: evid('A5'), ts: nowIso(), simulated: true, trigger,
      weights: Object.assign({}, w), rows, budgetCheck, recommendedVendorId: best ? best.vendorId : null, recommendedVendorName: best ? best.vendorName : null,
      explanation,
      summary: best ? { clarifications: best.clarifications, negotiation: best.negotiation, loopholes: best.loopholes } : null,
      trace: [`Trigger: ${trigger}`, `${quotes.length} quote(s); ${elig.length} eligible`, 'Normalised to ZAR delivered cost (freight, certificates, FX)', 'Scored with fixed formula; ranking deterministic', best ? `Recommended ${best.vendorName}` : 'No recommendation']
    };
  }

  // ======================================================================
  // Helpers used by the buyer screen: quote parsing + simulated quotes
  // ======================================================================
  function normaliseQuote(raw, req) {
    const shortlist = (req.discovery && req.discovery.shortlist) || [];
    const q = Object.assign({}, raw);
    const num = (x) => (x === '' || x == null ? undefined : Number(String(x).replace(/[^0-9.\-]/g, '')));
    const bool = (x) => (typeof x === 'boolean' ? x : /^(true|yes|y|1)$/i.test(String(x || '').trim()));
    if (!q.vendorId && q.vendorName) { const m = shortlist.find(s => lc(s.name).startsWith(lc(q.vendorName).slice(0, 10))); if (m) q.vendorId = m.vendorId; }
    if (!q.vendorName && q.vendorId) { const m = shortlist.find(s => s.vendorId === q.vendorId) || D.SUPPLIERS.find(s => s.id === q.vendorId); if (m) q.vendorName = m.name; }
    ['unitPrice', 'quantity', 'deliveryCost', 'leadTimeDays', 'paymentTermsDays', 'validityDays', 'warrantyMonths', 'certificateCost'].forEach(k => { if (q[k] !== undefined) q[k] = num(q[k]); });
    if (q.includesCertificates !== undefined) q.includesCertificates = bool(q.includesCertificates);
    if (typeof q.complianceDocs === 'string') q.complianceDocs = q.complianceDocs.split(/[;|]/).map(s => s.trim()).filter(Boolean);
    if (typeof q.conditions === 'string') q.conditions = q.conditions.split(/[;|]/).map(s => s.trim()).filter(Boolean);
    if (!q.specs) { q.specs = {}; Object.keys(q).filter(k => k.startsWith('spec.')).forEach(k => { q.specs[k.slice(5)] = q[k]; delete q[k]; }); }
    const errs = [];
    if (!q.vendorId) errs.push('vendorId (or recognisable vendorName) is required');
    if (!(q.unitPrice > 0)) errs.push('unitPrice must be > 0');
    if (!(q.leadTimeDays > 0)) errs.push('leadTimeDays must be > 0');
    ['paymentTermsDays', 'validityDays', 'warrantyMonths'].forEach(k => { if (q[k] == null || isNaN(q[k])) q[k] = 0; });
    q.currency = q.currency || 'ZAR';
    q.incoterm = q.incoterm || 'Not stated';
    return { quote: q, errors: errs };
  }

  function parseCsv(text) {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    const split = (l) => { const out = []; let cur = ''; let inQ = false; for (const ch of l) { if (ch === '"') inQ = !inQ; else if (ch === ',' && !inQ) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(s => s.trim()); };
    const head = split(lines[0]);
    return lines.slice(1).map(l => { const v = split(l); const o = {}; head.forEach((h, i) => { o[h] = v[i]; }); return o; });
  }

  function simulateQuote(req, vendorId, seqNo) {
    const v = req.discovery.shortlist.find(s => s.vendorId === vendorId);
    const r = rng(vendorId + req.id + seqNo);
    const n = req.validation.normalised; const c = CAT[req.validation.category];
    const med = (req.benchmark && req.benchmark.median) || 1000;
    const specs = Object.assign({}, n.specs);
    if (r() < 0.22) { const f = c.fields[Math.floor(r() * c.fields.length)]; const alt = f.options.filter(o => o !== specs[f.key]); specs[f.key] = alt[Math.floor(r() * alt.length)]; }
    const docs = D.COMPLIANCE_DOCS.common.concat(D.COMPLIANCE_DOCS[c.type]).filter(() => r() > 0.12);
    const inc = ['DDP Site', 'DDP Site', 'DAP Site', 'FCA', 'EXW'][Math.floor(r() * 5)];
    const unit = round(med * (0.86 + r() * 0.36));
    const conds = ['Prices subject to exchange rate fluctuation', 'Subject to prior sale', 'Partial deliveries allowed', 'Price escalation of 1% per month after validity', 'Excludes installation'].filter(() => r() < 0.2);
    return {
      vendorId, vendorName: v ? v.name : vendorId, rfqReference: req.rfq ? req.rfq.rfqNumber : '', currency: 'ZAR',
      unitPrice: unit, quantity: n.quantity, deliveryCost: /^(EXW|FCA)/.test(inc) ? 0 : round(unit * n.quantity * (0.008 + r() * 0.02)),
      incoterm: inc, leadTimeDays: Math.max(7, Math.round((v ? v.avgLeadDays : 30) * (0.7 + r() * 0.7))),
      paymentTermsDays: [30, 45, 60, 60][Math.floor(r() * 4)], validityDays: [14, 30, 60, 90][Math.floor(r() * 4)], warrantyMonths: [6, 12, 18, 24][Math.floor(r() * 4)],
      includesCertificates: r() > 0.25, specs, complianceDocs: docs, conditions: conds, notes: 'Simulated vendor response generated in the demo', source: 'Simulated'
    };
  }

  /** Internet supplier search (SIMULATED results; the query is real and can be opened live). */
  function webSearchVendors(req, existing) {
    const val = req.validation; const cat = val.category; const specs = val.normalised.specs;
    const query = `${CAT[cat].label} ${Object.values(specs).join(' ')} supplier`;
    const have = new Set((existing || []).map(x => x.name));
    const list = (D.WEB_VENDORS[cat] || []).concat(D.WEB_VENDORS._generic).filter(w => !have.has(w.name));
    const results = list.map((w, i) => {
      const hits = Object.values(specs).filter(v => w.matches.includes(v));
      const known = new Set((D.WEB_VENDORS[cat] || []).flatMap(x => x.matches));
      const relevant = Object.values(specs).filter(v => known.has(v));
      const fit = relevant.length && w.matches.length ? hits.length / relevant.length : 0.3;
      const vet = {}; D.VETTING_CHECKS.forEach(c => { vet[c] = { status: 'Review required', detail: 'Not in the ERP vendor master — registration and full qualification review required', ref: 'WEB-UNVERIFIED' }; });
      const retail = /card payment|retail/i.test(w.snippet);
      if (retail) vet.Credit = { status: 'Flag', detail: 'Retail web shop — not a registered industrial supplier', ref: 'WEB-UNVERIFIED' };
      const id = 'WEB-' + String(hashStr(w.name) % 90000 + 10000);
      return { vendorId: id, name: w.name, source: 'Internet search (unverified)', city: w.city, email: 'sales@' + w.url.replace(/^https?:\/\//, '').split('/')[0], url: w.url, snippet: w.snippet,
        rating: null, diversityLevel: '?', avgLeadDays: 21, matchScore: Math.round(Math.min(1, fit) * 60 + 15 + (/vereeniging|germiston|boksburg/i.test(w.city) ? 10 : 0) - (retail ? 10 : 0)),
        capabilityFit: Math.round(Math.min(1, fit) * 100), reasons: hits.length ? hits : ['Generic supplier — capability not confirmed'], gaps: retail ? ['Retail quantities only'] : [], vetting: vet,
        vettingOverall: vettingOverall(vet), include: fit >= 0.5 && !retail, web: true };
    }).sort((a, b) => b.matchScore - a.matchScore);
    return {
      agent: 'Agent 2 · Internet search', evidenceId: evid('A2W'), ts: nowIso(), simulated: true, query,
      liveLinks: [['Bing', 'https://www.bing.com/search?q=' + encodeURIComponent(query)], ['Google', 'https://www.google.com/search?q=' + encodeURIComponent(query)]],
      results,
      trace: [`No/insufficient match in ERP vendor master + B2B directory`, `Web query: “${query}”`, `${results.length} candidate supplier site(s) found (SIMULATED results)`, 'Marked unverified: registration + seven qualification checks required before award']
    };
  }

  /** How well a catalogue item matches the requested spec (0–1). */
  function catalogueMatch(item, specs) {
    const keys = Object.keys(item.specs).filter(k => specs[k]);
    if (!keys.length) return 0;
    return keys.filter(k => item.specs[k] === specs[k]).length / keys.length;
  }

  global.Agents = { webSearchVendors, catalogueMatch, validate, discover, draftRfq, benchmark, evaluate, normaliseQuote, parseCsv, simulateQuote, vettingOverall };
})(window);
