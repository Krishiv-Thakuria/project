// Optional off-site copy of the data file, for hosts whose disk is wiped on
// restart. Uses a Redis REST endpoint (Upstash's free tier works): set
// UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. With neither set this
// does nothing and the local file is the only store.
const fs = require('fs');
const path = require('path');

const URL_ = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || '';
const KEY = process.env.WONDER_REMOTE_KEY || 'wonder';
const enabled = Boolean(URL_ && TOKEN);
const headers = { Authorization: `Bearer ${TOKEN}` };

let pending = null;
let timer = null;
let sending = Promise.resolve();

// Before the server starts: if there is no local file, bring back the copy.
async function restore(file) {
  if (!enabled || fs.existsSync(file)) return false;
  const r = await fetch(`${URL_}/get/${KEY}`, { headers });
  if (!r.ok) throw new Error(`remote store answered ${r.status}`);
  const { result } = await r.json();
  if (!result) return false;
  JSON.parse(result); // refuse to restore something that is not our data
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, result);
  return true;
}

function send() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (pending == null) return sending;
  const body = pending;
  pending = null;
  sending = sending
    .then(() => fetch(`${URL_}/set/${KEY}`, { method: 'POST', headers, body }))
    .then((r) => { if (!r.ok) console.error(`remote store answered ${r.status}`); })
    .catch((err) => console.error('remote store unreachable:', err.message));
  return sending;
}

// After each local save: copy it off-site, at most every two seconds.
function push(json) {
  if (!enabled) return;
  pending = json;
  if (!timer) timer = setTimeout(send, 2000);
}

module.exports = { enabled, restore, push, flush: () => (enabled ? send() : Promise.resolve()) };
