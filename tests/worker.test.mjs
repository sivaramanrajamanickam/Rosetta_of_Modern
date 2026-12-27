/* Runs the Worker's own code with stand-ins for the database, the files and the AI company. No account and no cost. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../worker/index.js';

const HOME = 'https://app.test', PASS = 'a-long-password';
function world() {
  const rows = new Map(), one = (sql, a) => ({
    bind: (...x) => one(sql, x),
    first: async () => rows.has(a[0]) ? { data: rows.get(a[0]) } : null,
    run: async () => { if (/^INSERT/.test(sql)) rows.set(a[0], a[1]); if (/^DELETE/.test(sql)) rows.delete(a[0]); return {}; }
  });
  const env = { TEACHER_PASSWORD: PASS, DB: { prepare: s => one(s, []) }, ASSETS: { fetch: async r => { try { return new Response(await readFile(new URL('../site' + new URL(r.url).pathname, import.meta.url))); } catch { return new Response('', { status: 404 }); } } } };
  let cookie = '';
  const call = async (path, method = 'GET', data, h = {}) => {
    const r = await worker.fetch(new Request(HOME + path, { method, headers: { cookie, ...(method === 'GET' ? {} : { origin: HOME, 'content-type': 'application/json' }), ...h }, body: data ? JSON.stringify(data) : undefined }), env);
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, d: await r.json().catch(() => null) };
  };
  return { rows, env, call, signIn: () => call('/api/login', 'POST', { password: PASS }) };
}

test('pupils cannot open a draft, its report or the teacher pages', async () => {
  const w = world();
  assert.equal((await w.call('/chapters/ch01.json')).status, 403);
  assert.equal((await w.call('/chapters/ch01.report.json')).status, 403);
  assert.deepEqual((await w.call('/api/library')).d.chapters, []);
  assert.equal((await w.call('/api/provider')).status, 401);
  assert.equal((await w.call('/api/approve', 'POST', { id: 'ch01', on: true })).status, 401);
});
test('an approved chapter opens for pupils, and only in the version that was read', async () => {
  const w = world(), pupil = world(); await w.signIn();
  const { version } = (await w.call('/chapters/ch01.json')).d;
  assert.equal((await w.call('/api/approve', 'POST', { id: 'ch01', version: 'old', on: true })).status, 409);
  assert.equal((await w.call('/api/approve', 'POST', { id: 'ch01', version, on: true })).status, 200);
  for (const [k, v] of w.rows) pupil.rows.set(k, v);
  assert.equal((await pupil.call('/chapters/ch01.json')).d.status, 'approved');
  assert.equal((await pupil.call('/chapters/ch01.report.json')).status, 403);
  pupil.rows.set('approved/ch01', JSON.stringify({ version: 'an-older-text' }));
  assert.equal((await pupil.call('/chapters/ch01.json')).status, 403);
});
test('wrong passwords and forged cookies are refused, and guessing is stopped', async () => {
  const w = world();
  assert.equal((await w.call('/api/provider', 'GET', null, { cookie: `rm_teacher=${Date.now() + 1e9}.forged` })).status, 401);
  for (let i = 0; i < 8; i++) assert.equal((await w.call('/api/login', 'POST', { password: 'wrong' })).status, 401);
  assert.equal((await w.signIn()).status, 429);
});
test('another site cannot send a change', async () => {
  const w = world(); await w.signIn();
  assert.equal((await w.call('/api/provider', 'DELETE', null, { origin: 'https://bad.test' })).status, 403);
});
test('the AI key is stored locked and never comes back', async () => {
  const w = world(), key = 'test-key-1234567890-wxyz'; await w.signIn();
  const saved = await w.call('/api/provider', 'POST', { name: 'gemini', key });
  assert.equal(saved.d.provider.end, 'wxyz');
  assert.ok(!JSON.stringify([saved.d, (await w.call('/api/provider')).d, [...w.rows]]).includes(key));
  const real = globalThis.fetch; let sent;
  globalThis.fetch = async (u, o) => { sent = [u, o.headers]; return new Response('{}'); };
  try { assert.equal((await w.call('/api/provider/test', 'POST', {})).status, 200); } finally { globalThis.fetch = real; }
  assert.equal(sent[1]['x-goog-api-key'], key); assert.ok(!sent[0].includes(key));
  w.env.TEACHER_PASSWORD = 'another-password'; await w.call('/api/login', 'POST', { password: 'another-password' });
  assert.equal((await w.call('/api/provider')).d.provider, null);
});
test('names from JavaScript itself are not providers', async () => {
  const w = world(); await w.signIn();
  assert.equal((await w.call('/api/provider', 'POST', { name: 'constructor', key: 'x'.repeat(20) })).status, 400);
});
