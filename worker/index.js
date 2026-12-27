/* The hosted app. One Worker serves the reader, keeps the approvals and the AI key (D1) and checks who is asking.
   Teacher: signed cookie after the password. Pupils: approved chapters only, no sign-in. Their practice stays on their device, unless they make a practice code (progress.js).
   The key is stored the way English Quest Studio does it: locked with the teacher password and never sent back. */
import { mcp, nextJob, saveRule } from './mcp.js';
import { corrections, saveCorrections } from './words.js';
import { progress, forget, classView } from './progress.js';
const PROVIDERS = {
  gemini: { label: 'Gemini', model: 'gemini-3.8-flash', test: (p, base) => [`${base || 'https://generativelanguage.googleapis.com'}/v1beta/models/${p.model}`, { 'x-goog-api-key': p.key }] },
  claude: { label: 'Claude API', model: 'claude-sonnet-5-6', test: (p, base) => [`${base || 'https://api.anthropic.com'}/v1/models/${p.model}`, { 'x-api-key': p.key, 'anthropic-version': '2023-06-01' }] }
};
const COOKIE = 'rm_teacher', enc = new TextEncoder();
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export class Fault extends Error { constructor(status, message) { super(message); this.status = status; } }
const SAFE = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY',
  'content-security-policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SAFE, ...h } });
const same = (a, b) => { a = enc.encode(a); b = enc.encode(b); let x = a.length ^ b.length; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i % (b.length || 1)]; return x === 0; };
export const sha = async t => b64(await crypto.subtle.digest('SHA-256', enc.encode(t)));
const sign = async (env, text) => b64(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode('session:' + env.TEACHER_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(text)));

/* ---------- saved data ---------- */
let made;
const ready = env => made ||= env.DB.prepare('CREATE TABLE IF NOT EXISTS docs (path TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)').run().catch(e => { made = null; throw e; });
const store = env => ({
  async get(p) { const r = await env.DB.prepare('SELECT data FROM docs WHERE path = ?').bind(p).first(); return r && JSON.parse(r.data); },
  set(p, d) { return env.DB.prepare('INSERT INTO docs (path, data, at) VALUES (?1, ?2, ?3) ON CONFLICT(path) DO UPDATE SET data = ?2, at = ?3').bind(p, JSON.stringify(d), Date.now()).run(); },
  async list(from) { return (await env.DB.prepare('SELECT data, at FROM docs WHERE path >= ?1 AND path < ?2').bind(from, from + '\uffff').all()).results.map(r => ({ data: JSON.parse(r.data), at: r.at })); },
  del(p) { return env.DB.prepare('DELETE FROM docs WHERE path = ?').bind(p).run(); }
});
export async function body(req, most = 5000) {
  if (!/^application\/json/.test(req.headers.get('content-type') || '')) throw new Fault(415, 'Send JSON.');
  const s = await req.text(); if (s.length > most) throw new Fault(413, 'This is too large.');
  try { return JSON.parse(s) || {}; } catch { throw new Fault(400, 'The request was not readable.'); }
}

/* ---------- teacher ---------- */
async function isTeacher(req, env) {
  const m = new RegExp(`(?:^|; )${COOKIE}=(\\d+)\\.([\\w-]+)`).exec(req.headers.get('cookie') || '');
  return !!m && +m[1] > Date.now() && same(await sign(env, 'teacher.' + m[1]), m[2]);
}
async function login(req, env, S) {
  const p = 'try/' + (await sha((req.headers.get('cf-connecting-ip') || 'local') + env.TEACHER_PASSWORD)).slice(0, 24), now = Date.now();
  const t = await S.get(p), n = t && now - t.at < 15 * 60e3 ? t.n : 0;
  if (n >= 8) throw new Fault(429, 'Too many wrong passwords. Wait 15 minutes, then try again.');
  if (!same(String((await body(req)).password || ''), env.TEACHER_PASSWORD)) { await S.set(p, { n: n + 1, at: n ? t.at : now }); throw new Fault(401, 'That password is not right.'); }
  if (t) await S.del(p);
  const till = now + 30 * 864e5;
  return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=${till}.${await sign(env, 'teacher.' + till)}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict` });
}

/* ---------- the AI key ---------- */
const boxKey = async env => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('keys:' + env.TEACHER_PASSWORD)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function provider(env, S) {
  const d = await S.get('meta/provider'); if (!d) return null;
  try { return { name: d.name, model: d.model, end: d.end, key: new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(d.iv) }, await boxKey(env), un64(d.box))) }; } catch { return null; }
}
const shown = p => p && { name: p.name, label: PROVIDERS[p.name].label, model: p.model, end: p.end };
async function saveKey(env, S, b) {
  if (!Object.hasOwn(PROVIDERS, b.name)) throw new Fault(400, 'Choose a provider.');
  const key = String(b.key || '').trim(), model = String(b.model || PROVIDERS[b.name].model).trim();
  if (!/^[\x21-\x7e]{10,300}$/.test(key)) throw new Fault(400, 'Paste the whole API key.');
  if (!/^[\w.:-]{2,80}$/.test(model)) throw new Fault(400, 'That model name is not valid.');
  const iv = crypto.getRandomValues(new Uint8Array(12)), box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await boxKey(env), enc.encode(key));
  const d = { name: b.name, model, iv: b64(iv), box: b64(box), end: key.slice(-4) };
  await S.set('meta/provider', d); return shown(d);
}
/* Asks the company about the model. This checks the key and costs nothing. */
async function testKey(env, S) {
  const p = await provider(env, S); if (!p) throw new Fault(409, 'No AI key is saved yet.');
  const P = PROVIDERS[p.name], [url, headers] = P.test(p, env.TEST_AI_BASE); let r;
  try { r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) }); } catch { throw new Fault(502, `${P.label} did not answer. Try again in a minute.`); }
  await r.body?.cancel();
  if (r.ok) return { ok: true, message: `${P.label} accepted the key for ${p.model}.` };
  throw new Fault(502, r.status === 404 ? `${P.label} does not have the model ${p.model}.` : r.status === 429 || r.status === 402 ? `${P.label} says the limit is reached or the credit is used up.` : `${P.label} refused the key.`);
}

/* ---------- chapters ---------- */
const asset = (env, req, path) => env.ASSETS.fetch(new Request(new URL(path, req.url)));
export async function chapter(env, req, id) { const r = await asset(env, req, `/chapters/${id}.json`); return r.ok ? r.json() : null; }
const approved = async (S, c) => { const a = await S.get('approved/' + c.id); return !!a && a.version === c.version; };
async function library(env, req, S, teacher) {
  const idx = await (await asset(env, req, '/chapters/index.json')).json(), out = [];
  for (const x of idx.chapters) { const c = await chapter(env, req, x.id); if (!c) continue; const ok = await approved(S, c); if (ok || teacher) out.push({ ...x, version: c.version, approved: ok, cover: c.scenes.flatMap(s => s.beats).reduce((a, b) => b.cast.length * 2 + b.things.length > a.cast.length * 2 + a.things.length ? b : a) }); }
  return { book: idx.book, chapters: out };
}

async function route(req, env) {
  const u = new URL(req.url), p = u.pathname, M = req.method, S = store(env);
  const ours = /^\/(api|chapters|mcp)\//.test(p);
  if (!ours) {
    if (M !== 'GET' && M !== 'HEAD') throw new Fault(405, 'Not allowed.');
    const r = await env.ASSETS.fetch(req), h = new Headers(r.headers); for (const k in SAFE) h.set(k, SAFE[k]);
    return new Response(r.body, { status: r.status, headers: h });
  }
  if (!env.TEACHER_PASSWORD) throw new Fault(503, 'The app is not ready. Its owner must add the secret TEACHER_PASSWORD in Cloudflare.');
  if (env.TEACHER_PASSWORD.length < 10) throw new Fault(503, 'The app is not ready. The secret TEACHER_PASSWORD is too short: it needs at least 10 characters.');
  await ready(env);
  if (p.startsWith('/mcp/')) return mcp(req, env, S, p.slice(5));
  if (M !== 'GET' && req.headers.get('origin') !== u.origin) throw new Fault(403, 'Open the app itself to do this.');
  if (p === '/api/login' && M === 'POST') return login(req, env, S);
  if (p === '/api/progress' && M === 'POST') return json(await progress(env, S, req, await body(req, 600000)));
  if (p === '/api/progress' && M === 'DELETE') return json(await forget(env, S, req, await body(req)));
  const T = await isTeacher(req, env);
  if (p === '/api/library' && M === 'GET') return json(await library(env, req, S, T));
  if (p === '/api/me' && M === 'GET') return json({ teacher: T, claude: T && !!await S.get('meta/mcp') });
  const m = /^\/chapters\/(ch\d{2})(\.report)?\.json$/.exec(p);
  if (m && M === 'GET') {
    const c = await chapter(env, req, m[1]); if (!c) throw new Fault(404, 'Not found.');
    if (!T && (m[2] || !await approved(S, c))) throw new Fault(403, 'This chapter is not published yet.');
    return m[2] ? json(await (await asset(env, req, p)).json()) : json({ ...c, status: await approved(S, c) ? 'approved' : 'draft' });
  }
  if (!T) throw new Fault(401, 'Please sign in.');
  if (p === '/api/logout' && M === 'POST') return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict` });
  if (p === '/api/provider' && M === 'GET') return json({ provider: shown(await provider(env, S)) });
  if (p === '/api/provider' && M === 'POST') return json({ provider: await saveKey(env, S, await body(req)) });
  if (p === '/api/provider' && M === 'DELETE') { await S.del('meta/provider'); return json({ provider: null }); }
  if (p === '/api/provider/test' && M === 'POST') return json(await testKey(env, S));
  /* A private address for Claude. Only its fingerprint is kept, so it is shown once. */
  if (p === '/api/claude' && M === 'POST') { const t = b64(crypto.getRandomValues(new Uint8Array(32))); await S.set('meta/mcp', { hash: await sha(t) }); return json({ url: `${u.origin}/mcp/${t}` }); }
  if (p === '/api/claude' && M === 'DELETE') { await S.del('meta/mcp'); return json({ ok: true }); }
  if (p === '/api/class' && M === 'GET') return json(await classView(env));
  if (p === '/api/next' && M === 'GET') return json(await nextJob(env, req, S));
  if (p === '/api/rules' && M === 'POST') return json(await saveRule(env, req, S, await body(req)));
  /* The Word bank: the lists as they were built, and the teacher's corrections, which the page puts on top. */
  if (p === '/api/words' && M === 'GET') { const r = await asset(env, req, '/chapters/words.json'); if (!r.ok) throw new Fault(404, 'The word lists are not built yet.'); return new Response(r.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SAFE } }); }
  if (p === '/api/words/mine' && M === 'GET') return json({ list: await corrections(S) });
  if (p === '/api/words/mine' && M === 'POST') return json(await saveCorrections(S, await body(req)));
  if (p === '/api/approve' && M === 'POST') {
    const b = await body(req), c = /^ch\d{2}$/.test(b.id) && await chapter(env, req, b.id); if (!c) throw new Fault(404, 'That chapter was not found.');
    if (!b.on) { await S.del('approved/' + c.id); return json({ approved: false }); }
    if (b.version !== c.version) throw new Fault(409, 'The chapter has changed since you opened it. Read it again first.');
    await S.set('approved/' + c.id, { version: c.version, at: Date.now() }); return json({ approved: true });
  }
  throw new Fault(404, 'Not found.');
}
export default { async fetch(req, env) { try { return await route(req, env); } catch (e) { if (e instanceof Fault) return json({ error: e.message }, e.status); console.error(e.message); return json({ error: 'Something went wrong. Try again.' }, 500); } } };
