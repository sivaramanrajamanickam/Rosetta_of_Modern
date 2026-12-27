/* The reader and the teacher's desk. All text from chapters is shown with textContent, never as markup. */
{
const $ = id => document.getElementById(id), root = document.documentElement, main = $('main');
const PREVIEW = globalThis.PREVIEW || null; // set in the single-file preview: no server, no teacher's desk
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem('rm.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rm.' + k, JSON.stringify(v)); } catch { /* reading still works */ } } };
const api = async (path, method = 'GET', data) => {
  const r = await fetch(path, { method, headers: data ? { 'content-type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'The server did not answer. Try again.'); return d;
};
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 5V4L8 9zM16 8.5v7a4 4 0 0 0 0-7z"/></svg>';
let chapter = null, teacher = false, library = PREVIEW && PREVIEW.library;

/* ---------- voice: the device's own, until recorded audio with real timings exists ---------- */
function say(parts, line) {
  if (!('speechSynthesis' in globalThis)) return;
  speechSynthesis.cancel(); document.querySelectorAll('.line.on').forEach(n => n.classList.remove('on'));
  if (line) line.classList.add('on');
  parts.forEach(([text, lang], i) => {
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = lang === 'en-GB' ? .85 : .9;
    const v = speechSynthesis.getVoices().find(x => x.lang.replace('_', '-') === lang); if (v) u.voice = v;
    if (line && i === parts.length - 1) u.onend = () => line.classList.remove('on');
    speechSynthesis.speak(u);
  });
}

/* ---------- one line ---------- */
/* Offsets are code points, so the text is cut as an array of characters, not as a JavaScript string. */
function text(line, lang) {
  const chars = Array.from(line[lang]), cut = (a, b) => chars.slice(a, b).join(''), spans = line.groups.flatMap(g => g[lang].map(([a, b]) => ({ a, b, g }))).sort((x, y) => x.a - y.a);
  const fill = (node, a, b) => {
    let at = a;
    if (lang === 'zh') for (const [s, e, , pinyin] of line.tokens.zh) if (s >= a && e <= b) { if (s > at) node.append(cut(at, s)); node.append(el('ruby', {}, cut(s, e), el('rt', { textContent: pinyin }))); at = e; }
    if (at < b) node.append(cut(at, b));
    return node;
  };
  const box = el('div', { className: lang, lang: lang === 'zh' ? 'zh-Hans' : 'en' }); let at = 0;
  for (const { a, b, g } of spans) {
    fill(box, at, a); const n = fill(el('span', { className: `g k${g.colour}`, tabIndex: lang === 'en' ? 0 : -1 }), a, b); if (lang === 'en') n.setAttribute('role', 'button');
    n.dataset.g = g.id; box.append(n); at = b;
  }
  return fill(box, at, chars.length);
}
const part = (line, g, lang) => { const c = Array.from(line[lang]); return g[lang].map(([a, b]) => c.slice(a, b).join('')).join(lang === 'en' ? ' … ' : '…'); };
const pinyinOf = (line, g) => line.tokens.zh.filter(t => t[2] === g.id).map(t => t[3]).join(' ');

function pick(line, id, node) {
  document.querySelectorAll('.g.hit').forEach(n => n.classList.remove('hit'));
  const box = $(line.id), g = line.groups.find(x => x.id === id); if (!g) return;
  box.querySelectorAll(`[data-g="${id}"]`).forEach(n => n.classList.add('hit'));
  const inside = w => w.spans.some(([a, b]) => g.en.some(([x, y]) => a < y && b > x)), hidden = root.classList.contains('test') && !box.querySelector('.zh').classList.contains('seen');
  const both = el('button', { type: 'button', textContent: 'Listen' }); both.onclick = () => say(hidden ? [[part(line, g, 'en'), 'en-GB']] : [[part(line, g, 'en'), 'en-GB'], [part(line, g, 'zh'), 'zh-CN']]);
  $('phrase').replaceChildren(el('b', { textContent: part(line, g, 'en') }), ...(hidden ? [el('i', { textContent: 'Say the meaning, then tap the Mandarin to check.' })] : [el('span', { lang: 'zh-Hans', textContent: part(line, g, 'zh') }), el('i', { textContent: pinyinOf(line, g) }),
    ...line.words.filter(inside).map(w => el('span', { className: 'key', textContent: `Key word: ${w.word} ${w.zh.replace('…', '')}` }))]), both);
  mem.set('at', { chapter: chapter.id, line: line.id });
}

function drawLine(line, before) {
  const who = chapter.cast[line.who], box = el('div', { className: `line ${line.kind}`, id: line.id });
  if (line.kind === 'speech' && !(before && before.who === line.who && before.kind === 'speech' && before.scene === line.scene)) box.append(el('div', { className: 'who' }, who.name, ' ', el('span', { lang: 'zh-Hans', textContent: who.zh })));
  const zh = text(line, 'zh'), btn = el('button', { type: 'button', className: 'say', innerHTML: PLAY }); btn.setAttribute('aria-label', 'Listen to this line');
  btn.onclick = () => { say(root.classList.contains('no-zh') || root.classList.contains('test') ? [[line.en, 'en-GB']] : [[line.en, 'en-GB'], [line.zh, 'zh-CN']], box); mem.set('at', { chapter: chapter.id, line: line.id }); };
  box.append(el('div', { className: 'pair' }, el('div', { className: 'both' }, text(line, 'en'), zh), btn));
  box.addEventListener('click', e => { if (e.target.closest('.zh')) zh.classList.add('seen'); const g = e.target.closest('.g'); if (g) pick(line, +g.dataset.g); });
  box.addEventListener('keydown', e => { const g = e.target.closest?.('.g'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(line, +g.dataset.g); } });
  return box;
}

async function openChapter(id) {
  chapter = PREVIEW ? PREVIEW.chapters[id] : await api(`chapters/${id}.json`);
  const head = el('div', { className: 'title' }, el('h1', { textContent: chapter.title.en }, el('span', { lang: 'zh-Hans', textContent: chapter.title.zh })), el('p', { textContent: `Chapter ${chapter.no}. Tap any phrase to see it in both languages.` }));
  if (chapter.status === 'draft') head.append(el('div', { className: 'draft', textContent: 'Draft: waiting for the teacher to approve it' }));
  const jumps = el('nav', { className: 'jumps' }); jumps.setAttribute('aria-label', 'Scenes');
  const saved = mem.get('at'); if (saved && saved.chapter === chapter.id && chapter.lines.some(l => l.id === saved.line)) jumps.append(el('a', { href: '#' + saved.line, textContent: 'Continue reading' }));
  chapter.scenes.forEach((s, i) => jumps.append(el('a', { href: `#${chapter.id}-${s.id}`, textContent: `${i + 1}. ${s.title.en}` }))); head.append(jumps);
  const list = library.chapters, at = list.findIndex(c => c.id === id), go = (c, label) => { const b = el('button', { type: 'button', textContent: `${label}: ${c.title.en}` }); b.onclick = async () => { await openChapter(c.id); scrollTo({ top: 0, behavior: 'instant' }); }; return b; };
  const others = () => { const n = el('nav', { className: 'jumps chapters' }); n.setAttribute('aria-label', 'Chapters'); if (list[at - 1]) n.append(go(list[at - 1], `Chapter ${list[at - 1].no}`)); if (list[at + 1]) n.append(go(list[at + 1], `Next, Chapter ${list[at + 1].no}`)); return n.children.length ? [n] : []; };
  head.append(...others());
  const scenes = chapter.scenes.map(s => {
    const box = el('section', { className: 'scene', id: `${chapter.id}-${s.id}` });
    if (s.picture) box.append(el('img', { src: PREVIEW ? PREVIEW.pictures[s.picture.file] : s.picture.file, alt: s.picture.alt, width: 1600, height: 900 }));
    box.append(el('header', {}, el('h2', {}, s.title.en, el('span', { lang: 'zh-Hans', textContent: s.title.zh })), el('p', { textContent: `${s.place}, ${s.time}` })));
    chapter.lines.forEach((l, i) => { if (l.scene === s.id) box.append(drawLine(l, chapter.lines[i - 1])); });
    return box;
  });
  main.replaceChildren(head, ...scenes, ...others()); $('bar').hidden = false; $('phrase').replaceChildren(el('i', { textContent: 'Tap a phrase in the story.' }));
}

/* ---------- reading tools ---------- */
const SIZES = [17, 20, 24, 28, 34, 42], opts = Object.assign({ zh: true, py: true, colour: true, test: false, side: false, class: false, size: 1 }, mem.get('opts', {})); opts.class = false;
function apply() {
  const set = (c, on) => root.classList.toggle(c, on);
  set('no-zh', !opts.zh); set('no-py', !opts.py); set('colours', opts.colour); set('test', opts.test); set('side', opts.side); set('class', opts.class);
  for (const k of ['zh', 'py', 'colour', 'test', 'side', 'class']) $('t-' + k).setAttribute('aria-pressed', String(opts[k]));
  root.style.setProperty('--size', SIZES[Math.min(SIZES.length - 1, opts.size + (opts.class ? 3 : 0))] + 'px'); mem.set('opts', opts);
}
for (const k of ['zh', 'py', 'colour', 'test', 'side', 'class']) $('t-' + k).onclick = () => {
  opts[k] = !opts[k]; if (k === 'test') { document.querySelectorAll('.zh.seen').forEach(n => n.classList.remove('seen')); if (opts.test) opts.zh = true; }
  if (k === 'class') { if (opts.class) root.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen(); } apply();
};
$('t-small').onclick = () => { opts.size = Math.max(0, opts.size - 1); apply(); }; $('t-big').onclick = () => { opts.size = Math.min(SIZES.length - 1, opts.size + 1); apply(); };

/* ---------- the teacher's desk ---------- */
const form = (fields, button, run) => {
  const msg = el('p', { className: 'msg' }), f = el('form', {}, ...fields, el('div', { className: 'row' }, el('button', { className: 'go', textContent: button })), msg); msg.setAttribute('role', 'status');
  f.onsubmit = async e => { e.preventDefault(); msg.textContent = 'One moment…'; try { msg.textContent = await run(Object.fromEntries(new FormData(f)), f) || ''; } catch (x) { msg.textContent = x.message; } }; return f;
};
const field = (label, input) => { input.id = 'f-' + input.name; return el('div', {}, el('label', { htmlFor: input.id, textContent: label }), input); };
/* Every taught word with its strength, weakest first. The marked ones are given to the next chapter. */
function words(r) {
  const boost = new Set(r.boost), table = el('table', { className: 'strength' }, el('thead', {}, el('tr', {}, ...['Word', 'Strength', 'Times read', 'Chapters'].map(t => el('th', { textContent: t, scope: 'col' })))),
    el('tbody', {}, ...r.scores.map(w => el('tr', { className: boost.has(w.word) ? 'boost' : '' }, el('td', {}, w.word, ' ', el('span', { lang: 'zh-Hans', textContent: w.zh.replace('…', '') })), el('td', {}, el('meter', { min: 0, max: 100, value: w.strength }), ` ${w.strength}`), el('td', { textContent: w.times }), el('td', { textContent: w.chapters })))));
  return [el('p', { textContent: `${r.boost.length} weak words go into the plan of the next chapter first. The story has used ${r.list.met} of the ${r.list.size} words on the big list so far.` }),
    el('details', {}, el('summary', { textContent: `Strength of all ${r.scores.length} taught words` }), el('p', { textContent: 'Strength counts how often a word was read, in how many chapters and how recently. It does not say what a pupil remembers.' }), table)];
}
async function desk() {
  $('bar').hidden = true; if (globalThis.speechSynthesis) speechSynthesis.cancel();
  if (!teacher) return void main.replaceChildren(el('div', { className: 'desk' }, el('h1', { textContent: 'Teacher sign-in' }), form([field('Password', el('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' }))], 'Sign in', async d => { await api('/api/login', 'POST', d); teacher = true; library = await api('/api/library'); desk(); })));
  const page = el('div', { className: 'desk' }, el('h1', { textContent: 'Teacher’s desk' }));
  library = await api('/api/library');
  for (const c of library.chapters) {
    const r = await api(`/chapters/${c.id}.report.json`), n = r.counts, msg = el('p', { className: 'msg' }), box = el('section'), flags = Object.entries(r.flags).flatMap(([k, v]) => v.map(x => `${k}: ${x}`));
    const read = el('button', { type: 'button', textContent: 'Read it' }), yes = el('button', { type: 'button', className: c.approved ? '' : 'go', textContent: c.approved ? 'Take it back from pupils' : 'Approve for pupils' });
    read.onclick = async () => { await openChapter(c.id); location.hash = 'read'; };
    yes.onclick = async () => { try { await api('/api/approve', 'POST', { id: c.id, version: r.version, on: !c.approved }); await desk(); } catch (e) { msg.textContent = e.message; } };
    box.append(el('h2', { textContent: `Chapter ${c.no}: ${c.title.en}` }), el('p', { textContent: c.approved ? 'Approved. Pupils can read it.' : 'Draft. Only you can read it.' }),
      el('div', { className: 'nums' }, ...[[n.running_words, 'English words in the text'], [`${n.targets_appearing} of ${n.targets_due}`, 'target words appear'], [n.seen_once.length, 'target words seen only once'], [flags.length, 'lines flagged by the checks']].map(([a, b]) => el('div', {}, el('b', { textContent: a }), b))),
      el('p', { textContent: 'The checks do not replace your reading of the Mandarin and the story. A word that appears is not yet a word that is learned. ' }), ...(c === library.chapters.at(-1) ? words(r) : []), ...flags.map(x => el('p', { textContent: x })), el('div', { className: 'row' }, read, yes), msg);
    page.append(box);
  }
  const key = el('section'), drawKey = p => {
    const pick = el('select', { name: 'name' }, el('option', { value: 'gemini', textContent: 'Gemini' }), el('option', { value: 'claude', textContent: 'Claude API' })); if (p) pick.value = p.name;
    const msg = el('p', { className: 'msg' }), test = el('button', { type: 'button', textContent: 'Test the key' }), off = el('button', { type: 'button', textContent: 'Remove the key' }); msg.setAttribute('role', 'status');
    test.onclick = async () => { msg.textContent = 'Asking…'; try { msg.textContent = (await api('/api/provider/test', 'POST', {})).message; } catch (e) { msg.textContent = e.message; } };
    off.onclick = async () => { try { await api('/api/provider', 'DELETE'); drawKey(null); } catch (e) { msg.textContent = e.message; } };
    key.replaceChildren(el('h2', { textContent: 'AI key' }), el('p', { textContent: p ? `${p.label}, ${p.model}. The key ends in ${p.end}.` : 'No key is saved.' }), ...(p ? [el('div', { className: 'row' }, test, off), msg] : []),
      form([field('Company', pick), field('Key', el('input', { name: 'key', type: 'password', required: true, autocomplete: 'off' }))], p ? 'Replace the key' : 'Save the key', async d => { const r = await api('/api/provider', 'POST', d); drawKey(r.provider); }),
      el('p', { className: 'words', textContent: 'The key is locked with your password and stays on the server. It is never shown again. If you change the password, paste the key once more.' }));
  };
  drawKey((await api('/api/provider')).provider);
  const link = el('section'), drawLink = (on, url) => {
    const msg = el('p', { className: 'msg' }), make = el('button', { type: 'button', className: on ? '' : 'go', textContent: on ? 'Make a new address' : 'Connect Claude' }), off = el('button', { type: 'button', textContent: 'Disconnect Claude' }); msg.setAttribute('role', 'status');
    make.onclick = async () => { try { drawLink(true, (await api('/api/claude', 'POST', {})).url); } catch (e) { msg.textContent = e.message; } };
    off.onclick = async () => { try { await api('/api/claude', 'DELETE'); drawLink(false); } catch (e) { msg.textContent = e.message; } };
    link.replaceChildren(el('h2', { textContent: 'Claude' }), el('p', { textContent: 'Claude can choose the plot, set the rules for Gemini, have scenes written with your key and correct them. Only you can approve a chapter for pupils.' }),
      ...(url ? [el('label', { htmlFor: 'f-mcp', textContent: 'Copy this address now. It is shown once.' }), el('input', { id: 'f-mcp', readOnly: true, value: url, onfocus() { this.select(); } }), el('p', { textContent: 'In Claude, open Settings, Connectors, Add custom connector, and paste it. Keep it private, like a password.' })] : []),
      el('p', { textContent: on ? 'Claude has an address. A new one stops the old one.' : 'Claude is not connected.' }), el('div', { className: 'row' }, make, ...(on ? [off] : [])), msg);
  };
  drawLink((await api('/api/me')).claude);
  const out = el('button', { type: 'button', textContent: 'Sign out' }); out.onclick = async () => { await api('/api/logout', 'POST', {}); teacher = false; library = await api('/api/library'); location.hash = 'read'; route(); };
  page.append(key, link, el('section', {}, out)); main.replaceChildren(page);
}

/* ---------- start ---------- */
async function route() {
  try {
    if (!PREVIEW && location.hash === '#teacher') return await desk();
    if (main.querySelector('.scene')) return;
    const wanted = /^ch\d+/.exec(location.hash.slice(1))?.[0] || mem.get('at', {}).chapter, first = library.chapters.find(c => c.id === wanted) || library.chapters[0]; if (!first) { $('bar').hidden = true; return void main.replaceChildren(el('p', { className: 'note', textContent: 'No chapter is ready yet. Your teacher will open the first one soon.' })); }
    await openChapter(first.id);
    const at = location.hash.slice(1); if (/^ch\d/.test(at)) $(at)?.scrollIntoView();
  } catch (e) { main.replaceChildren(el('p', { className: 'note', textContent: e.message })); }
}
(async () => {
  apply(); globalThis.speechSynthesis?.getVoices();
  if (!PREVIEW) { $('teacherlink').hidden = false; $('teacherlink').onclick = () => { if (location.hash === '#teacher') route(); else location.hash = 'teacher'; }; try { teacher = (await api('/api/me')).teacher; library = await api('/api/library'); $('book').textContent = library.book.en; $('bookzh').textContent = library.book.zh; } catch (e) { return void main.replaceChildren(el('p', { className: 'note', textContent: e.message })); } }
  addEventListener('hashchange', () => { if (location.hash === '#read' && !main.querySelector('.scene')) return route(); if (location.hash === '#teacher' || !main.querySelector('.scene')) route(); }); route();
})();
}
