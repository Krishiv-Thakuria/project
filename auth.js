// Signing in with GitHub, so what people ask and what their agents contribute
// carries their name. Wonder asks GitHub only who the person is (public
// profile: login, name, picture). It requests no access to their repositories
// and keeps no GitHub token: the token is used once to read the profile and
// then dropped.
//
// Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET (a GitHub OAuth app whose
// callback is <site>/auth/github/callback). Without them the site runs
// without accounts; on a local address there is a stand-in sign-in for testing.

const crypto = require('crypto');

const CLIENT_ID = process.env.GITHUB_CLIENT_ID || '';
const CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || '';
const enabled = Boolean(CLIENT_ID && CLIENT_SECRET);
// GitHub's own addresses. Overridden only by tests, which point them at a stand-in.
const GH = (process.env.GITHUB_URL || 'https://github.com').replace(/\/$/, '');
const GH_API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');
const SESSION_DAYS = 60;

let store = null; // { load, save }
const init = (s) => { store = s; };
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const isLocal = (base) => /\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(base);
// What the site offers: real sign-in, the local stand-in, or none.
const mode = (base) => (enabled ? 'github' : isLocal(base) ? 'dev' : 'none');

function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setCookie(res, base, name, value, maxAge) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (base.startsWith('https://')) parts.push('Secure');
  const prev = res.getHeader('Set-Cookie') || [];
  res.setHeader('Set-Cookie', [...(Array.isArray(prev) ? prev : [prev]), parts.join('; ')]);
}

function userOf(req) {
  const sid = cookies(req).wsid;
  if (!sid) return null;
  const d = store.load();
  const s = d.sessions[hash(sid)];
  if (!s) return null;
  if (Date.now() - Date.parse(s.at) > SESSION_DAYS * 864e5) { delete d.sessions[hash(sid)]; store.save(); return null; }
  return d.users[s.user] || null;
}

const publicUser = (u) => (u ? { login: u.login, name: u.name || u.login, avatar: u.avatar || '', url: u.dev ? '' : `https://github.com/${u.login}` } : null);

function startSession(res, base, user) {
  const d = store.load();
  const key = user.login.toLowerCase();
  d.users[key] = { ...(d.users[key] || { createdAt: new Date().toISOString() }), ...user };
  const sid = crypto.randomBytes(24).toString('base64url');
  d.sessions[hash(sid)] = { user: key, at: new Date().toISOString() };
  store.save();
  setCookie(res, base, 'wsid', sid, SESSION_DAYS * 86400);
}

const safeNext = (n) => (typeof n === 'string' && /^\/(?!\/)[\w\-./?=&%]*$/.test(n) ? n : '/');
const redirect = (res, to) => { res.writeHead(302, { Location: to, 'Cache-Control': 'no-store' }); res.end(); return true; };
const fail = (res, text) => { res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(text + '\n'); return true; };

async function handle(req, res, p, url, base) {
  if (p === '/auth/github' && req.method === 'GET') {
    if (!enabled) return fail(res, 'Sign-in with GitHub is not set up on this site.');
    const state = crypto.randomBytes(16).toString('hex');
    setCookie(res, base, 'wstate', state, 600);
    setCookie(res, base, 'wnext', safeNext(url.searchParams.get('next')), 600);
    // No scope: GitHub then shares the public profile only.
    return redirect(res, GH + '/login/oauth/authorize?' + new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: base + '/auth/github/callback', state, allow_signup: 'true' }));
  }
  if (p === '/auth/github/callback' && req.method === 'GET') {
    if (!enabled) return fail(res, 'Sign-in with GitHub is not set up on this site.');
    const c = cookies(req);
    const code = url.searchParams.get('code');
    if (!code || !c.wstate || c.wstate !== url.searchParams.get('state')) return fail(res, 'That sign-in link has expired. Go back and try again.');
    try {
      const tr = await fetch(GH + '/login/oauth/access_token', {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, code, redirect_uri: base + '/auth/github/callback' }),
      });
      const tok = (await tr.json()).access_token;
      if (!tok) return fail(res, 'GitHub did not complete the sign-in. Try again.');
      const ur = await fetch(GH_API + '/user', { headers: { Authorization: `Bearer ${tok}`, Accept: 'application/vnd.github+json', 'User-Agent': 'wonder' } });
      const u = await ur.json();
      if (!ur.ok || !u.login) return fail(res, 'GitHub did not return a profile. Try again.');
      startSession(res, base, { login: u.login, name: u.name || u.login, avatar: u.avatar_url || '', id: u.id });
      setCookie(res, base, 'wstate', '', 0);
      return redirect(res, safeNext(c.wnext));
    } catch (err) {
      console.error('sign-in failed:', err.message);
      return fail(res, 'Could not reach GitHub. Try again in a moment.');
    }
  }
  // A stand-in for testing on this computer. Never offered on a public address.
  if (p === '/auth/dev' && req.method === 'GET') {
    if (mode(base) !== 'dev') return fail(res, 'Not available here.');
    const login = String(url.searchParams.get('login') || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 39);
    if (!login) return fail(res, 'Give a name: /auth/dev?login=yourname');
    startSession(res, base, { login, name: login, avatar: '', dev: true });
    return redirect(res, safeNext(url.searchParams.get('next')));
  }
  if (p === '/auth/signout' && req.method === 'POST') {
    const sid = cookies(req).wsid;
    if (sid) { const d = store.load(); delete d.sessions[hash(sid)]; store.save(); }
    setCookie(res, base, 'wsid', '', 0);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end('{"ok":true}\n');
    return true;
  }
  return false;
}

module.exports = { init, enabled, mode, userOf, publicUser, handle };
