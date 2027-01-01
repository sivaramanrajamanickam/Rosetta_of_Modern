/* Runs the Worker's own code with stand-ins for the database, the files and the AI company. No account and no cost. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../worker/index.js';

const HOME = 'https://app.test', PASS = 'a-long-password';
function world() {
  const rows = new Map(), when = new Map(), one = (sql, a) => ({
    bind: (...x) => one(sql, x),
    all: async () => ({ results: [...rows].filter(([k]) => a.length > 1 ? k >= a[0] && k < a[1] : k.startsWith('pupil/')).map(([k, data]) => ({ data, at: when.get(k) })) }),
    first: async () => /COUNT/.test(sql) ? { n: [...rows.keys()].filter(k => k.startsWith('pupil/')).length } : rows.has(a[0]) ? { data: rows.get(a[0]) } : null,
    run: async () => { if (/^INSERT/.test(sql)) { rows.set(a[0], a[1]); when.set(a[0], a[2]); } if (/^DELETE/.test(sql)) rows.delete(a[0]); return {}; }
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
test('Claude plans, has Gemini write, corrects and teaches, but cannot approve', async () => {
  const w = world(), key = 'test-key-1234567890-wxyz';
  assert.equal((await w.call('/api/claude', 'POST', {})).status, 401);
  await w.signIn(); await w.call('/api/provider', 'POST', { name: 'gemini', key });
  assert.equal((await w.call('/chapters/next.json')).status, 404); // the plan of the next chapter would spoil the story
  const path = new URL((await w.call('/api/claude', 'POST', {})).d.url).pathname;
  assert.ok(![...w.rows.values()].join().includes(path.slice(5)));
  const rpc = async (method, params) => (await w.call(path, 'POST', { jsonrpc: '2.0', id: 1, method, params }, { cookie: '', origin: 'https://claude.ai' })).d.result;
  const use = async (name, args = {}) => { const r = await rpc('tools/call', { name, arguments: args }); return { bad: !!r.isError, text: r.content[0].text }; };
  const names = (await rpc('tools/list')).tools.map(t => t.name);
  assert.ok(names.includes('write_scene') && !names.some(n => /approve|delete/.test(n)));
  const B = JSON.parse(await readFile(new URL('../site/chapters/next.json', import.meta.url)));
  assert.match((await use('next_chapter')).text, /Words that pupils have not met often enough/);
  const due = B.bible.threads.filter(t => !t.resolved && t.resolve_in <= B.chapter).map(t => t.id);
  const scenes = [1, 2, 3, 4].map(i => ({ id: `sc0${i}`, title: { en: 'A', zh: '甲' }, day: B.state.clock[0] + 1, time: `1${i}:00`, place: 'room_9', cast: ['jun', 'mei'], purpose: 'p', events: 'e', needs: {}, introduces: [], sets: {}, learns: {}, uses: {}, words: [] }));
  const plan = { title: { en: 'T', zh: '题' }, grammar: [], threads: { answered: due, opened: [] }, new_words: [{ word: B.new_words[0], zh: '新词' }], scenes };
  const broken = structuredClone(plan); broken.scenes[0].needs = { 'box_1987.state': 'lost' }; broken.scenes[2].day = 1; broken.threads.answered = [];
  const no = await use('save_plan', { plan: broken }); assert.ok(no.bad); for (const x of ['needs box_1987.state = lost', 'already at', 'must be answered']) assert.ok(no.text.includes(x), x);
  assert.ok((await use('save_plan', { plan: {} })).bad);
  const saved = JSON.parse((await use('save_plan', { plan })).text); assert.equal(Object.values(saved.words).flat().length, B.boosted.length + 1);
  assert.ok(!(await use('save_rule', { id: 'humour', for: 'write', rule: 'One small joke in every scene.' })).bad);
  assert.ok((await use('write_scene', { scene: 'sc02' })).bad); // in order
  const real = globalThis.fetch, asked = []; let lines = ['mei|[Hello]1, Jun Wei.|[你好]1。', 'kavi|[Yes]1.|[是]2。'];
  globalThis.fetch = async (u, o) => { asked.push(JSON.parse(o.body).contents[0].parts[0].text); return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ lines }) }] } }], usageMetadata: { totalTokenCount: 50 } }); };
  try {
    const first = JSON.parse((await use('write_scene', { scene: 'sc01' })).text); assert.equal(first.faults.length, 3);
    assert.ok(asked[0].includes('One small joke') && !asked[0].includes('{{') && !asked[0].includes('undefined'), asked[0]);
    const fixed = JSON.parse((await use('correct_scene', { scene: 'sc01', fixes: [{ line: 1, text: 'mei|[Hello]1, Jun Wei.|[你好]1，俊伟。' }, { line: 2, text: '' }] })).text); assert.deepEqual([fixed.faults, fixed.lines.length], [[], 1]);
    lines = ['jun|[Good morning]1.|[早上好]1。']; await use('write_scene', { scene: 'sc01', notes: ['Too short.'] }); assert.ok(asked[1].includes('Too short.') && asked[1].includes('你好'));
  } finally { globalThis.fetch = real; }
  assert.equal(JSON.parse((await use('read_draft')).text).text, '== sc01\n010|jun|[Good morning]1.|[早上好]1。');
  assert.deepEqual(JSON.parse((await use('usage')).text), { requests: 2, tokens: 100 });
  await w.call('/api/claude', 'DELETE'); assert.equal((await w.call(path, 'POST', { jsonrpc: '2.0', id: 1, method: 'ping' })).status, 404);
});
test('a missing or short password stops the app and says which it is', async () => {
  const w = world(); w.env.TEACHER_PASSWORD = 'short'; let r = await w.call('/api/library'); assert.equal(r.status, 503); assert.match(r.d.error, /too short/);
  delete w.env.TEACHER_PASSWORD; r = await w.call('/api/library'); assert.equal(r.status, 503); assert.match(r.d.error, /must add the secret/);
});
test('the teacher can teach Gemini a rule, and pupils cannot see or change the rules', async () => {
  const w = world(), rule = { id: 'teacher-1', for: 'write', rule: 'Use the names of Malaysian food.', why: 'Pupils know it.' };
  assert.equal((await w.call('/api/next')).status, 401); assert.equal((await w.call('/api/rules', 'POST', rule)).status, 401);
  await w.signIn(); const before = (await w.call('/api/next')).d; assert.ok(before.rules.some(r => r.id === 'strength') && before.write_prompt.includes('{{rules}}'));
  assert.equal((await w.call('/api/rules', 'POST', rule)).status, 200);
  assert.deepEqual((await w.call('/api/next')).d.rules.at(-1), rule);
  assert.equal((await w.call('/api/rules', 'POST', { id: 'teacher-1', rule: '' })).status, 200);
  assert.equal((await w.call('/api/next')).d.rules.length, before.rules.length);
});
test('the teacher corrects a pair, and the next chapter is planned and written with it', async () => {
  const w = world(), B = JSON.parse(await readFile(new URL('../site/chapters/next.json', import.meta.url)));
  assert.equal((await w.call('/api/words')).status, 401); assert.equal((await w.call('/api/words/mine')).status, 401); assert.equal((await w.call('/chapters/words.json')).status, 401);
  await w.signIn(); const D = (await w.call('/api/words')).d; assert.ok(D.en.length > 9000 && D.zh.length > 11000);
  assert.equal((await w.call('/chapters/words.json')).status, 404);
  const word = B.new_words.find(x => B.partners[x].split('/').length > 1), [old, ...rest] = B.partners[word].split('/'), save = (...changes) => w.call('/api/words/mine', 'POST', { changes });
  const path = new URL((await w.call('/api/claude', 'POST', {})).d.url).pathname, use = async (name, args = {}) => (await w.call(path, 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })).d.result.content[0].text;
  assert.ok((await use('next_chapter')).includes(`${word} (${B.partners[word]})`));
  assert.equal((await save({ say: 'add', en: word, zh: '测试词', instead: { en: word, zh: old } }, { say: 'wrong', en: word, zh: old })).d.list.length, 2);
  const plan = await use('next_chapter'); assert.ok(plan.includes(`${word} (${['测试词', ...rest].join('/')})`)); assert.ok(!plan.includes('{{'));
  assert.equal(await use('word_corrections'), `say,english,mandarin,instead_english,instead_mandarin\nadd,${word},测试词,${word},${old}\nwrong,${word},${old},,\n`);
  // a plan saved with the old meaning, and a word that the story already teaches
  const taught = B.boosted[0], was = B.meaning[taught].split('/')[0]; await save({ say: 'add', en: taught, zh: '新义', instead: { en: taught, zh: was } }, { say: 'wrong', en: taught, zh: was });
  const due = B.bible.threads.filter(t => !t.resolved && t.resolve_in <= B.chapter).map(t => t.id), scenes = [1, 2, 3, 4].map(i => ({ id: `sc0${i}`, title: { en: 'A', zh: '甲' }, day: B.state.clock[0] + 1, time: `1${i}:00`, place: 'room_9', cast: ['jun'], purpose: 'p', events: 'e', needs: {}, introduces: [], sets: {}, learns: {}, uses: {}, words: i === 1 ? [taught, word] : [] }));
  assert.match(await use('save_plan', { plan: { title: { en: 'T', zh: '题' }, grammar: [], threads: { answered: due, opened: [] }, new_words: [{ word, zh: old }], scenes } }), /saved/);
  await w.call('/api/provider', 'POST', { name: 'gemini', key: 'test-key-1234567890-wxyz' }); const real = globalThis.fetch; let asked;
  globalThis.fetch = async (u, o) => { asked = JSON.parse(o.body).contents[0].parts[0].text; return Response.json({ candidates: [{ content: { parts: [{ text: '{"lines":["jun|[Yes]1.|[是]1。"]}' }] } }] }); };
  try { await use('write_scene', { scene: 'sc01' }); } finally { globalThis.fetch = real; }
  assert.ok(asked.includes(`${word} (测试词)`) && asked.includes(`${taught} (新义`), asked);
  assert.equal(JSON.parse(await use('read_draft')).plan.new_words[0].zh, '测试词');
  // wrong input is refused, and undo takes a correction away
  for (const x of [{ say: 'add', en: 'a/b', zh: '好' }, { say: 'add', en: 'good', zh: 'hao' }, { say: 'approve', en: 'good', zh: '好' }, null]) assert.equal((await save(x)).status, 400);
  assert.equal((await save({ say: 'clear', en: word, zh: old }, { say: 'clear', en: word, zh: '测试词' })).d.list.length, 2);
});
test('a practice code keeps progress without a name, joins two devices and shows the teacher only the class', async () => {
  const w = world(), card = (at, ok) => [2.3, 2.1, 20003, 20001, at, 4, ok, ok ? 1 : 0], data = (at, ok) => ({ v: 1, words: { borrow: { c: ['ch01'], r: card(at, ok) } }, chapters: { ch01: { right: [ok], total: 89, at } } });
  const made = await w.call('/api/progress', 'POST', { data: { ...data(5, 1), name: 'Ali' } }); assert.match(made.d.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.ok(!JSON.stringify([...w.rows]).includes('Ali') && !JSON.stringify([...w.rows]).includes(made.d.code));
  const older = await w.call('/api/progress', 'POST', { code: made.d.code.toLowerCase(), data: data(3, 0) }); assert.equal(older.d.data.words.borrow.r[4], 5); assert.deepEqual(older.d.data.chapters.ch01.right, [0, 1]);
  const newer = await w.call('/api/progress', 'POST', { code: made.d.code.replace('-', ''), data: data(9, 0) }); assert.equal(newer.d.data.words.borrow.r[4], 9);
  assert.equal((await w.call('/api/progress', 'POST', { code: 'AAAA-2222', data: data(1, 1) })).status, 404);
  for (const bad of [null, {}, { words: { 'My name is Ali 012-3456789': { c: [] } }, chapters: {} }, { words: { borrow: { c: [], r: ['Ali'] } }, chapters: {} }]) assert.equal((await w.call('/api/progress', 'POST', { data: bad })).status, 400);
  assert.equal((await w.call('/api/progress', 'POST', { data: data(1, 1) }, { origin: 'https://bad.test' })).status, 403);
  assert.equal((await w.call('/api/class')).status, 401); await w.signIn();
  const c = (await w.call('/api/class')).d; assert.deepEqual([c.pupils, c.words[0].word, c.words[0].answers, c.words[0].weak], [1, 'borrow', 4, 1]); assert.ok(!JSON.stringify(c).includes('pupil/'));
  assert.equal((await w.call('/api/progress', 'DELETE', { code: made.d.code })).status, 200); assert.equal((await w.call('/api/class')).d.pupils, 0);
});
test('guessing practice codes is stopped', async () => {
  const w = world(), data = { words: {}, chapters: {} }; for (let i = 0; i < 100; i++) await w.call('/api/progress', 'POST', { code: 'AAAA-2222', data });
  assert.equal((await w.call('/api/progress', 'POST', { code: 'AAAA-2222', data })).status, 429);
});
