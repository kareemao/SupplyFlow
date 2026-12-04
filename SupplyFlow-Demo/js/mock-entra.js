/* ============================================================================
 * mock-entra.js — a browser-side STAND-IN for Microsoft Entra ID.
 *
 * Behaves like Entra ID for this demo:
 *   • A tenant with users, security groups and an app registration
 *     ("SupplyFlow") that defines four App Roles.
 *   • App-role assignments to GROUPS (and optionally directly to users),
 *     "Assignment required" switch, Conditional Access (MFA) policy.
 *   • OAuth 2.0 Authorization Code flow + PKCE (S256), state & nonce.
 *   • /authorize  → authorize.html (sign-in page, account picker, MFA)
 *     /token      → MockEntra.token()   (code / refresh_token grants)
 *     /logout     → MockEntra.logout()
 *   • Signed JWTs (id_token + access_token) with Entra-style claims:
 *     iss, aud, tid, oid, sub, preferred_username, name, roles, groups,
 *     scp, amr, nonce, iat, nbf, exp, ver.
 *   • A tiny "Graph" admin API (requires the Procurement.Admin role)
 *     for managing group membership / role assignment / policies.
 *   • Sign-in logs with AADSTS-style error codes.
 *
 * DIFFERENCES FROM REAL ENTRA (by design, demo only):
 *   • Runs in the browser and stores state in localStorage.
 *   • Tokens are signed with HS256 (shared secret) instead of RS256 with
 *     a published JWKS. Real apps validate against Entra's public keys.
 *   • Passwords are demo passwords, hashed with SHA-256 + salt.
 * ========================================================================== */
(function (global) {
  'use strict';
  const C = global.DemoCrypto;
  const STORE_KEY = 'mockEntra.v1';

  // ---- safe storage (localStorage may throw in some contexts) -------------
  const mem = {};
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] ?? null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } }
  };

  // ---- Fixed identifiers (look like real Entra GUIDs) ----------------------
  const TENANT_ID = '6f1c2a54-9b1e-4c7a-8d2f-1a5e0c3b7d91';
  const TENANT_DOMAIN = 'supplyflow-demo.test';
  const CLIENT_ID = 'c3d5e7f9-2a4b-4c6d-8e0f-1a2b3c4d5e6f';
  const APP_ID_URI = 'api://supply-chain-dss';
  const ISSUER = `https://login.mock-entra.test/${TENANT_ID}/v2.0`;
  const ROLE = {
    REQUESTER: 'Procurement.Requester',
    BUYER: 'Procurement.Buyer',
    ADMIN: 'Procurement.Admin',
    REPORTS: 'Procurement.ReportViewer'
  };
  const DEMO_PASSWORD = 'Demo@2026';

  function hashPw(pw, salt) { return C.sha256Hex(salt + ':' + pw); }

  function seedDirectory() {
    const mkUser = (oid, upn, displayName, jobTitle, department, extra = {}) => {
      const salt = C.randomString(12);
      return Object.assign({ oid, upn, displayName, jobTitle, department, salt, pwHash: hashPw(DEMO_PASSWORD, salt), accountEnabled: true, mfaRegistered: true, userType: 'Member' }, extra);
    };
    const users = [
      mkUser('a1f0c6d2-1111-4a1b-9c01-000000000001', 'thandi.mokoena@supplyflow-demo.test', 'Thandi Mokoena', 'Operations Engineer', 'Operations'),
      mkUser('a1f0c6d2-1111-4a1b-9c01-000000000002', 'pieter.vanwyk@supplyflow-demo.test', 'Pieter van Wyk', 'Maintenance Planner', 'Facilities'),
      mkUser('b2e1d7e3-2222-4b2c-8d02-000000000003', 'ayanda.dlamini@supplyflow-demo.test', 'Ayanda Dlamini', 'Senior Buyer', 'Procurement'),
      mkUser('b2e1d7e3-2222-4b2c-8d02-000000000004', 'rajesh.naidoo@supplyflow-demo.test', 'Rajesh Naidoo', 'Buyer', 'Procurement'),
      mkUser('c3f2e8f4-3333-4c3d-9e03-000000000005', 'lindiwe.khumalo@supplyflow-demo.test', 'Lindiwe Khumalo', 'Application Administrator', 'IT'),
      mkUser('d4a3f9a5-4444-4d4e-af04-000000000006', 'sam.contractor_ext@supplyflow-demo.test', 'Sam Contractor (Guest)', 'External Contractor', 'Guest', { userType: 'Guest' }),
      mkUser('e5b4a0b6-5555-4e5f-b005-000000000007', 'johan.pretorius@supplyflow-demo.test', 'Johan Pretorius', 'Procurement Manager', 'Supply Chain')
    ];
    const groups = [
      { id: 'g-7a10-0001', displayName: 'SG-Procurement-Requesters', description: 'Employees who raise procurement requests', members: [users[0].oid, users[1].oid] },
      { id: 'g-7a10-0002', displayName: 'SG-Procurement-Buyers', description: 'Procurement buyers', members: [users[2].oid, users[3].oid] },
      { id: 'g-7a10-0003', displayName: 'SG-SupplyFlow-Admins', description: 'SupplyFlow application administrators', members: [users[4].oid] },
      { id: 'g-7a10-0004', displayName: 'SG-Procurement-Managers', description: 'Managers who receive shared procurement analytics', members: [users[6].oid] }
    ];
    const appRoles = [
      { id: 'r-0001', value: ROLE.REQUESTER, displayName: 'End User (Requester)', description: 'Create and track procurement requests' },
      { id: 'r-0002', value: ROLE.BUYER, displayName: 'Buyer', description: 'Source, issue RFQs, compare quotes, recommend' },
      { id: 'r-0003', value: ROLE.ADMIN, displayName: 'Administrator', description: 'Manage role assignments, policies, budgets, reports and demo data' },
      { id: 'r-0004', value: ROLE.REPORTS, displayName: 'Report viewer', description: 'Read-only access to shared reports & analytics' }
    ];
    const roleAssignments = [
      { id: 'ra-1', principalType: 'Group', principalId: 'g-7a10-0001', appRoleId: 'r-0001' },
      { id: 'ra-2', principalType: 'Group', principalId: 'g-7a10-0002', appRoleId: 'r-0002' },
      { id: 'ra-3', principalType: 'Group', principalId: 'g-7a10-0003', appRoleId: 'r-0003' },
      { id: 'ra-4', principalType: 'Group', principalId: 'g-7a10-0004', appRoleId: 'r-0004' }
    ];
    return {
      version: 3,
      tenant: { id: TENANT_ID, displayName: 'SupplyFlow Demo Tenant (simulated)', domain: TENANT_DOMAIN },
      signingKey: { kid: 'mock-hs256-1', secret: C.randomString(48) },
      app: {
        clientId: CLIENT_ID,
        displayName: 'SupplyFlow',
        appIdUri: APP_ID_URI,
        redirectPath: 'app.html',
        scopes: ['Requests.ReadWrite'],
        appRoles,
        assignmentRequired: true
      },
      users, groups, roleAssignments,
      policies: {
        conditionalAccess: [
          { id: 'ca-1', name: 'Require MFA for Buyers and Admins', enabled: true, roles: [ROLE.BUYER, ROLE.ADMIN] }
        ],
        accessTokenLifetimeMin: 60
      },
      sso: null,             // the IdP's own session ("cookie")
      codes: {},             // authorization codes (single use, 5 min)
      refreshTokens: {},     // refresh token store
      signInLogs: []
    };
  }

  function load() {
    let d = null;
    try { d = JSON.parse(ls.get(STORE_KEY) || 'null'); } catch (e) { d = null; }
    if (!d || d.version !== 3) { d = seedDirectory(); save(d); }
    return d;
  }
  function save(d) { ls.set(STORE_KEY, JSON.stringify(d)); }
  function now() { return Math.floor(Date.now() / 1000); }

  // ---- JWT -----------------------------------------------------------------
  function signJwt(payload, d) {
    const header = { alg: 'HS256', typ: 'JWT', kid: d.signingKey.kid };
    const h = C.b64urlEncode(JSON.stringify(header));
    const p = C.b64urlEncode(JSON.stringify(payload));
    const sig = C.b64urlFromBytes(C.hmac(d.signingKey.secret, h + '.' + p));
    return `${h}.${p}.${sig}`;
  }
  function decodeJwt(token) {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) throw new Error('Malformed token');
    return { header: JSON.parse(C.b64urlDecode(parts[0])), payload: JSON.parse(C.b64urlDecode(parts[1])), signature: parts[2] };
  }
  /** Validate a token the way a resource server / MSAL would. */
  function verifyJwt(token, { audience } = {}) {
    const d = load();
    const parts = String(token || '').split('.');
    if (parts.length !== 3) throw new Error('IDX10708: token is not a well-formed JWT');
    const expected = C.b64urlFromBytes(C.hmac(d.signingKey.secret, parts[0] + '.' + parts[1]));
    if (expected !== parts[2]) throw new Error('IDX10503: signature validation failed');
    const { payload } = decodeJwt(token);
    const t = now();
    if (payload.iss !== ISSUER) throw new Error('IDX10205: issuer validation failed');
    if (audience && payload.aud !== audience) throw new Error('IDX10214: audience validation failed');
    if (payload.nbf && t + 30 < payload.nbf) throw new Error('IDX10222: token not yet valid');
    if (payload.exp && t - 30 > payload.exp) { const e = new Error('IDX10223: lifetime validation failed — token expired'); e.code = 'token_expired'; throw e; }
    return payload;
  }

  // ---- Directory helpers ---------------------------------------------------
  function findUser(d, upnOrOid) {
    const k = String(upnOrOid || '').trim().toLowerCase();
    return d.users.find(u => u.upn.toLowerCase() === k || u.oid === k);
  }
  function groupsOf(d, oid) { return d.groups.filter(g => g.members.includes(oid)); }
  /** Effective app roles = direct user assignments + assignments to any group the user is in. */
  function effectiveRoles(d, oid) {
    const gids = groupsOf(d, oid).map(g => g.id);
    const roleIds = new Set();
    d.roleAssignments.forEach(a => {
      if ((a.principalType === 'User' && a.principalId === oid) || (a.principalType === 'Group' && gids.includes(a.principalId))) roleIds.add(a.appRoleId);
    });
    return d.app.appRoles.filter(r => roleIds.has(r.id)).map(r => r.value);
  }
  function mfaRequired(d, roles) {
    return d.policies.conditionalAccess.some(p => p.enabled && p.roles.some(r => roles.includes(r)));
  }
  function log(d, entry) {
    d.signInLogs.unshift(Object.assign({ id: C.uuid(), time: new Date().toISOString(), app: d.app.displayName }, entry));
    d.signInLogs = d.signInLogs.slice(0, 200);
  }
  function err(code, description) { return { error: code, error_description: description }; }

  function resolveRedirect(uri) {
    try { return new URL(uri, global.location.href); } catch (e) { return null; }
  }

  // ---- Issuing tokens ------------------------------------------------------
  function buildTokens(d, user, { nonce, amr, scope }) {
    const t = now();
    const roles = effectiveRoles(d, user.oid);
    const groups = groupsOf(d, user.oid).map(g => g.id);
    const life = Math.max(1, Number(d.policies.accessTokenLifetimeMin) || 60) * 60;
    const common = { iss: ISSUER, tid: d.tenant.id, oid: user.oid, iat: t, nbf: t, exp: t + life, ver: '2.0' };
    const idToken = signJwt(Object.assign({}, common, {
      aud: d.app.clientId,
      sub: C.sha256Hex(user.oid + d.app.clientId).slice(0, 43),
      name: user.displayName,
      preferred_username: user.upn,
      nonce, roles, amr
    }), d);
    const accessToken = signJwt(Object.assign({}, common, {
      aud: d.app.appIdUri,
      azp: d.app.clientId,
      sub: C.sha256Hex(user.oid + d.app.appIdUri).slice(0, 43),
      name: user.displayName,
      upn: user.upn,
      scp: d.app.scopes.join(' '),
      roles, groups, amr,
      jobTitle: user.jobTitle,
      department: user.department
    }), d);
    const rt = 'rt.' + C.randomString(40);
    d.refreshTokens[rt] = { oid: user.oid, amr, scope, issued: t, expires: t + 24 * 3600 };
    return { token_type: 'Bearer', scope, expires_in: life, id_token: idToken, access_token: accessToken, refresh_token: rt };
  }

  // =========================================================================
  //  Public "endpoints"
  // =========================================================================
  const MockEntra = {
    TENANT_ID, TENANT_DOMAIN, CLIENT_ID, APP_ID_URI, ISSUER, ROLE, DEMO_PASSWORD,
    decodeJwt, verifyJwt,

    /** The /authorize endpoint parameter validation. */
    validateAuthorizeRequest(params) {
      const d = load();
      if (params.client_id !== d.app.clientId) return err('unauthorized_client', `AADSTS700016: Application with identifier '${params.client_id}' was not found in the directory '${d.tenant.displayName}'.`);
      if (params.response_type !== 'code') return err('unsupported_response_type', 'AADSTS70005: response_type must be "code".');
      const r = resolveRedirect(params.redirect_uri);
      if (!r || !r.pathname.endsWith('/' + d.app.redirectPath)) return err('invalid_request', `AADSTS50011: The redirect URI '${params.redirect_uri}' does not match the redirect URIs configured for the application.`);
      if (!params.code_challenge || params.code_challenge_method !== 'S256') return err('invalid_request', 'AADSTS9002325: Proof Key for Code Exchange is required for this client.');
      if (!params.state || !params.nonce) return err('invalid_request', 'state and nonce are required.');
      return { ok: true, app: { displayName: d.app.displayName, tenant: d.tenant.displayName } };
    },

    /** Accounts with an active IdP session (the account picker). */
    ssoAccount() {
      const d = load();
      if (!d.sso || d.sso.expires < now()) return null;
      const u = findUser(d, d.sso.oid);
      return u ? { oid: u.oid, upn: u.upn, displayName: u.displayName, amr: d.sso.amr } : null;
    },

    /** Directory listing used only for the demo's "quick pick" panel on the sign-in page. */
    demoAccounts() {
      const d = load();
      return d.users.map(u => ({ upn: u.upn, displayName: u.displayName, jobTitle: u.jobTitle, roles: effectiveRoles(d, u.oid), groups: groupsOf(d, u.oid).map(g => g.displayName) }));
    },

    /** Step 1 — primary authentication (username + password). */
    authenticate(upn, password) {
      const d = load();
      const u = findUser(d, upn);
      if (!u) { log(d, { user: upn, status: 'Failure', code: 'AADSTS50034', reason: 'User account does not exist in tenant' }); save(d); return err('invalid_grant', "AADSTS50034: We couldn't find an account with that username."); }
      if (!u.accountEnabled) { log(d, { user: u.upn, status: 'Failure', code: 'AADSTS50057', reason: 'User account is disabled' }); save(d); return err('invalid_grant', 'AADSTS50057: The user account is disabled.'); }
      if (hashPw(password, u.salt) !== u.pwHash) { log(d, { user: u.upn, status: 'Failure', code: 'AADSTS50126', reason: 'Invalid username or password' }); save(d); return err('invalid_grant', 'AADSTS50126: Error validating credentials due to invalid username or password.'); }
      return { ok: true, oid: u.oid };
    },

    /** Step 2 — evaluate assignment + Conditional Access for this app. */
    evaluateAccess(oid) {
      const d = load();
      const u = findUser(d, oid);
      const roles = effectiveRoles(d, oid);
      if (d.app.assignmentRequired && roles.length === 0) {
        log(d, { user: u.upn, status: 'Failure', code: 'AADSTS50105', reason: 'User is not assigned to a role for the application' }); save(d);
        return err('access_denied', `AADSTS50105: Your administrator has configured the application '${d.app.displayName}' to block users unless they are specifically granted ('assigned') access to the application. The signed in user '${u.upn}' is blocked because they are not a direct member of a group with access, nor had access directly assigned by an administrator.`);
      }
      return { ok: true, roles, mfaRequired: mfaRequired(d, roles), mfaRegistered: u.mfaRegistered };
    },

    /** Generates an Authenticator-style number-match challenge. */
    startMfa() {
      const n = 10 + Math.floor(Math.random() * 89);
      const choices = [n, 10 + Math.floor(Math.random() * 89), 10 + Math.floor(Math.random() * 89)].sort(() => Math.random() - 0.5);
      return { number: n, choices };
    },

    /** Step 3 — issue an authorization code and establish the IdP session. */
    issueCode(oid, params, amr) {
      const d = load();
      const u = findUser(d, oid);
      const code = 'code.' + C.randomString(48);
      d.codes[code] = {
        oid, client_id: params.client_id, redirect_uri: params.redirect_uri, nonce: params.nonce,
        code_challenge: params.code_challenge, scope: params.scope || 'openid profile offline_access',
        amr, expires: now() + 300
      };
      d.sso = { oid, amr, expires: now() + 8 * 3600 };
      log(d, { user: u.upn, status: 'Success', code: '0', reason: `Interactive sign-in (${amr.join('+')})`, roles: effectiveRoles(d, oid) });
      save(d);
      return code;
    },

    /** The /token endpoint. Supports authorization_code (with PKCE) and refresh_token grants. */
    token(req) {
      const d = load();
      if (req.client_id !== d.app.clientId) return err('invalid_client', 'AADSTS700016: Unknown client.');
      if (req.grant_type === 'authorization_code') {
        const c = d.codes[req.code];
        if (!c) return err('invalid_grant', 'AADSTS70000: The provided authorization code is invalid or has already been redeemed.');
        delete d.codes[req.code]; // single use
        if (c.expires < now()) { save(d); return err('invalid_grant', 'AADSTS70008: The provided authorization code has expired.'); }
        if (c.redirect_uri !== req.redirect_uri) { save(d); return err('invalid_grant', 'AADSTS50011: redirect_uri mismatch.'); }
        const challenge = C.b64urlFromBytes(C.sha256(req.code_verifier || ''));
        if (challenge !== c.code_challenge) { save(d); return err('invalid_grant', 'AADSTS501481: The Code_Verifier does not match the code_challenge supplied in the authorization request.'); }
        const u = findUser(d, c.oid);
        const out = buildTokens(d, u, { nonce: c.nonce, amr: c.amr, scope: c.scope });
        save(d);
        return out;
      }
      if (req.grant_type === 'refresh_token') {
        const r = d.refreshTokens[req.refresh_token];
        if (!r || r.expires < now()) return err('invalid_grant', 'AADSTS700082: The refresh token has expired or is invalid. interaction_required');
        const u = findUser(d, r.oid);
        if (!u || !u.accountEnabled) return err('invalid_grant', 'AADSTS50057: account disabled. interaction_required');
        const roles = effectiveRoles(d, u.oid);
        if (d.app.assignmentRequired && roles.length === 0) return err('invalid_grant', 'AADSTS50105: user no longer assigned. interaction_required');
        if (mfaRequired(d, roles) && !r.amr.includes('mfa')) return err('interaction_required', 'AADSTS50076: Due to a configuration change made by your administrator, you must use multi-factor authentication.');
        delete d.refreshTokens[req.refresh_token]; // rotate
        const out = buildTokens(d, u, { nonce: undefined, amr: r.amr, scope: r.scope });
        log(d, { user: u.upn, status: 'Success', code: '0', reason: 'Non-interactive (refresh token)', roles });
        save(d);
        return out;
      }
      return err('unsupported_grant_type', 'AADSTS70003: unsupported grant_type');
    },

    /** The /logout endpoint — ends the IdP session. */
    logout() { const d = load(); d.sso = null; save(d); },

    /** Minimal Graph-style admin API. Every call requires a valid access token carrying Procurement.Admin. */
    graph(accessToken) {
      let claims;
      try { claims = verifyJwt(accessToken, { audience: APP_ID_URI }); } catch (e) { e.status = 401; throw e; }
      if (!(claims.roles || []).includes(ROLE.ADMIN)) { const e = new Error('Authorization_RequestDenied: Insufficient privileges to complete the operation.'); e.status = 403; throw e; }
      const mutate = (fn) => { const d = load(); const r = fn(d); save(d); return r; };
      return {
        snapshot() {
          const d = load();
          return {
            tenant: d.tenant, app: { ...d.app }, policies: d.policies,
            users: d.users.map(u => ({ oid: u.oid, upn: u.upn, displayName: u.displayName, jobTitle: u.jobTitle, userType: u.userType, accountEnabled: u.accountEnabled, groups: groupsOf(d, u.oid).map(g => g.displayName), roles: effectiveRoles(d, u.oid) })),
            groups: d.groups, roleAssignments: d.roleAssignments, signInLogs: d.signInLogs.slice(0, 60)
          };
        },
        setGroupMember(groupId, oid, isMember) {
          return mutate(d => {
            const g = d.groups.find(x => x.id === groupId); if (!g) throw new Error('Group not found');
            g.members = g.members.filter(m => m !== oid); if (isMember) g.members.push(oid);
          });
        },
        setAccountEnabled(oid, enabled) { return mutate(d => { const u = findUser(d, oid); u.accountEnabled = !!enabled; }); },
        setAssignmentRequired(v) { return mutate(d => { d.app.assignmentRequired = !!v; }); },
        setConditionalAccess(id, enabled) { return mutate(d => { const p = d.policies.conditionalAccess.find(x => x.id === id); p.enabled = !!enabled; }); },
        setTokenLifetime(min) { return mutate(d => { d.policies.accessTokenLifetimeMin = Math.max(1, Math.min(120, Number(min) || 60)); }); },
        revokeSessions(oid) { return mutate(d => { Object.keys(d.refreshTokens).forEach(k => { if (d.refreshTokens[k].oid === oid) delete d.refreshTokens[k]; }); if (d.sso && d.sso.oid === oid) d.sso = null; }); }
      };
    },

    /** Demo-only: wipe the mock tenant back to its seeded state. */
    resetTenant() { ls.del(STORE_KEY); load(); }
  };

  global.MockEntra = MockEntra;
})(window);
