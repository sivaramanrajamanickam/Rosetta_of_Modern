/* A private connection for Claude (Model Context Protocol, one JSON answer for each request).
   Claude chooses the plot, keeps the rules for Gemini, has Gemini write the scenes with the teacher's key, and corrects them.
   A draft here is not yet in the book: `python -m mnle.next_chapter accept` runs all checks and adds it. Approving for pupils stays with the teacher. */
import { Fault, chapter, provider, sha } from './index.js';
import { asFile, corrections, meaning } from './words.js';

const S = { type: 'string' }, O = { type: 'object' }, L = { type: 'array', items: S };
const tool = (name, description, props, required, run, ro) => ({ name, description, inputSchema: { type: 'object', properties: props, required }, annotations: { readOnlyHint: !!ro, destructiveHint: false }, run });
const brief = async (env, req) => { const r = await env.ASSETS.fetch(new Request(new URL('/chapters/next.json', req.url))); if (!r.ok) throw new Fault(404, 'The book files are not built yet.'); return r.json(); };
const rulesOf = async (st, B) => (await st.get('rules'))?.list || B.rules;
const forWhom = (list, who) => list.filter(r => r.for === who || r.for === 'both').map(r => `- ${r.rule}`).join('\n');
const fill = (text, v) => text.replace(/\{\{(\w+)\}\}/g, (all, k) => v[k] ?? all);
/* A meaning that the teacher corrected after the plan was saved is corrected in the plan too. */
const draftOf = async (st, B) => { const d = await st.get(`draft/${B.chapter}`); if (!d) throw new Fault(409, 'There is no plan yet. Read next_chapter, then use save_plan.'); const fix = await corrections(st); for (const w of d.plan.new_words) w.zh = meaning(w.zh, w.word, fix, true); return d; };
const joined = (B, plan) => ({ ...B.bible, places: { ...plan.places, ...B.bible.places }, objects: { ...plan.objects, ...B.bible.objects }, knowledge: { ...plan.knowledge, ...B.bible.knowledge } });
const begin = B => ({ facts: { ...B.state.facts }, knows: Object.fromEntries(Object.entries(B.state.knows).map(([k, v]) => [k, new Set(v)])), objects: new Set(B.state.objects), clock: B.state.clock });

/* The same story rules as mnle/story.py, for one planned scene. Moves the state forward. */
function step(x, st, bible) {
  const bad = [], say = t => bad.push(`${x.id}: ${t}`), at = (d, t) => d * 1e4 + +t.replace(':', '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time)) say('the time must look like 07:15'); else if (at(x.day, x.time) <= at(...st.clock)) say(`starts at day ${x.day}, ${x.time}, but the story is already at day ${st.clock.join(', ')}`);
  if (!Object.hasOwn(bible.places, x.place)) say(`unknown place ${x.place}`);
  for (const w of x.cast) if (!bible.characters.includes(w)) say(`${w} is not in the story bible`);
  for (const [k, v] of Object.entries(x.needs || {})) if (st.facts[k] !== v) say(`needs ${k} = ${v}, but it is ${st.facts[k] ?? 'not set'}`);
  for (const [w, ks] of Object.entries(x.uses || {})) for (const k of ks) if (!st.knows[w]?.has(k)) say(`${w} uses ${k} before learning it`);
  for (const o of x.introduces || []) if (!Object.hasOwn(bible.objects, o)) say(`unknown object ${o}`); else st.objects.add(o);
  for (const [w, ks] of Object.entries(x.learns || {})) { if (!x.cast.includes(w)) say(`${w} learns something but is not there`); for (const k of ks) { if (!Object.hasOwn(bible.knowledge, k)) say(`unknown knowledge ${k}`); (st.knows[w] ||= new Set()).add(k); } }
  Object.assign(st.facts, x.sets || {}); st.clock = [x.day, x.time]; return bad;
}
function planFaults(plan, B) {
  const bible = joined(B, plan), st = begin(B), bad = [], open = B.bible.threads.filter(t => !t.resolved), done = plan.threads.answered;
  if (plan.scenes.length < B.scenes[0] || plan.scenes.length > B.scenes[1]) bad.push(`there must be ${B.scenes.join(' to ')} scenes`);
  plan.scenes.forEach((x, i) => { if (x.id !== `sc0${i + 1}`) bad.push(`scene ${i + 1} must have the id sc0${i + 1}`); bad.push(...step(x, st, bible)); });
  for (const t of done) if (!open.some(o => o.id === t)) bad.push(`${t} is not an open question`);
  for (const t of open) if (t.resolve_in <= B.chapter && !done.includes(t.id)) bad.push(`${t.id} must be answered in this chapter: ${t.question}`);
  for (const t of plan.threads.opened) if (!(t.resolve_in > B.chapter)) bad.push(`${t.id}: a new question must be answered in a later chapter`);
  for (const w of plan.new_words) { if (!B.new_words.includes(w.word)) bad.push(`'${w.word}' is not in the list of new words`); if (!/^[\u4e00-\u9fff…/]+$/.test(w.zh)) bad.push(`'${w.word}' needs a Mandarin meaning`); }
  return bad;
}
/* Every word gets one scene. A forgotten word goes to the scene with the fewest words. */
function placeWords(plan, B) {
  const known = new Set([...B.boosted, ...plan.new_words.map(w => w.word)]), seen = new Set();
  for (const x of plan.scenes) x.words = [...new Set(x.words || [])].filter(w => known.has(w) && !seen.has(w) && seen.add(w));
  for (const w of known) if (!seen.has(w)) plan.scenes.reduce((a, b) => b.words.length < a.words.length ? b : a).words.push(w);
}
const plain = t => t.replace(/\[([^[\]]+)\]\d+/g, '$1'), groups = t => [...new Set([...t.matchAll(/\[[^[\]]+\](\d+)/g)].map(m => m[1]))].sort().join();
/* The format of each line, the people in the scene and the fixed names. Pinyin, word counts and the rest are checked by `accept`. */
function lineFaults(lines, x, bible) {
  if (!Array.isArray(lines) || !lines.length) return ['the scene has no lines'];
  return lines.flatMap((line, i) => {
    const p = String(line).split('|').map(s => s.trim()), n = i + 1, bad = []; if (p.length !== 3) return [`line ${n}: write speaker|English|Mandarin`];
    const m = /^([a-z]+)([*~]?)$/.exec(p[0]); if (!m || !x.cast.includes(m[1])) bad.push(`line ${n}: ${p[0]} is not in the scene`); else if (m[2] === '*' && m[1] !== bible.narrator) bad.push(`line ${n}: only ${bible.narrator} tells the story`);
    if (/[[\]]/.test(plain(p[1]) + plain(p[2]))) bad.push(`line ${n}: a bracket has no number or no partner`); if (groups(p[1]) !== groups(p[2])) bad.push(`line ${n}: the groups are not the same in both languages`);
    for (const [en, zh] of Object.entries(bible.fixed_names)) if (plain(p[1]).replace(/’/g, "'").includes(en) && !plain(p[2]).includes(zh)) bad.push(`line ${n}: ${en} must be ${zh}`);
    return bad;
  });
}
async function askGemini(env, st, prompt) {
  const p = await provider(env, st); if (!p || p.name !== 'gemini') throw new Fault(409, 'The teacher must save a Gemini key on the teacher’s page first.'); let r;
  try { r = await fetch(`${env.TEST_AI_BASE || 'https://generativelanguage.googleapis.com'}/v1beta/models/${p.model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': p.key }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 30000, temperature: .9, responseMimeType: 'application/json' } }), signal: AbortSignal.timeout(240000) }); } catch { throw new Fault(502, 'Gemini did not answer. Try again in a minute.'); }
  if (!r.ok) throw new Fault(502, r.status === 429 || r.status === 402 ? 'Gemini says the limit is reached or the credit is used up.' : `Gemini refused the request (${r.status}).`);
  const d = await r.json(), used = (await st.get('usage')) || { requests: 0, tokens: 0 }; await st.set('usage', { requests: used.requests + 1, tokens: used.tokens + (d.usageMetadata?.totalTokenCount || 0) });
  return (d.candidates?.[0]?.content?.parts || []).filter(x => !x.thought).map(x => x.text || '').join('');
}
function scenePrompt(x, d, B, rules, fix) {
  const bible = joined(B, d.plan), st = begin(B), C = B.characters, i = d.plan.scenes.indexOf(x), list = a => a.join(', ');
  d.plan.scenes.slice(0, i).forEach(s => step(s, st, bible));
  const last = i && d.scenes[d.plan.scenes[i - 1].id], mean = { ...Object.fromEntries(Object.entries(B.meaning).map(([w, zh]) => [w, meaning(zh, w, fix, true)])), ...Object.fromEntries(d.plan.new_words.map(w => [w.word, w.zh])) };
  return fill(B.write_prompt, { form: bible.form, title: bible.title.en, premise: bible.premise, narrator: bible.narrator, narrator_name: C[bible.narrator].name, cast: x.cast.map(w => `- ${w}: ${C[w].name} = ${C[w].zh}. ${C[w].person} Speech: ${C[w].talk}`).join('\n'),
    day: x.day, time: x.time, place: bible.places[x.place], purpose: x.purpose, events: x.events, facts: JSON.stringify({ ...st.facts, ...x.needs }), sets: JSON.stringify(x.sets), knows: JSON.stringify(Object.fromEntries(x.cast.map(w => [w, [...st.knows[w] || []].map(k => bible.knowledge[k] || k)]))),
    before: last ? last.lines.slice(-12).map(l => plain(l).split('|').slice(0, 2).join(': ')).join('\n') : B.before, rules, limit: bible.limits.max_words_per_sentence, must: list(x.words.map(w => mean[w] ? `${w} (${mean[w]})` : w)), reuse: 'any earlier word', names: list(Object.entries(bible.fixed_names).map(e => e.join(' = '))) });
}
const sceneOf = (d, id) => { const x = d.plan.scenes.find(s => s.id === id); if (!x) throw new Fault(404, 'That scene is not in the plan.'); return x; };

/* Used by Claude's tool and by the teacher's page. */
export async function saveRule(env, req, st, a) {
    if (!/^[a-z][a-z0-9-]{1,30}$/.test(a.id)) throw new Fault(400, 'Use a short id with small letters.'); const list = [...await rulesOf(st, await brief(env, req))], i = list.findIndex(r => r.id === a.id), rule = String(a.rule || '').trim().slice(0, 600);
    if (!rule) { if (i < 0) throw new Fault(404, 'That rule was not found.'); list.splice(i, 1); } else { const r = { id: a.id, for: ['plan', 'write', 'both', 'pictures'].includes(a.for) ? a.for : (list[i] || { for: 'write' }).for, rule, why: String(a.why || '').slice(0, 300) }; if (i < 0) list.push(r); else list[i] = r; }
    if (list.length > 40) throw new Fault(409, 'There are already 40 rules. Join or remove some first.'); await st.set('rules', { list }); return { saved: true, rules: list.length }; }
/* What the teacher's page shows about the next chapter. */
export async function nextJob(env, req, st) {
  const B = await brief(env, req), d = await st.get(`draft/${B.chapter}`);
  return { chapter: B.chapter, rules: await rulesOf(st, B), new_words_to_choose: B.new_words_to_choose, syllabus: B.syllabus, write_prompt: B.write_prompt, usage: (await st.get('usage')) || { requests: 0, tokens: 0 },
    draft: d && { title: d.plan.title?.en || '', scenes: d.plan.scenes.length, written: Object.keys(d.scenes).length } };
}

const TOOLS = [
  tool('next_chapter', 'Start here. Everything the next chapter must agree with: the story so far, who knows what, open questions, the weak words that must come back, the new words to choose from, and the shape of a plan. You choose the plot; the teacher left that to you.', {}, [], async (env, req, st) => { const B = await brief(env, req), fix = await corrections(st); return fill(B.plan_prompt, { idea: '(you choose it)', new_words: B.new_words.map(w => { const zh = meaning(B.partners[w] || '', w, fix); return zh ? `${w} (${zh})` : w; }).join(', '), rules: forWhom(await rulesOf(st, B), 'plan') }); }, true),
  tool('word_strength', 'The strength of every taught word from 0 to 100, weakest first, counted by code from the text.', {}, [], async (env, req) => { const B = await brief(env, req), r = await env.ASSETS.fetch(new Request(new URL(`/chapters/ch${String(B.chapter - 1).padStart(2, '0')}.report.json`, req.url))), d = await r.json(); return { goes_into_next_chapter: d.boost, words: d.scores }; }, true),
  tool('word_corrections', 'The teacher’s corrections of the word lists, made in the Word bank. next_chapter and write_scene use them already. Before you work on the files, save this text as data/corrections.csv and run `python -m mnle.pairs`, then `python -m mnle.build`.', {}, [], async (env, req, st) => asFile(await corrections(st)), true),
  tool('read_chapter', 'Read a finished chapter, for example ch02, in English and Mandarin.', { chapter: S }, ['chapter'], async (env, req, st, a) => { const c = /^ch\d{2}$/.test(a.chapter) && await chapter(env, req, a.chapter); if (!c) throw new Fault(404, 'That chapter was not found.'); return { title: c.title, lines: c.lines.map(l => `${l.id}|${l.who} (${l.kind})|${l.en}|${l.zh}`) }; }, true),
  tool('read_rules', 'Read the rules that Gemini gets with every job, and the reason for each.', {}, [], async (env, req, st) => rulesOf(st, await brief(env, req)), true),
  tool('save_rule', 'Teach Gemini: add a rule, or change one by its id. Do this when a mistake comes back. for: plan, write, both or pictures (the picture script, which Gemini does not write). Leave rule empty to remove it.', { id: S, for: { type: 'string', enum: ['plan', 'write', 'both', 'pictures'] }, rule: S, why: S }, ['id'], saveRule),
  tool('save_plan', 'Save your plan of the next chapter, in the shape that next_chapter shows. Code checks it against the story and refuses it when it breaks a fact. A new plan replaces the old one and its scenes.', { plan: O }, ['plan'], async (env, req, st, a) => {
    const B = await brief(env, req), plan = a.plan; let bad; try { bad = planFaults(plan, B); } catch { throw new Fault(400, 'The plan has the wrong shape. Read next_chapter.'); } if (bad.length) throw new Fault(400, 'Not saved:\n' + bad.join('\n'));
    placeWords(plan, B); await st.set(`draft/${B.chapter}`, { plan: { chapter: B.chapter, idea: 'Chosen by Claude', next_ideas: [], ...plan }, scenes: {} }); return { saved: true, words: Object.fromEntries(plan.scenes.map(x => [x.id, x.words])) }; }),
  tool('write_scene', 'Have Gemini write one scene of the saved plan with the teacher’s key. Write the scenes in order. Read the answer as an editor: facts, reasons, voices and Mandarin. Then call it again with notes, or repair lines yourself with correct_scene. If a call takes too long it may still have finished: use read_draft before you repeat it.', { scene: S, notes: L }, ['scene'], async (env, req, st, a) => {
    const B = await brief(env, req), d = await draftOf(st, B), x = sceneOf(d, a.scene), i = d.plan.scenes.indexOf(x), old = d.scenes[x.id]; if (i && !d.scenes[d.plan.scenes[i - 1].id]) throw new Fault(409, 'Write the scene before this one first.');
    let prompt = scenePrompt(x, d, B, forWhom(await rulesOf(st, B), 'write'), await corrections(st)); if (old && a.notes?.length) prompt += `\n\nThis is your earlier version:\n${old.lines.join('\n')}\n\nThe editor read it. Keep what is good and change this:\n${a.notes.map(n => `- ${n}`).join('\n')}\nSend the whole scene again as JSON.`;
    let lines; try { lines = JSON.parse(await askGemini(env, st, prompt)).lines.map(String); } catch (e) { if (e instanceof Fault) throw e; throw new Fault(502, 'Gemini’s answer was not readable. Try again.'); }
    const s = { lines, faults: lineFaults(lines, x, joined(B, d.plan)) }, now = await draftOf(st, B); now.scenes[x.id] = s; await st.set(`draft/${B.chapter}`, now); return s; }),
  tool('correct_scene', 'Repair lines of a scene yourself. fixes: line (the number, from 1) and text as speaker|English|Mandarin with the [group]1 marks. An empty text removes the line. The numbers are those before the repair.', { scene: S, fixes: { type: 'array', items: { type: 'object', properties: { line: { type: 'number' }, text: S }, required: ['line', 'text'] } } }, ['scene', 'fixes'], async (env, req, st, a) => {
    const B = await brief(env, req), d = await draftOf(st, B), x = sceneOf(d, a.scene), s = d.scenes[x.id]; if (!s) throw new Fault(409, 'This scene is not written yet.'); const lines = [...s.lines];
    for (const f of a.fixes) { if (!(f.line >= 1 && f.line <= lines.length)) throw new Fault(400, `There is no line ${f.line}.`); lines[f.line - 1] = String(f.text).trim(); }
    s.lines = lines.filter(Boolean); s.faults = lineFaults(s.lines, x, joined(B, d.plan)); await st.set(`draft/${B.chapter}`, d); return s; }),
  tool('read_draft', 'Read the plan and all written scenes of the next chapter. text is ready for the file that `accept` reads.', {}, [], async (env, req, st) => { const B = await brief(env, req), d = await draftOf(st, B); return { ...d, text: d.plan.scenes.filter(x => d.scenes[x.id]).map(x => [`== ${x.id}`, ...d.scenes[x.id].lines.map((l, i) => `${String((i + 1) * 10).padStart(3, '0')}|${l}`)].join('\n')).join('\n') }; }, true),
  tool('usage', 'How many requests and tokens this app has used on the teacher’s key.', {}, [], async (env, req, st) => (await st.get('usage')) || { requests: 0, tokens: 0 }, true)
];
const ABOUT = 'The story engine of a Malaysian English teacher. You direct and Gemini writes: read next_chapter, choose a plot, save_plan, then write_scene for each scene. Read every scene critically, send notes or correct it, and turn a repeated mistake into a rule with save_rule. The teacher has left the choice of plots to you. Approving a chapter for pupils stays with the teacher. write_scene uses the teacher’s credit. Never use pupils’ names.';
export async function mcp(req, env, st, token) {
  const m = await st.get('meta/mcp'); if (!m || token.length < 40 || await sha(token) !== m.hash) throw new Fault(404, 'Not found.');
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const out = (id, result, error) => Response.json({ jsonrpc: '2.0', id, ...(error ? { error } : { result }) }, { headers: { 'cache-control': 'no-store' } });
  const text = await req.text(); if (text.length > 200000) throw new Fault(413, 'This is too large.'); let q; try { q = JSON.parse(text); } catch { return out(null, null, { code: -32700, message: 'Not readable' }); }
  if (!q || Array.isArray(q) || typeof q.method !== 'string') return out(null, null, { code: -32600, message: 'Send one request at a time' }); if (q.id === undefined) return new Response(null, { status: 202 });
  if (q.method === 'initialize') return out(q.id, { protocolVersion: q.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'Rosetta of Modern', version: '0.1.0' }, instructions: ABOUT });
  if (q.method === 'ping') return out(q.id, {}); if (q.method === 'tools/list') return out(q.id, { tools: TOOLS.map(({ run, ...t }) => t) });
  if (q.method !== 'tools/call') return out(q.id, null, { code: -32601, message: 'Not supported' });
  const t = TOOLS.find(x => x.name === q.params?.name); if (!t) return out(q.id, null, { code: -32602, message: 'Unknown tool' });
  try { const r = await t.run(env, req, st, q.params.arguments || {}); return out(q.id, { content: [{ type: 'text', text: typeof r === 'string' ? r : JSON.stringify(r) }] }); }
  catch (e) { if (!(e instanceof Fault)) console.error(e); return out(q.id, { content: [{ type: 'text', text: e instanceof Fault ? e.message : 'The app had a problem.' }], isError: true }); }
}
