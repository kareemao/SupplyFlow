/* ============================================================================
 * auth.js — "MSAL-lite": the client-side library the web app uses to sign in.
 * Mirrors the shape of @azure/msal-browser so it can be swapped for the real
 * library later with minimal change:
 *     loginRedirect()  handleRedirectPromise()  getActiveAccount()
 *     acquireTokenSilent()  logoutRedirect()
 * Tokens are kept in sessionStorage (per browser tab), like MSAL's default
 * cache — so you can sign in as an End User in one tab and a Buyer in another.
 * ========================================================================== */
(function (global) {
  'use strict';
  const C = global.DemoCrypto;
  const E = global.MockEntra;

  const ss = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  const REQ_KEY = 'msal.request';
  const CACHE_KEY = 'msal.cache';

  const config = {
    clientId: E.CLIENT_ID,
    authority: 'authorize.html',                    // ≈ https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize
    redirectUri: new URL('app.html', global.location.href).href.split('?')[0].split('#')[0],
    scopes: ['openid', 'profile', 'offline_access', E.APP_ID_URI + '/Requests.ReadWrite']
  };

  function storeTokens(t) {
    ss.set(CACHE_KEY, { idToken: t.id_token, accessToken: t.access_token, refreshToken: t.refresh_token, expiresOn: Date.now() + t.expires_in * 1000 });
  }

  const Auth = {
    config,

    loginRedirect({ prompt } = {}) {
      const verifier = C.randomString(64);
      const req = { state: C.randomString(24), nonce: C.randomString(24), verifier, ts: Date.now() };
      ss.set(REQ_KEY, req);
      const q = new URLSearchParams({
        client_id: config.clientId,
        response_type: 'code',
        redirect_uri: config.redirectUri,
        response_mode: 'query',
        scope: config.scopes.join(' '),
        state: req.state,
        nonce: req.nonce,
        code_challenge: C.b64urlFromBytes(C.sha256(verifier)),
        code_challenge_method: 'S256'
      });
      if (prompt) q.set('prompt', prompt);
      global.location.href = config.authority + '?' + q.toString();
    },

    /** Call on page load. Completes the code → token exchange if we just came back from /authorize. */
    handleRedirectPromise() {
      const url = new URL(global.location.href);
      const code = url.searchParams.get('code');
      const error = url.searchParams.get('error');
      if (!code && !error) return { account: Auth.getActiveAccount() };
      const pending = ss.get(REQ_KEY);
      ss.del(REQ_KEY);
      global.history.replaceState({}, '', url.pathname);
      if (error) return { error, error_description: url.searchParams.get('error_description') };
      if (!pending || pending.state !== url.searchParams.get('state')) return { error: 'state_mismatch', error_description: 'The state returned does not match the request (possible CSRF). Please sign in again.' };
      const res = E.token({ grant_type: 'authorization_code', client_id: config.clientId, code, code_verifier: pending.verifier, redirect_uri: config.redirectUri });
      if (res.error) return res;
      try {
        const idc = E.verifyJwt(res.id_token, { audience: config.clientId });
        if (idc.nonce !== pending.nonce) return { error: 'nonce_mismatch', error_description: 'id_token nonce does not match (possible replay).' };
        E.verifyJwt(res.access_token, { audience: E.APP_ID_URI });
      } catch (e) { return { error: 'invalid_token', error_description: e.message }; }
      storeTokens(res);
      return { account: Auth.getActiveAccount(), fresh: true };
    },

    getActiveAccount() {
      const c = ss.get(CACHE_KEY);
      if (!c) return null;
      try {
        const p = E.decodeJwt(c.idToken).payload;
        return { homeAccountId: p.oid + '.' + p.tid, localAccountId: p.oid, username: p.preferred_username, name: p.name, tenantId: p.tid, idTokenClaims: p };
      } catch (e) { return null; }
    },

    /** Returns a valid access token, refreshing silently when close to expiry (like MSAL). */
    acquireTokenSilent({ forceRefresh } = {}) {
      const c = ss.get(CACHE_KEY);
      if (!c) { const e = new Error('no_account'); e.interactionRequired = true; throw e; }
      if (!forceRefresh && c.expiresOn - Date.now() > 60 * 1000) {
        try { E.verifyJwt(c.accessToken, { audience: E.APP_ID_URI }); return { accessToken: c.accessToken, fromCache: true }; } catch (e) { /* fall through to refresh */ }
      }
      const res = E.token({ grant_type: 'refresh_token', client_id: config.clientId, refresh_token: c.refreshToken });
      if (res.error) { const e = new Error(res.error_description); e.interactionRequired = true; e.code = res.error; throw e; }
      storeTokens(res);
      return { accessToken: res.access_token, fromCache: false };
    },

    getTokens() { return ss.get(CACHE_KEY); },

    /** Clears the local token cache and ends the IdP session. */
    logoutRedirect() {
      ss.del(CACHE_KEY);
      E.logout();
      global.location.href = 'authorize.html?signed_out=1';
    },

    /** Clears only this tab's cache (used to "switch account" while keeping IdP session). */
    clearCache() { ss.del(CACHE_KEY); }
  };

  global.Auth = Auth;
})(window);
