/* ============================================================================
 * store.js — a mock "Dataverse + API" layer.
 * Every call takes the caller's ACCESS TOKEN, validates it (signature, issuer,
 * audience, expiry) and checks the `roles` claim before touching data —
 * the same thing a real API / Dataverse security role would enforce.
 * The UI hiding a button is convenience; THIS is the security boundary.
 * Data is persisted in localStorage so two browser tabs (End User + Buyer)
 * share the same records, and every write is audited.
 * ========================================================================== */
(function (global) {
  'use strict';
  const E = global.MockEntra;
  const R = E.ROLE;
  const KEY = 'supplyflow.data.v1';

  const mem = {};
  function read() {
    let d;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = mem[KEY] || null; }
    return d || { seq: { req: 100, rfq: 40, quote: 0, ev: 0, msg: 0 }, requests: [], audit: [], notifications: [] };
  }
  function write(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { mem[KEY] = d; } }

  class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

  function authz(token, allowed) {
    let c;
    try { c = E.verifyJwt(token, { audience: E.APP_ID_URI }); }
    catch (e) { throw new ApiError(401, '401 Unauthorized — ' + e.message); }
    if (!(c.scp || '').split(' ').includes('Requests.ReadWrite')) throw new ApiError(403, '403 Forbidden — missing scope Requests.ReadWrite');
    const roles = c.roles || [];
    if (allowed && !allowed.some(r => roles.includes(r))) throw new ApiError(403, `403 Forbidden — requires role ${allowed.join(' or ')}; token has [${roles.join(', ') || 'none'}]`);
    return { oid: c.oid, name: c.name, upn: c.upn, roles, isBuyer: roles.includes(R.BUYER), isAdmin: roles.includes(R.ADMIN), isRequester: roles.includes(R.REQUESTER), isReports: roles.includes(R.REPORTS) };
  }

  function audit(d, who, action, entity, details, evidence) {
    d.audit.unshift({ id: 'AUD-' + (d.audit.length + 1).toString().padStart(5, '0'), ts: new Date().toISOString(), actor: who.name, actorOid: who.oid, roles: who.roles, action, entity, details: details || '', evidence: evidence || [] });
    d.audit = d.audit.slice(0, 500);
  }
  function notify(d, to, text, reqId) {
    d.notifications.unshift({ id: 'N-' + Date.now() + Math.random().toString(16).slice(2, 6), to, text, reqId, ts: new Date().toISOString(), read: false });
    d.notifications = d.notifications.slice(0, 300);
  }
  const canSee = (u, r) => u.isAdmin || r.requesterOid === u.oid || (u.isBuyer && r.status !== 'Draft');
  const clone = (x) => JSON.parse(JSON.stringify(x));
  /** Row/column-level security: requesters do not see commercial data (vendors, prices, quotes, scores). */
  function project(u, r) {
    const c = clone(r);
    if (u.isBuyer || u.isAdmin) return c;
    delete c.discovery; delete c.benchmark; delete c.quotes; delete c.evaluations; delete c.weights; delete c.confirmedVendors;
    if (c.rfq) c.rfq = { rfqNumber: c.rfq.rfqNumber, closingDate: c.rfq.closingDate, sent: c.rfq.sent };
    if (c.decision) c.decision = { status: c.decision.status, vendorName: c.decision.vendorName };
    if (c.invoice) c.invoice = { number: c.invoice.number, issued: c.invoice.issued };
    c._redacted = true;
    return c;
  }

  const STATUS = ['Draft', 'Needs info', 'Submitted', 'Sourcing', 'RFQ issued', 'Quotes received', 'Recommended', 'In compliance review', 'Approved (manual)', 'Rejected', 'Cancelled'];

  const Store = {
    STATUS, ApiError,

    whoAmI(token) { return authz(token); },

    listRequests(token) {
      const u = authz(token, [R.REQUESTER, R.BUYER, R.ADMIN]);
      return read().requests.filter(r => !r.simulatedHistory && canSee(u, r)).map(r => project(u, r)).sort((a, b) => b.updated.localeCompare(a.updated));
    },

    getRequest(token, id) {
      const u = authz(token, [R.REQUESTER, R.BUYER, R.ADMIN]);
      const r = read().requests.find(x => x.id === id);
      if (!r) throw new ApiError(404, 'Request not found');
      if (!canSee(u, r)) throw new ApiError(403, '403 Forbidden — you can only read your own requests');
      return project(u, r);
    },

    /** Requester creates or updates a draft (also records Agent 1 output). */
    saveDraft(token, data) {
      const u = authz(token, [R.REQUESTER]);
      const d = read();
      const id = data.id;
      // column-level write protection: requesters may only write these fields
      data = ['title', 'description', 'category', 'quantity', 'site', 'requiredBy', 'specs', 'notes', 'validation', 'firstPassScore'].reduce((o, k) => { if (k in data) o[k] = data[k]; return o; }, {});
      let r = id && d.requests.find(x => x.id === id);
      const t = new Date().toISOString();
      if (r) {
        if (r.requesterOid !== u.oid) throw new ApiError(403, '403 Forbidden — not your request');
        if (r.status === 'Submitted') {
          // Amending after submission is allowed only until the buyer starts sourcing.
          if (!data.validation || data.validation.status !== 'Complete') throw new ApiError(422, 'An amended request must still be marked Complete by Agent 1.');
          Object.assign(r, data, { updated: t, version: r.version + 1, amendments: (r.amendments || 0) + 1 });
          r.timeline.push({ ts: t, status: 'Submitted', by: u.name, note: `Amended by requester (v${r.version})` });
          audit(d, u, 'Request amended after submission', r.id, `v${r.version} · completeness ${r.validation.score}%`, [r.validation.evidenceId]);
          notify(d, R.BUYER, `${r.id} “${r.title}” was amended by ${u.name} (v${r.version})`, r.id);
        } else if (['Draft', 'Needs info'].includes(r.status)) {
          Object.assign(r, data, { updated: t, version: r.version + 1 });
          audit(d, u, 'Request updated', r.id, `v${r.version}`);
        } else throw new ApiError(409, `409 Conflict — ${r.id} is locked for editing: procurement has started sourcing (status “${r.status}”).`);
      } else {
        r = Object.assign({ status: 'Draft', messages: [], timeline: [] }, data, {
          id: 'REQ-' + (++d.seq.req).toString().padStart(6, '0'), requesterOid: u.oid, requesterName: u.name, requesterUpn: u.upn,
          created: t, updated: t, version: 1
        });
        r.timeline.push({ ts: t, status: 'Draft', by: u.name });
        d.requests.push(r);
        audit(d, u, 'Request created', r.id, r.title);
      }
      write(d);
      return project(u, r);
    },

    submitRequest(token, id) {
      const u = authz(token, [R.REQUESTER]);
      const d = read();
      const r = d.requests.find(x => x.id === id);
      if (!r || r.requesterOid !== u.oid) throw new ApiError(403, '403 Forbidden');
      if (!r.validation || r.validation.status !== 'Complete') throw new ApiError(422, 'Agent 1 must mark the request Complete before it can be submitted.');
      const wasInfo = r.status === 'Needs info';
      r.status = 'Submitted'; r.updated = new Date().toISOString(); r.submitted = r.submitted || r.updated;
      r.timeline.push({ ts: r.updated, status: 'Submitted', by: u.name });
      audit(d, u, wasInfo ? 'Request resubmitted' : 'Request submitted', r.id, `Completeness ${r.validation.score}%`, [r.validation.evidenceId]);
      notify(d, R.BUYER, `${wasInfo ? 'Updated' : 'New'} request ${r.id} “${r.title}” from ${u.name}`, r.id);
      write(d);
      return project(u, r);
    },

    /** Buyer-side update. `patch` is merged; `event` adds timeline/audit. */
    buyerUpdate(token, id, patch, event) {
      const u = authz(token, [R.BUYER]);
      const d = read();
      const r = d.requests.find(x => x.id === id);
      if (!r) throw new ApiError(404, 'Not found');
      if (r.status === 'Draft') throw new ApiError(409, 'Draft requests are not visible to procurement');
      Object.assign(r, patch, { updated: new Date().toISOString() });
      if (!r.buyerOid) { r.buyerOid = u.oid; r.buyerName = u.name; }
      if (patch.status) r.timeline.push({ ts: r.updated, status: patch.status, by: u.name });
      if (event) {
        audit(d, u, event.action, r.id, event.details, event.evidence);
        if (event.notifyRequester) notify(d, r.requesterOid, event.notifyRequester, r.id);
      }
      write(d);
      return clone(r);
    },

    addMessage(token, id, text, kind) {
      const u = authz(token, [R.REQUESTER, R.BUYER]);
      const d = read();
      const r = d.requests.find(x => x.id === id);
      if (!r || !(r.requesterOid === u.oid || u.isBuyer)) throw new ApiError(403, '403 Forbidden');
      r.messages.push({ id: 'MSG-' + (++d.seq.msg), ts: new Date().toISOString(), from: u.name, role: u.isBuyer ? 'Buyer' : 'End user', text, kind: kind || 'note' });
      r.updated = new Date().toISOString();
      if (u.isBuyer && kind === 'info-request') { r.status = 'Needs info'; r.timeline.push({ ts: r.updated, status: 'Needs info', by: u.name }); notify(d, r.requesterOid, `Buyer needs more information on ${r.id}: “${text}”`, r.id); }
      else if (u.isBuyer) notify(d, r.requesterOid, `Message from buyer on ${r.id}`, r.id);
      else notify(d, R.BUYER, `Message from ${u.name} on ${r.id}`, r.id);
      audit(d, u, 'Message posted', r.id, text.slice(0, 80));
      write(d);
      return project(u, r);
    },

    nextId(token, kind) {
      authz(token, [R.BUYER, R.REQUESTER]);
      const d = read(); d.seq[kind] = (d.seq[kind] || 0) + 1; const v = d.seq[kind]; write(d); return v;
    },

    notifications(token) {
      const u = authz(token);
      return read().notifications.filter(n => n.to === u.oid || u.roles.includes(n.to));
    },
    markNotificationsRead(token) {
      const u = authz(token);
      const d = read();
      d.notifications.forEach(n => { if (n.to === u.oid || u.roles.includes(n.to)) n.read = true; });
      write(d);
    },

    auditLog(token, reqId) {
      const u = authz(token, [R.BUYER, R.ADMIN, R.REQUESTER]);
      const d = read();
      if (reqId) {
        const r = d.requests.find(x => x.id === reqId);
        if (!r || !canSee(u, r)) throw new ApiError(403, '403 Forbidden');
        return d.audit.filter(a => a.entity === reqId);
      }
      if (!(u.isBuyer || u.isAdmin)) throw new ApiError(403, '403 Forbidden — audit log requires Buyer or Admin');
      return d.audit;
    },

    // ------------------------------------------------------------ budgets
    /** Budget + live usage. Buyers, Admins and Report viewers may READ; only Admins may change it. */
    getBudget(token) {
      authz(token, [R.BUYER, R.ADMIN, R.REPORTS]);
      const d = read();
      const b = clone(d.budget || global.MockData.DEFAULT_BUDGET);
      const usage = {};
      Object.keys(global.MockData.CATEGORIES).forEach(k => { usage[k] = { committed: 0, pending: 0 }; });
      const [fyStart, fyEnd] = b.window || ['2026-07-01', '2027-07-01'];
      d.requests.forEach(r => {
        if (!r.decision || !usage[r.category]) return;
        if (r.decision.ts && (r.decision.ts < fyStart || r.decision.ts >= fyEnd)) return; // outside the financial year
        if (r.status === 'Approved (manual)') usage[r.category].committed += r.decision.delivered || 0;
        else if (r.status === 'In compliance review') usage[r.category].pending += r.decision.delivered || 0;
      });
      Object.entries(usage).forEach(([k, x]) => { const alloc = b.lines[k] || 0; x.allocated = alloc; x.available = alloc - x.committed - x.pending; x.usedPct = alloc ? Math.round(((x.committed + x.pending) / alloc) * 1000) / 10 : 0; });
      const tot = Object.values(usage).reduce((a, x) => ({ committed: a.committed + x.committed, pending: a.pending + x.pending }), { committed: 0, pending: 0 });
      b.usage = usage;
      b.totals = Object.assign(tot, { allocatedLines: Object.values(b.lines).reduce((a, x) => a + x, 0), available: b.total - tot.committed - tot.pending });
      b.history = (d.budgetHistory || []).slice(0, 50);
      return b;
    },
    setBudget(token, patch, reason) {
      const u = authz(token, [R.ADMIN]);
      if (!reason || reason.trim().length < 5) throw new ApiError(422, 'A reason is required for every budget change (audit).');
      const d = read();
      const old = clone(d.budget || global.MockData.DEFAULT_BUDGET);
      const nb = clone(old);
      if (patch.total != null) nb.total = Math.max(0, Number(patch.total));
      if (patch.threshold != null) nb.threshold = Math.min(100, Math.max(1, Number(patch.threshold)));
      if (patch.fy) nb.fy = patch.fy; if (patch.period) nb.period = patch.period;
      Object.entries(patch.lines || {}).forEach(([k, v]) => { nb.lines[k] = Math.max(0, Number(v) || 0); });
      const changes = [];
      if (old.total !== nb.total) changes.push(`Total ${old.total} → ${nb.total}`);
      if (old.threshold !== nb.threshold) changes.push(`Alert threshold ${old.threshold}% → ${nb.threshold}%`);
      Object.keys(nb.lines).forEach(k => { if (old.lines[k] !== nb.lines[k]) changes.push(`${k} ${old.lines[k] || 0} → ${nb.lines[k]}`); });
      if (!changes.length) throw new ApiError(422, 'No changes to save.');
      d.budget = nb;
      d.budgetHistory = [{ ts: new Date().toISOString(), by: u.name, changes, reason }].concat(d.budgetHistory || []);
      audit(d, u, 'Budget updated', 'budget', `${changes.join('; ')} — ${reason}`);
      notify(d, R.BUYER, `Procurement budget ${nb.fy} updated by ${u.name}: ${changes.join('; ')}`, null);
      write(d);
      return Store.getBudget(token);
    },

    // ------------------------------------------------------------ reports
    /** Analytics feed (Admin + Report viewer). Includes simulated history when loaded. */
    reportData(token) {
      authz(token, [R.ADMIN, R.REPORTS]);
      const d = read();
      return { requests: clone(d.requests.filter(r => r.status !== 'Draft')), hasHistory: d.requests.some(r => r.simulatedHistory) };
    },
    loadHistory(token, records) {
      const u = authz(token, [R.ADMIN]);
      const d = read();
      d.requests = d.requests.filter(r => !r.simulatedHistory).concat(records);
      audit(d, u, 'Simulated history loaded', 'reports', `${records.length} historical requests`);
      write(d);
    },
    clearHistory(token) {
      const u = authz(token, [R.ADMIN]);
      const d = read();
      d.requests = d.requests.filter(r => !r.simulatedHistory);
      audit(d, u, 'Simulated history removed', 'reports', '');
      write(d);
    },
    logShare(token, how, detail) {
      const u = authz(token, [R.ADMIN, R.REPORTS]);
      const d = read(); audit(d, u, 'Report shared', 'reports', `${how}${detail ? ': ' + detail : ''}`); write(d);
    },

    resetData(token) {
      const u = authz(token, [R.ADMIN]);
      try { localStorage.removeItem(KEY); } catch (e) { delete mem[KEY]; }
      const d = read(); audit(d, u, 'Demo data reset', 'system', ''); write(d);
    },

    /** Raw change listener: fires when another tab writes. */
    onChange(fn) { global.addEventListener('storage', (e) => { if (e.key === KEY || e.key === 'mockEntra.v1') fn(e.key); }); }
  };

  global.Store = Store;
})(window);
