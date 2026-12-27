/* Practice progress of pupils who made a practice code. There is no name, no address and no text of a pupil here:
   MEMORY.tidy builds the record again from word, chapter and number fields only, and the code itself is stored as a fingerprint. */
import '../site/memory.js';
import { Fault, sha } from './index.js';
const M = globalThis.MEMORY, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', DAY = 864e5, KEEP = 400 * DAY, MOST = 5000;
const place = async code => 'pupil/' + await sha('pupil:' + code);
const newCode = () => { const s = [...crypto.getRandomValues(new Uint8Array(8))].map(b => LETTERS[b % 32]).join(''); return `${s.slice(0, 4)}-${s.slice(4)}`; };

/* A school shares one internet address, so these limits leave room for several classes. */
async function limit(env, S, req, kind, most, span, add) {
  const p = `try/${kind}-` + (await sha((req.headers.get('cf-connecting-ip') || 'local') + env.TEACHER_PASSWORD)).slice(0, 24), now = Date.now(), t = await S.get(p), on = t && now - t.at < span;
  if (on && t.n >= most) throw new Fault(429, 'Too many tries from here. Your practice is still saved on this device. Try again later.');
  if (add) await S.set(p, { n: on ? t.n + 1 : 1, at: on ? t.at : now });
}
async function find(env, S, req, code) {
  code = String(code).trim().toUpperCase().replace(/^([A-Z2-9]{4})[- ]?([A-Z2-9]{4})$/, '$1-$2');
  await limit(env, S, req, 'code', 100, 15 * 60e3, false);
  const p = await place(code), old = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code) && await S.get(p);
  if (!old) { await limit(env, S, req, 'code', 100, 15 * 60e3, true); throw new Fault(404, 'This code was not found. Check the letters and numbers.'); }
  return { code, p, old };
}
export async function progress(env, S, req, b) {
  const sent = M.tidy(b.data); if (!sent) throw new Fault(400, 'The practice could not be read.');
  if (b.code != null) { const { code, p, old } = await find(env, S, req, b.code), data = M.join(M.tidy(old) || M.empty(), sent); await S.set(p, data); return { code, data }; }
  await limit(env, S, req, 'new', 300, DAY, true);
  await env.DB.prepare("DELETE FROM docs WHERE path LIKE 'pupil/%' AND at < ?").bind(Date.now() - KEEP).run();
  if ((await env.DB.prepare("SELECT COUNT(*) AS n FROM docs WHERE path LIKE 'pupil/%'").first()).n >= MOST) throw new Fault(429, 'No more practice codes can be made now. Tell your teacher.');
  const code = newCode(); await S.set(await place(code), sent); return { code, data: sent };
}
export async function forget(env, S, req, b) { const { p } = await find(env, S, req, b.code); await S.del(p); return { ok: true }; }

/* The class together, never one pupil. */
export async function classView(env) {
  const rows = (await env.DB.prepare("SELECT data, at FROM docs WHERE path LIKE 'pupil/%'").all()).results, words = new Map(), skills = { r: [0, 0], l: [0, 0], p: [0, 0] }; let active = 0;
  for (const row of rows) {
    if (Date.now() - row.at < 7 * DAY) active++; const d = M.tidy(JSON.parse(row.data)); if (!d) continue;
    for (const [word, w] of Object.entries(d.words)) {
      const x = words.get(word) || { word, pupils: 0, answers: 0, right: 0, weak: 0 }; let n = 0;
      for (const k of M.SKILLS) if (w[k]) { n += w[k][5]; x.answers += w[k][5]; x.right += w[k][6]; skills[k][0] += w[k][5]; skills[k][1] += w[k][6]; }
      if (n) { x.pupils++; if (M.level(w) === 'weak') x.weak++; words.set(word, x); }
    }
  }
  return { pupils: rows.length, active, skills, words: [...words.values()].sort((a, b) => a.right / a.answers - b.right / b.answers || b.answers - a.answers) };
}
