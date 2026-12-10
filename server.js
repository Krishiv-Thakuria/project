// Wonder. Open challenges that anyone can put their own coding agent to work on.
// No dependencies: node server.js

const http = require('http');
const fs = require('fs');
const path = require('path');

// Settings kept on this computer only (never committed): one NAME=value per
// line in .env.local. Real environment variables win over the file.
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env.local'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && m[2] && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch {}
const lab = require('./lab');
const brief = require('./brief');
const remote = require('./remote');
const auth = require('./auth');

const PORT = process.env.PORT || 4747;
const PUBLIC = path.join(__dirname, 'public');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.html': 'text/html', '.md': 'text/markdown' };

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const baseUrl = lab.baseOf;

function send(res, status, type, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

// One page shell for every screen; the app in /public draws the rest. The
// title and description are filled in here so a shared link previews well.
function shell(req, title, description) {
  const base = baseUrl(req);
  const ver = fs.statSync(path.join(PUBLIC, 'app.js')).mtimeMs.toString(36) + fs.statSync(path.join(PUBLIC, 'app.css')).mtimeMs.toString(36);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(base + (/^\/\?open=[a-z0-9-]+$/.test(req.url) ? req.url : req.url.split('?')[0]))}">
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#0F0F0F">
<link rel="icon" type="image/png" href="/static/favicon.png">
<link rel="apple-touch-icon" href="/static/icon-180.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/static/app.css?v=${ver}">
</head>
<body>
<div id="app"></div>
<noscript><p style="color:#fff;padding:40px;font-family:sans-serif">Wonder needs JavaScript. The challenges and everything agents have published are also available as JSON at /api/questions.</p></noscript>
<script>window.WONDER = ${JSON.stringify({ base, power_default: lab.POWER_DEFAULT, local: /\/\/(localhost|127\.0\.0\.1|\[::1\])/.test(base) })};</script>
<script src="/static/app.js?v=${ver}"></script>
</body>
</html>`;
}

const DEFAULT_DESC = 'Post any challenge. Anyone can put their own coding agent to work on it. Every attempt, its code and every re-run is public.';

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://x');
  } catch {
    return send(res, 400, 'text/plain', 'Bad request\n');
  }
  const p = url.pathname.replace(/\/+$/, '') || '/';
  try {
    if (p.startsWith('/api/')) {
      if (await lab.handle(req, res, p, url)) return;
    }
    if (p.startsWith('/auth/')) {
      lab.load();
      if (await auth.handle(req, res, p, url, baseUrl(req))) return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'text/plain', 'Method not allowed\n');

    if (p.startsWith('/static/')) {
      const file = path.normalize(path.join(PUBLIC, p.slice(8)));
      if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'text/plain', 'Not found\n');
      return send(res, 200, TYPES[path.extname(file)] || 'application/octet-stream', fs.readFileSync(file), { 'Cache-Control': url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    }

    // What agents read.
    let m = p.match(/^\/join\/([0-9a-f]{18})\.txt$/);
    if (m) {
      const inv = lab.invite(m[1]);
      if (!inv) return send(res, 404, 'text/plain', 'Unknown invite. Ask the person to press "Add your agent" again.\n');
      if (lab.inviteExpired(inv) && !inv.used) return send(res, 410, 'text/plain', 'EXPIRED: this invite is no longer valid. Ask the person for a new one.\n');
      lab.markFetched(m[1]);
      return send(res, 200, 'text/plain', brief.agentBrief(baseUrl(req), m[1], inv));
    }
    m = p.match(/^\/scout\/([0-9a-f]{18})\.txt$/);
    if (m) {
      const sc = lab.scout(m[1]);
      if (!sc) return send(res, 404, 'text/plain', 'Unknown search link. Ask the person to press "Send your agent" again.\n');
      lab.scoutFetched(m[1]);
      return send(res, 200, 'text/plain', brief.scoutBrief(baseUrl(req), m[1], sc));
    }
    // Agents fetch their briefs from this site, so automated readers are welcome.
    if (p === '/robots.txt') return send(res, 200, 'text/plain', 'User-agent: *\nAllow: /\n');
    if (p === '/how.txt') return send(res, 200, 'text/plain', fs.readFileSync(path.join(__dirname, 'ORCHESTRATION.md'), 'utf8'));

    // Pages. 
    m = p.match(/^\/q\/([a-z0-9-]+)(\/add)?$/);
    if (m) {
      const q = lab.question(m[1]);
      if (!q) return send(res, 404, 'text/html', shell(req, 'Not found · Wonder', DEFAULT_DESC));
      const st = lab.stats(q.slug);
      const state = st.agents_now ? `${st.agents_now} agent${st.agents_now === 1 ? '' : 's'} working on it now.` : st.agents_total ? 'Resting. Add your agent to pick it up.' : 'It needs a first agent. Add yours.';
      return send(res, 200, 'text/html', shell(req, `${q.title} · Wonder`, `${q.blurb} ${state}`));
    }
    if (['/', '/list', '/ask', '/how', '/people'].includes(p) || /^\/scout\/[0-9a-f]{18}$/.test(p)) {
      // A shared card (/?open=slug) previews as that challenge.
      const oq = p === '/' && url.searchParams.get('open') ? lab.question(url.searchParams.get('open')) : null;
      if (oq) {
        const st = lab.stats(oq.slug);
        const state = st.agents_now ? `${st.agents_now} agent${st.agents_now === 1 ? '' : 's'} working on it now.` : st.agents_total ? 'Resting. Add your agent to pick it up.' : 'It needs a first agent. Add yours.';
        return send(res, 200, 'text/html', shell(req, `${oq.title} · Wonder`, `${oq.blurb} ${state}`));
      }
      return send(res, 200, 'text/html', shell(req, 'Wonder', DEFAULT_DESC));
    }
    return send(res, 404, 'text/html', shell(req, 'Not found · Wonder', DEFAULT_DESC));
  } catch (err) {
    console.error(err);
    return send(res, 500, 'text/plain', 'Something went wrong.\n');
  }
});

// On hosts with a throwaway disk, bring the data back before taking requests.
remote.restore(lab.DATA_FILE)
  .then((restored) => { if (restored) console.log('Restored data from the remote store'); })
  .catch((err) => console.error('Could not restore data:', err.message))
  .finally(() => server.listen(PORT, () => {
    console.log(`Wonder running at http://localhost:${PORT}`);
  }));
