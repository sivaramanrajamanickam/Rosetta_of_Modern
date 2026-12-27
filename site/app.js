/* The reader and the teacher's desk. All text from chapters is shown with textContent, never as markup. */
{
const $ = id => document.getElementById(id), root = document.documentElement, main = $('main');
const PREVIEW = globalThis.PREVIEW || null; // set in the single-file preview: no server, no teacher's desk
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem('rm.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rm.' + k, JSON.stringify(v)); } catch { /* reading still works */ } } };
const api = async (path, method = 'GET', data) => {
  if (PREVIEW) { if (method === 'GET' && path in PREVIEW.answers) return PREVIEW.answers[path]; throw new Error('This is a preview. You can change this in the app itself.'); }
  const r = await fetch(path, { method, headers: data ? { 'content-type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'The server did not answer. Try again.'); return d;
};
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 5V4L8 9zM16 8.5v7a4 4 0 0 0 0-7z"/></svg>';
let chapter = null, teacher = !!PREVIEW, library = PREVIEW && PREVIEW.library;

/* ---------- voice: the device's own, until recorded audio with real timings exists ---------- */
/* The word lights up only when the device itself reports which word it is saying. Nothing is guessed. */
const clean = () => { document.querySelectorAll('.line.on,.actor.talk').forEach(n => n.classList.remove('on', 'talk')); };
const voice = lang => speechSynthesis.getVoices().find(x => x.lang.replace('_', '-') === lang) || speechSynthesis.getVoices().find(x => x.lang.slice(0, 2) === lang.slice(0, 2) && !/HK|TW/.test(x.lang));
let turn = 0;
/* about how long a person needs to read a line: used only when the device cannot speak it */
const readTime = parts => 900 + parts.reduce((n, [t, lang]) => n + (lang === 'zh-CN' ? Array.from(t).length * 230 : t.split(/\s+/).length * 380), 0);
function say(parts, box, line, done) {
  const mine = ++turn; clean(); if (box) { box.classList.add('on'); if (line.kind === 'speech') box.closest('.panel').querySelector(`.art [data-a="${line.who}"]`)?.classList.add('talk'); }
  const silent = () => { if (mine !== turn) return; if (box) hint('This device has no voice for this. The pictures move on by themselves.'); if (done) setTimeout(() => { if (mine === turn) { turn++; clean(); done(); } }, readTime(parts)); else clean(); };
  if (!('speechSynthesis' in globalThis)) return void silent();
  speechSynthesis.cancel(); let heard = false; setTimeout(() => { if (mine === turn && !heard) { speechSynthesis.cancel(); silent(); } }, 5000);
  const v = line && (BQ.PEOPLE[line.who] || {}).voice || {}, slow = opts.slow ? .75 : 1; let left = parts.length;
  if (speechSynthesis.getVoices().length && parts.some(p => p[1] === 'zh-CN') && !voice('zh-CN')) hint('This device has no Mandarin voice. Add Chinese in its text-to-speech settings.');
  const end = () => { if (mine !== turn || --left) return; clean(); if (line) unlight(); if (done) done(); };
  for (const [text, lang] of parts) {
    const u = new SpeechSynthesisUtterance(text), k = lang === 'zh-CN' ? 'zh' : 'en'; u.lang = lang; u.rate = .88 * slow; u.pitch = line && line.kind !== 'narration' ? v.pitch || 1 : 1; const x = voice(lang); if (x) u.voice = x;
    if (line) u.onboundary = e => { if (mine !== turn || e.name === 'sentence') return; const at = Array.from(text.slice(0, e.charIndex)).length, g = line.groups.find(g => g[k].some(([a, b]) => at >= a && at < b)); unlight(); if (g) box.querySelectorAll(`[data-g="${g.id}"]`).forEach(n => n.classList.add('hit')); };
    u.onstart = () => { heard = true; }; u.onend = () => { heard = true; end(); }; u.onerror = () => { if (mine === turn && !heard) { heard = true; silent(); } else if (heard) end(); }; speechSynthesis.speak(u);
  }
}
const spoken = line => root.classList.contains('no-zh') || root.classList.contains('test') ? [[line.en, 'en-GB']] : [[line.en, 'en-GB'], [line.zh, 'zh-CN']];
const unlight = () => document.querySelectorAll('.g.hit').forEach(n => n.classList.remove('hit'));
const hint = t => $('phrase').replaceChildren(el('i', { textContent: t }));
let playing = false, awake = null; const label = (sign, t) => $('play').replaceChildren(sign, el('span', { textContent: t }));
const one = () => opts.slides || opts.class; // one picture at a time
function stop() { playing = false; turn++; globalThis.speechSynthesis?.cancel(); clean(); document.querySelectorAll('.line.later').forEach(n => n.classList.remove('later')); label('▶', ' Play'); awake?.then(w => w?.release()); awake = null; }
/* Plays from line i: each line is read aloud, its bubble pops in, and the next picture follows by itself. */
function readOn(i) {
  const line = chapter && chapter.lines[i]; if (!line) { stop(); if (chapter && one()) show(document.querySelector('.fin')); return; }
  playing = true; label('❚❚', ' Pause'); awake ??= navigator.wakeLock?.request('screen').catch(() => null);
  const box = $(line.id), panel = box.closest('.panel'), fresh = one() && !panel.classList.contains('now');
  if (one()) {
    if (fresh) show(panel); if (plans.get(panel).turns.length > 1) toLine(panel, box);
    let after = false; for (const n of panel.querySelectorAll('.line:not(.away)')) { n.classList.toggle('later', after); if (n === box) after = true; }
    panel.scrollTo({ top: Math.max(0, box.offsetTop - 14), behavior: 'smooth' });
  } else box.scrollIntoView({ block: 'center' });
  mem.set('at', { chapter: chapter.id, line: line.id }); const mine = turn;
  setTimeout(() => { if (playing && mine === turn) say(spoken(line), box, line, () => { const t = turn; setTimeout(() => { if (playing && t === turn) readOn(i + 1); }, 350); }); }, fresh ? 500 : 0);
}
const inView = () => { if (one()) return document.querySelector('.panel.now .line:not(.away)'); return [...document.querySelectorAll('.line')].find(n => n.getBoundingClientRect().top > 60); };
const lineNo = id => Math.max(0, chapter.lines.findIndex(l => l.id === id));
/* Where Play starts: the line last read in this picture, or its first line; from the title or the end, the beginning. */
function playHere() { if (playing) return stop(); const n = inView(), at = mem.get('at'), same = n && at && n.closest('.panel').querySelector('#' + CSS.escape(at.line)); readOn(n ? lineNo(same ? at.line : n.id) : 0); }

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
  unlight();
  const box = $(line.id), g = line.groups.find(x => x.id === id); if (!g) return;
  box.querySelectorAll(`[data-g="${id}"]`).forEach(n => n.classList.add('hit'));
  const inside = w => w.spans.some(([a, b]) => g.en.some(([x, y]) => a < y && b > x)), hidden = root.classList.contains('test') && !box.querySelector('.zh').classList.contains('seen');
  const both = el('button', { type: 'button', textContent: 'Listen' }); both.onclick = () => say(hidden ? [[part(line, g, 'en'), 'en-GB']] : [[part(line, g, 'en'), 'en-GB'], [part(line, g, 'zh'), 'zh-CN']]);
  $('phrase').replaceChildren(el('b', { textContent: part(line, g, 'en') }), ...(hidden ? [el('i', { textContent: 'Say the meaning, then tap the Mandarin to check.' })] : [el('span', { lang: 'zh-Hans', textContent: part(line, g, 'zh') }), el('i', { textContent: pinyinOf(line, g) }),
    ...line.words.filter(inside).map(w => el('span', { className: 'key', textContent: `Key word: ${w.word} ${w.zh.replace('…', '')}` }))]), both);
  mem.set('at', { chapter: chapter.id, line: line.id }); wake();
}

function drawLine(line) {
  const who = chapter.cast[line.who], box = el('div', { className: `line ${line.kind}`, id: line.id });
  const zh = text(line, 'zh'), btn = el('button', { type: 'button', className: 'say', innerHTML: PLAY }); btn.setAttribute('aria-label', 'Listen to this line');
  btn.onclick = () => { stop(); say(spoken(line), box, line); mem.set('at', { chapter: chapter.id, line: line.id }); };
  box.append(el('div', { className: 'both' }, line.kind === 'speech' ? el('div', { className: 'who' }, who.name, ' ', el('span', { lang: 'zh-Hans', textContent: who.zh })) : null, text(line, 'en'), zh), btn);
  box.addEventListener('click', e => { if (e.target.closest('.zh')) zh.classList.add('seen'); const g = e.target.closest('.g'); if (g) pick(line, +g.dataset.g); });
  box.addEventListener('keydown', e => { const g = e.target.closest?.('.g'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(line, +g.dataset.g); } });
  return box;
}

/* ---------- comic panels: drawn when they come near the screen, and again when their size changes ---------- */
const plans = new WeakMap();
function paint(box) {
  const p = plans.get(box); if (!p || !box.clientWidth || root.classList.contains('text')) return;
  const w = box.clientWidth, h = Math.max(box.clientHeight, box.scrollHeight), words = box.firstChild.nextSibling, free = Math.min(h - 120, words.offsetHeight + 8), live = one(), key = [w, h, free, live, p.at].join(); if (p.key === key) return; p.key = key;
  const d = COMIC.draw(p, w, h, free), img = box.firstChild; box.querySelector('.art')?.remove();
  if (live) { img.removeAttribute('src'); box.append(moving(d, p, w, h, free)); } else { img.src = d.src; img.style.height = h + 'px'; }
  const pad = parseFloat(getComputedStyle(words).paddingLeft);
  words.querySelectorAll('.line').forEach((n, i) => { const x = d.heads[p.lines[i].who]; if (p.lines[i].kind === 'narration' || !n.offsetWidth) return; const wide = n.offsetWidth, room = words.clientWidth - 2 * pad - wide, mid = x == null ? w / 2 : x, left = Math.max(0, Math.min(room, mid - pad - wide / 2)); n.style.position = 'relative'; n.style.left = left + 'px'; n.style.setProperty('--tail', Math.max(30, Math.min(wide - 34, mid - pad - left)) + 'px'); });
}
/* In the slide view the drawing itself is on the page, so the people can blink, breathe and talk while the camera moves in slowly. */
function moving(d, p, w, h, free) {
  const pic = new DOMParser().parseFromString(d.svg.replaceAll('style="display:none"', 'display="none"').replace(/style="filter:([^"]*)"/g, 'filter="$1"'), 'image/svg+xml').documentElement;
  const x = d.heads[p.lines[p.turns?.[p.at]?.at(-1) ?? p.lines.length - 1].who]; pic.style.transformOrigin = `${x == null ? w / 2 : x}px ${free}px`; pic.classList.add('cam');
  const art = el('div', { className: 'art' }, document.importNode(pic, true)); art.style.height = h + 'px'; art.setAttribute('aria-hidden', 'true'); return art;
}
const sizes = new ResizeObserver(all => { for (const e of all) if (plans.get(e.target).near) paint(e.target); });
const near = new IntersectionObserver(all => { for (const e of all) { const p = plans.get(e.target); p.near = e.isIntersecting; if (p.near) paint(e.target); else if (p.key) { p.key = ''; e.target.firstChild.removeAttribute('src'); e.target.querySelector('.art')?.remove(); } } }, { rootMargin: '900px 0px' });
function drawPanel(p, alt) {
  const box = el('div', { className: `panel ${p.full ? 'full' : p.span || ''}` }), img = el('img', { alt });
  box.append(img, el('div', { className: 'words' }, ...p.lines.map(drawLine)), el('div', { className: 'room' })); plans.set(box, p); near.observe(box); sizes.observe(box); sizes.observe(box.children[1]); plans.set(box.children[1], { near: false }); return box;
}
const all = () => [...document.querySelectorAll('.panel')];
/* One picture fills the window and never scrolls. The words get a little smaller when they need the room.
   If that is not enough, the picture stays and its lines come one group after the other ("turns"). */
const SMALLER = [1, .94, .88, .82], SMALLEST = [.76, .7, .64, .58, .52];
function fit(box) {
  const p = plans.get(box), words = box.children[1], lines = [...words.children], H = box.clientHeight; if (!H) return;
  const now = lines.find(n => n.classList.contains('on')) || lines.find(n => !n.classList.contains('away')) || lines[0], css = getComputedStyle(words), gap = parseFloat(css.rowGap), space = H - Math.max(90, H * .3) - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
  lines.forEach(n => n.classList.remove('away')); let high;
  const at = k => { box.style.setProperty('--fit', k); high = lines.map(n => n.offsetHeight); }, whole = () => high.reduce((a, b) => a + b + gap, -gap) <= space, each = () => Math.max(...high) <= space;
  if (!SMALLER.some(k => { at(k); return whole(); })) [...SMALLER, ...SMALLEST].some(k => { at(k); return each(); });
  p.turns = [[]]; let used = 0;
  high.forEach((h, i) => { if (used && used + h > space) { p.turns.push([]); used = 0; } p.turns.at(-1).push(i); used += h + gap; });
  p.at = Math.max(0, p.turns.findIndex(t => t.includes(lines.indexOf(now)))); lines.forEach((n, i) => n.classList.toggle('away', !p.turns[p.at].includes(i)));
}
/* the turn of a picture that holds this line */
function toLine(box, line) {
  const p = plans.get(box), lines = [...box.children[1].children], at = p.turns.findIndex(t => t.includes(lines.indexOf(line))); if (at === p.at) return;
  p.at = at; lines.forEach((n, i) => n.classList.toggle('away', !p.turns[at].includes(i))); paint(box);
}
const refit = () => { const box = one() && document.querySelector('.panel.now'); if (box) { fit(box); paint(box); } };
/* The slide view shows one leaf at a time: the title, each picture, then the end. */
const leaves = () => [...document.querySelectorAll('.title,.panel,.fin')];
function show(box, back = false) {
  if (!box) return; const list = leaves(), i = list.indexOf(box), pics = all(), n = pics.indexOf(box);
  document.querySelectorAll('.now').forEach(x => { x.classList.remove('now', 'back'); if (plans.has(x)) { plans.get(x).key = ''; x.querySelector('.art')?.remove(); } });
  box.classList.add('now'); box.classList.toggle('back', back); root.classList.toggle('going', n >= 0); $('strip').hidden = n < 0; hint(n < 0 ? 'Press Play, or turn the pages with the arrows.' : 'Tap a coloured word.'); room();
  $('back').disabled = !i; $('next').disabled = i === list.length - 1; $('tools').hidden = true; $('t-more').setAttribute('aria-expanded', 'false'); if (n < 0) return scrollTo({ top: 0, behavior: 'instant' });
  box.scrollTop = 0; box.querySelectorAll('.line').forEach(x => x.classList.remove('away')); fit(box); if (back) toLine(box, box.querySelector('.words').lastChild); paint(box); const first = box.querySelector('.line').id, line = chapter.lines.find(l => l.id === first), part = chapter.scenes.findIndex(s => s.id === line.scene);
  $('where').textContent = `Part ${part + 1}: ${chapter.scenes[part].title.en}`; $('count').textContent = `${n + 1} / ${pics.length}`; $('far').value = (n + 1) / pics.length; mem.set('at', { chapter: chapter.id, line: first });
}
function step(d) {
  const box = document.querySelector('.panel.now'), p = box && plans.get(box), more = p && p.turns[p.at + d]; // first the other lines of this picture
  if (more) { const go = playing, n = box.children[1].children[more[0]]; stop(); toLine(box, n); mem.set('at', { chapter: chapter.id, line: n.id }); $('back').disabled = false; if (go) readOn(lineNo(n.id)); return; }
  const on = playing, list = leaves(), to = list[list.findIndex(x => x.classList.contains('now')) + d]; if (!to) return; stop();
  if (on && to.classList.contains('panel')) { const l = to.querySelector('.line').id; show(to, d < 0); readOn(lineNo(l)); } else show(to, d < 0);
}
const room = () => root.style.setProperty('--bar', (root.classList.contains('full') ? 0 : $('bar').offsetHeight + $('strip').offsetHeight) + 'px');
{ const see = new ResizeObserver(() => { room(); refit(); }); see.observe($('bar')); see.observe($('strip')); addEventListener('resize', refit); document.fonts?.addEventListener('loadingdone', refit); }
/* Full screen: the picture takes everything. The controls go away by themselves and come back with the mouse, a tap in the middle or a key. */
let sleep = 0;
function wake() { root.classList.remove('quiet'); clearTimeout(sleep); if (root.classList.contains('full')) sleep = setTimeout(() => { if ($('tools').hidden && !document.querySelector('.bar :focus-visible')) root.classList.add('quiet'); else wake(); }, 2600); }
function setFull(on) {
  root.classList.toggle('full', on); $('t-full').setAttribute('aria-pressed', String(on)); if (on) root.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen(); wake(); room(); refit();
}
$('t-full').onclick = () => { $('t-full').blur(); setFull(!root.classList.contains('full')); };
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && root.classList.contains('full')) setFull(false); });
let mouse = ''; addEventListener('pointermove', e => { const xy = e.clientX + ',' + e.clientY; if (e.pointerType === 'mouse' && xy !== mouse) { mouse = xy; wake(); } }); addEventListener('focusin', wake); $('bar').addEventListener('pointerdown', wake);
/* turns the slide view on or off for the chapter that is open */
function frame() { const on = !!chapter && one(); root.classList.toggle('slides', on); if (!on) { if (root.classList.contains('full')) setFull(false); root.classList.remove('going'); $('strip').hidden = true; document.querySelectorAll('.now').forEach(x => { x.classList.remove('now'); if (plans.has(x)) { plans.get(x).key = ''; x.querySelector('.art')?.remove(); } }); } room(); }
function turnOn(k, on) { // the slide view or the class screen, from the place that is being read
  const at = document.querySelector('.title.now,.fin.now') || (scrollY < 60 && !one() ? document.querySelector('.title') : inView()?.closest('.panel')); stop(); opts[k] = on; apply(); frame();
  if (one()) show(at || leaves()[0]); else (at || leaves()[0]).scrollIntoView({ block: at?.classList.contains('panel') ? 'center' : 'start', behavior: 'instant' });
}

async function openChapter(id) {
  stop(); chapter = PREVIEW ? PREVIEW.chapters[id] : await api(`chapters/${id}.json`);
  const head = el('div', {}, el('h1', { textContent: chapter.title.en }, el('span', { lang: 'zh-Hans', textContent: chapter.title.zh })), el('p', { textContent: `Chapter ${chapter.no}, in ${chapter.scenes.length} parts. Words with the same colour mean the same. Tap one to see and hear it.` }));
  const play = el('button', { type: 'button', className: 'go play', id: 'playall', textContent: '▶ Play the comic' }); play.onclick = () => { if (!one()) turnOn('slides', true); stop(); readOn(0); };
  const view = (name, on) => { const b = el('button', { type: 'button', className: on ? 'v-slides' : 'v-scroll', textContent: name }); b.setAttribute('aria-pressed', String(opts.slides === on)); b.onclick = () => { if (opts.slides !== on) turnOn('slides', on); }; return b; };
  const pic = el('img', { className: 'titlepic', alt: '', src: thumb(library.chapters.find(c => c.id === id) || {}, 900, 560) });
  head.append(el('div', { className: 'row' }, play, el('span', { className: 'views', role: 'group', ariaLabel: 'How to read' }, view('Slides', true), view('Scroll', false))));
  const jumps = el('nav', { className: 'jumps' }); jumps.setAttribute('aria-label', 'Parts');
  const saved = mem.get('at'); if (saved && saved.chapter === chapter.id && chapter.lines.some(l => l.id === saved.line)) jumps.append(el('a', { className: 'btn go', href: '#' + saved.line, textContent: 'Continue reading' }));
  chapter.scenes.forEach((s, i) => jumps.append(el('a', { className: 'btn', href: `#${chapter.id}-${s.id}`, textContent: `${i + 1}. ${s.title.en}` }))); head.append(jumps); jumps.addEventListener('click', e => { const a = e.target.closest('a'), n = a && $(a.getAttribute('href').slice(1)); if (n && one()) { e.preventDefault(); show(n.closest('.panel') || n.querySelector('.panel')); } });
  const list = library.chapters, at = list.findIndex(c => c.id === id), others = el('nav', { className: 'jumps chapters' }); others.setAttribute('aria-label', 'Chapters');
  for (const [c, label] of [[list[at - 1], 'Back to'], [list[at + 1], 'Next,']]) if (c) others.append(el('a', { className: 'btn' + (label === 'Next,' ? ' go' : ''), href: '#' + c.id, textContent: `${label} Chapter ${c.no}: ${c.title.en}` }));
  const again = el('button', { type: 'button', textContent: 'Play it again' }); again.onclick = () => $('playall').click(); others.prepend(el('a', { className: 'btn go', href: '#practise-' + id, textContent: 'Practise this chapter' })); others.append(again, el('a', { className: 'btn', href: '#home', textContent: 'All chapters' }));
  const fin = el('section', { className: 'fin' }, el('h2', { textContent: `The end of Chapter ${chapter.no}` }), others);
  const scenes = chapter.scenes.map((s, i) => {
    const lines = chapter.lines.filter(l => l.scene === s.id), hear = el('button', { type: 'button', textContent: 'Read this part to me' }); hear.onclick = () => readOn(chapter.lines.indexOf(lines[0]));
    return el('section', { className: 'scene', id: `${chapter.id}-${s.id}` }, el('header', {}, el('h2', {}, `Part ${i + 1}: ${s.title.en}`, el('span', { lang: 'zh-Hans', textContent: s.title.zh })), el('p', { textContent: `${s.place}, ${s.time}` }), hear), el('div', { className: 'page' }, ...COMIC.panels(s, lines).map((p, n) => drawPanel(p, n ? '' : s.alt))));
  });
  main.replaceChildren(el('div', { className: 'reader' }, el('div', { className: 'title' }, head, pic), ...scenes, fin)); $('bar').hidden = false; hint('Tap a coloured word.'); ribbon(); frame(); if (one()) show(leaves()[0]);
}
/* The teacher reads exactly what a pupil will see, with one extra strip on top. */
function ribbon() {
  const r = $('ribbon'), c = chapter && library.chapters.find(x => x.id === chapter.id); r.hidden = !teacher || !c; if (r.hidden) return;
  const yes = el('button', { type: 'button', textContent: c.approved ? 'Take it back from pupils' : 'Approve for pupils' });
  yes.onclick = async () => { try { await api('/api/approve', 'POST', { id: c.id, version: chapter.version, on: !c.approved }); library = await api('/api/library'); ribbon(); } catch (e) { r.replaceChildren(e.message); } };
  r.replaceChildren(c.approved ? 'Pupils can read this chapter. This is what they see.' : 'Draft. Only you can see it. Pupils will see exactly this.', yes, el('a', { className: 'btn', href: '#teacher', textContent: 'Teacher’s desk' }));
}

/* ---------- home ---------- */
const crowd = (...c) => c.map(([id, x, pose, expr, flip]) => ({ id, x, pose, expr, flip: !!flip }));
const COVER = [
  [{ place: 'room9', light: 'morning', cast: crowd(['kavi', 330, 'hips', 'think'], ['jun', 650, 'hold', 'surprised'], ['mei', 960, 'point', 'happy', 1], ['aiman', 1270, 'cheer', 'laugh', 1]), things: [] }, 900, 480, 'wide'],
  [{ place: 'keyshop', light: 'day', cast: crowd(['jun', 470, 'idle', 'worried'], ['goh', 900, 'think', 'happy', 1]), things: [] }, 560, 260, 'group'], [{}, 380, 260, 'show key']];
/* the fullest picture of a chapter stands for it */
const best = scenes => scenes.flatMap(s => s.beats).reduce((a, b) => b.cast.length * 2 + b.things.length > a.cast.length * 2 + a.things.length ? b : a);
const thumb = (c, w = 640, h = 360) => { const s = PREVIEW?.chapters[c.id]?.scenes || c.scenes; const b = c.cover || (s && best(s)); return b ? COMIC.still(b, w, h, 'wide') : COMIC.still(COVER[0][0], w, h, 'wide'); };
function home() {
  stop(); chapter = null; ribbon(); $('bar').hidden = true; frame(); const list = library.chapters, at = mem.get('at'), now = at && list.find(c => c.id === at.chapter), first = now || list[0];
  const pic = ([beat, w, h, shot], c, alt) => el('div', { className: c }, el('img', { src: COMIC.still(beat, w, h, shot), alt }));
  main.replaceChildren(el('div', { className: 'home' }, el('div', { className: 'cover' },
    el('div', { className: 'name' }, el('h1', { textContent: library.book.en }), el('h2', { lang: 'zh-Hans', textContent: library.book.zh }), el('p', { textContent: first ? 'Four friends, one locked box and a secret from 1987. Read it in English and Mandarin.' : 'Four friends, one locked box and a secret from 1987. Your teacher will open Chapter 1 soon.' }),
      first ? el('div', { className: 'row' }, el('a', { className: 'btn go', href: '#' + (now ? at.line : first.id), textContent: now ? 'Continue reading' : 'Start reading' })) : null),
    pic(COVER[0], 'c1', 'Kavitha, Jun Wei, Mei Ling and Aiman in Room 9'), pic(COVER[1], 'c2', 'Jun Wei looks at an old locksmith in front of a wall of keys'), pic(COVER[2], 'c3', 'An old key with the number 1987')),
    ...[PRACTICE.card()].filter(Boolean),
    ...(list.length ? [el('h2', { className: 'head', textContent: 'Chapters' }), el('div', { className: 'cards' }, ...list.map(c => el('a', { className: 'card', href: '#' + c.id }, el('img', { src: thumb(c), alt: '' }), el('div', {}, el('small', { textContent: `Chapter ${c.no}${teacher && !c.approved ? ', draft' : ''}` }), el('h3', {}, c.title.en, el('span', { lang: 'zh-Hans', textContent: c.title.zh }))))))] : []),
    el('h2', { className: 'head', textContent: 'The people' }), el('div', { className: 'crew' }, ...['jun', 'mei', 'aiman', 'kavi', 'salmah', 'din'].map(k => { const c = BQ.PEOPLE[k]; return el('figure', {}, el('img', { src: COMIC.face(k, { jun: 'worried', aiman: 'laugh', kavi: 'think', din: 'neutral' }[k] || 'happy'), alt: '' }), el('b', { textContent: c.name }), el('span', { lang: 'zh-Hans', textContent: c.zh }), c.role); }))));
}

/* ---------- reading tools ---------- */
const SIZES = [16, 18, 20, 23, 27, 32, 38], ZSIZES = [22, 26, 30, 35, 41, 48, 58], TOGGLES = ['comic', 'zh', 'py', 'colour', 'test', 'slow', 'slides', 'class'];
const opts = Object.assign({ comic: true, zh: true, py: true, colour: true, test: false, slow: false, slides: true, size: 2, zsize: 2 }, mem.get('look', {})); opts.class = false;
function apply() {
  const set = (c, on) => root.classList.toggle(c, on), at = (list, n) => list[Math.min(list.length - 1, n + (opts.class ? 3 : one() && innerWidth > 900 ? 2 : 0))] + 'px';
  set('text', !opts.comic && !one()); set('no-zh', !opts.zh); set('no-py', !opts.py); set('colours', opts.colour); set('test', opts.test); set('class', opts.class); document.querySelectorAll('.v-slides').forEach(n => n.setAttribute('aria-pressed', String(opts.slides))); document.querySelectorAll('.v-scroll').forEach(n => n.setAttribute('aria-pressed', String(!opts.slides)));
  for (const k of TOGGLES) $('t-' + k).setAttribute('aria-pressed', String(opts[k]));
  root.style.setProperty('--size', at(SIZES, opts.size)); root.style.setProperty('--zsize', at(ZSIZES, opts.zsize)); mem.set('look', opts); room();
  requestAnimationFrame(() => { refit(); all().forEach(b => { if (plans.get(b).near) paint(b); }); });
}
for (const k of TOGGLES) $('t-' + k).onclick = () => {
  if (k === 'slides' || k === 'class') {
    $('tools').hidden = true; $('t-more').setAttribute('aria-expanded', 'false'); turnOn(k, !opts[k]);
    if (k === 'class') setFull(opts.class); return;
  }
  const here = one() ? null : inView(); opts[k] = !opts[k]; if (k === 'test') { document.querySelectorAll('.zh.seen').forEach(n => n.classList.remove('seen')); if (opts.test) opts.zh = true; }
  apply(); if (here && k !== 'slow') here.scrollIntoView({ block: 'center', behavior: 'instant' });
};
for (const [id, k, d, list] of [['small', 'size', -1, SIZES], ['big', 'size', 1, SIZES], ['zsmall', 'zsize', -1, ZSIZES], ['zbig', 'zsize', 1, ZSIZES]]) $('t-' + id).onclick = () => { opts[k] = Math.max(0, Math.min(list.length - 1, opts[k] + d)); apply(); };
$('t-more').onclick = () => { const t = $('tools'); t.hidden = !t.hidden; $('t-more').setAttribute('aria-expanded', String(!t.hidden)); room(); };
$('play').onclick = playHere; $('parts').onclick = () => { stop(); show(leaves()[0]); };
$('back').onclick = () => step(-1); $('next').onclick = () => step(1);
/* turning pages: keys, a tap on the picture (left side goes back), or a swipe */
addEventListener('keydown', e => {
  if (!chapter || !one() || e.target.matches('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return; const go = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
  if (go) { e.preventDefault(); step(go); } else if (e.key === ' ' && !e.target.closest('button,a,.g')) { e.preventDefault(); playHere(); } else if (e.key === 'f' || e.key === 'F') setFull(!root.classList.contains('full')); else if (e.key === 'Escape') { if (opts.class) turnOn('class', false); setFull(false); }
});
let from = null, swiped = 0;
main.addEventListener('touchstart', e => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
main.addEventListener('touchend', e => { if (!from || !chapter || !one()) return; const t = e.changedTouches[0], x = t.clientX - from[0], y = t.clientY - from[1]; from = null; if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 2) { swiped = Date.now(); step(x < 0 ? 1 : -1); } }, { passive: true });
main.addEventListener('click', e => { if (!chapter || !one() || Date.now() - swiped < 400 || !root.classList.contains('going') || e.target.closest('.line,button,a') || String(getSelection())) return;
  if (!$('tools').hidden) return void $('t-more').click();
  if (root.classList.contains('full') && matchMedia('(pointer:coarse)').matches && Math.abs(e.clientX / innerWidth - .5) < .17) return void (root.classList.contains('quiet') ? wake() : root.classList.add('quiet'));
  step(e.clientX < innerWidth * .35 ? -1 : 1); });

/* ---------- the teacher's desk ---------- */
const form = (fields, button, run) => {
  const msg = el('p', { className: 'msg' }), f = el('form', {}, ...fields, el('div', { className: 'row' }, el('button', { className: 'go', textContent: button })), msg); msg.setAttribute('role', 'status');
  f.onsubmit = async e => { e.preventDefault(); msg.textContent = 'One moment…'; try { msg.textContent = await run(Object.fromEntries(new FormData(f)), f) || ''; } catch (x) { msg.textContent = x.message; } }; return f;
};
const field = (label, input) => { input.id = 'f-' + input.name; return el('div', {}, el('label', { htmlFor: input.id, textContent: label }), input); };
const section = (title, ...kids) => el('section', {}, el('h2', { textContent: title }), ...kids), para = (t, c = 'lead') => el('p', { className: c, textContent: t });
const chip = w => el('span', {}, w.word || w, ...(w.zh ? [' ', el('span', { lang: 'zh-Hans', textContent: w.zh.split('/')[0] })] : []));

/* Chapters: what pupils will see, the numbers and the lines to look at. */
async function deskChapters(page) {
  library = await api('/api/library');
  if (!library.chapters.length) page.append(para('No chapter is built yet.'));
  for (const c of [...library.chapters].reverse()) {
    const [r, full] = await Promise.all([api(`/chapters/${c.id}.report.json`), api(`/chapters/${c.id}.json`)]), n = r.counts, msg = el('p', { className: 'msg' }), flags = Object.values(r.flags).flat();
    const yes = el('button', { type: 'button', textContent: c.approved ? 'Take it back from pupils' : 'Approve for pupils' }); msg.setAttribute('role', 'status');
    yes.onclick = async () => { try { await api('/api/approve', 'POST', { id: c.id, version: r.version, on: !c.approved }); await desk(); } catch (e) { msg.textContent = e.message; } };
    page.append(el('div', { className: 'chap' }, el('img', { src: thumb({ ...c, scenes: full.scenes }), alt: '' }), el('div', {}, el('span', { className: 'state' + (c.approved ? ' ok' : ''), textContent: c.approved ? 'Pupils can read it' : 'Draft, only you can read it' }), el('h2', {}, `Chapter ${c.no}: ${c.title.en} `, el('span', { lang: 'zh-Hans', textContent: c.title.zh })),
      el('div', { className: 'nums' }, ...[[full.scenes.length, 'parts'], [full.lines.length, 'lines'], [n.running_words, 'English words'], [`${n.targets_appearing} of ${n.targets_due}`, 'target words used'], [flags.length, 'lines to check']].map(([a, b]) => el('div', {}, el('b', { textContent: a }), b))),
      el('div', { className: 'row' }, el('a', { className: 'btn go', href: '#' + c.id, textContent: 'See it as a pupil' }), yes), msg,
      flags.length ? el('details', {}, el('summary', { textContent: 'Lines to check' }), ...flags.map(x => el('a', { className: 'flag', href: '#' + x.split(': ')[0], textContent: x }))) : null)));
  }
  page.append(para('The checks do not replace your reading of the Mandarin and the story.', 'words-note'));
}
/* Words: how the strength is counted and which words the next chapter must bring back. */
async function deskWords(page) {
  const last = library.chapters.at(-1); if (!last) return void page.append(para('No chapter is built yet.')); const [r, n] = await Promise.all([api(`/chapters/${last.id}.report.json`), api('/api/next')]), boost = new Set(r.boost), of = Object.fromEntries(r.scores.map(w => [w.word, w])), strong = r.scores.filter(w => w.strength >= 90).length;
  page.append(section('How the word plan works', para('Every taught word has a strength from 0 to 100, counted by code from the finished text. Being read 6 times gives up to 50 points, appearing in 3 chapters gives up to 30, and being recent gives up to 20. A word fades when it stays away too long.'),
    para('The weakest words go into the next chapter first. New words are added only when there is room. Claude plans the story around this list, and Gemini gets each scene’s words with the rules. After writing, the code counts again.'),
    el('div', { className: 'nums' }, ...[[r.scores.length, 'words taught so far'], [strong, 'strong words, 90 or more'], [r.boost.length, 'weak words come back next'], [n.new_words_to_choose, `new words fit into Chapter ${n.chapter}`], [`${r.list.met} of ${r.list.size}`, 'words of the big list met']].map(([a, b]) => el('div', {}, el('b', { textContent: a }), b)))),
  section(`Must come back in Chapter ${n.chapter}`, el('div', { className: 'chips' }, ...r.boost.map(w => chip(of[w] || w)))),
  section('All taught words', para('Weakest first. Strength says how well the story has practised a word, not what a pupil remembers.'), el('div', { className: 'scroll' }, el('table', { className: 'strength' }, el('thead', {}, el('tr', {}, ...['Word', 'Mandarin', 'Strength', 'Times read', 'Chapters'].map(t => el('th', { textContent: t, scope: 'col' })))),
    el('tbody', {}, ...r.scores.map(w => el('tr', { className: boost.has(w.word) ? 'boost' : '' }, el('td', { textContent: w.word }), el('td', { lang: 'zh-Hans', textContent: w.zh }), el('td', {}, el('meter', { min: 0, max: 100, low: 50, high: 89, optimum: 100, value: w.strength }), ` ${w.strength}`), el('td', { textContent: w.times }), el('td', { textContent: w.chapters }))))))));
}
/* Rules: what Gemini is told with every job. Claude adds to them; the teacher can too. */
async function deskRules(page) {
  const n = await api('/api/next'), WHO = { plan: 'For planning', write: 'For writing', both: 'For planning and writing' }, msg = el('p', { className: 'msg' }); msg.setAttribute('role', 'status');
  const save = async d => { await api('/api/rules', 'POST', d); await desk(); };
  const edit = (r = { id: '', for: 'write', rule: '', why: '' }) => { const pick = el('select', { name: 'for' }, ...Object.entries(WHO).map(([value, textContent]) => el('option', { value, textContent }))); pick.value = r.for;
    return form([field('Rule', el('textarea', { name: 'rule', required: true, maxLength: 600, value: r.rule })), field('Why', el('input', { name: 'why', maxLength: 300, value: r.why })), field('When', pick)], 'Save the rule', d => save({ ...d, id: r.id || 'teacher-' + Date.now().toString(36) })); };
  const add = el('button', { type: 'button', className: 'go', textContent: 'Add a rule' }), place = el('div'); add.onclick = () => { place.replaceChildren(edit()); place.querySelector('textarea').focus(); };
  page.append(section('Rules for Gemini', para('Gemini gets these rules with every scene it writes. When a mistake comes back, Claude turns it into a new rule. You can add or change them too.'), el('div', { className: 'row' }, add), place, msg,
    ...n.rules.map(r => { const box = el('div', { className: 'rule' }), ch = el('button', { type: 'button', textContent: 'Change' }), rm = el('button', { type: 'button', textContent: 'Remove' }); let sure = false;
      ch.onclick = () => box.replaceChildren(edit(r)); rm.onclick = async () => { if (!sure) { sure = true; rm.textContent = 'Remove it?'; return; } try { await save({ id: r.id, rule: '' }); } catch (e) { msg.textContent = e.message; } };
      box.append(el('div', {}, r.rule, el('small', {}, el('b', { textContent: WHO[r.for] }), r.why ? `. ${r.why}` : '')), el('div', { className: 'row' }, ch, rm)); return box; })),
  section('Who does what', para('Claude chooses the plot, plans the scenes, reads what Gemini writes and corrects it. Gemini writes the scenes. Code counts the words and checks names, pinyin, times and facts. You approve a chapter before pupils see it.')),
  section(`What the Bahasa Cina syllabus asks in Form ${n.syllabus.form}`, para(`Themes: ${n.syllabus.themes.zh.join('; ')}. Claude lets each new chapter touch one or two of them.`),
    n.syllabus.sayings.length ? el('details', {}, el('summary', { textContent: `Famous sayings the story can still use (${n.syllabus.sayings.length})` }), el('ul', {}, ...n.syllabus.sayings.map(x => el('li', {}, el('span', { lang: 'zh-Hans', textContent: x.zh }), ` ${x.meaning}`)))) : null,
    el('details', {}, el('summary', { textContent: `Learning standards (${n.syllabus.standards_zh.length})` }), el('ul', {}, ...n.syllabus.standards_zh.map(x => el('li', {}, el('b', { textContent: x.code }), ` ${x.text}. Page ${x.page}. `, x.chapters.length ? `Practised in Chapter${x.chapters.length > 1 ? 's' : ''} ${x.chapters.join(', ')}.` : 'Not practised yet.')))), para(`Source: ${n.syllabus.document_zh}. The English wording is ours.`, 'words-note')),
  section(`Chapter ${n.chapter}`, para(n.draft ? `Planned: ${n.draft.title}. ${n.draft.written} of ${n.draft.scenes} scenes are written.` : 'Not planned yet.'), para(`Used on your key so far: ${n.usage.requests} requests, ${n.usage.tokens.toLocaleString('en')} tokens.`)),
  el('details', {}, el('summary', { textContent: 'The full instructions Gemini gets for a scene' }), el('p', { className: 'lead prompt', textContent: n.write_prompt })));
}
async function deskSettings(page) {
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
  const out = el('button', { type: 'button', textContent: 'Sign out' }); out.onclick = async () => { await api('/api/logout', 'POST', {}); teacher = false; library = await api('/api/library'); location.hash = 'home'; };
  page.append(key, link, el('section', {}, out));
}
const TABS = [['Chapters', deskChapters], ['Words', deskWords], ['Word bank', page => WORDBANK(page, { el, api, para, form, field })], ['Practice', PRACTICE.desk], ['Rules for Gemini', deskRules], ['Settings', deskSettings]]; let tab = 0;
async function desk() {
  stop(); chapter = null; $('ribbon').hidden = true; $('bar').hidden = true; frame();
  if (!teacher) return void main.replaceChildren(el('div', { className: 'desk' }, el('h1', { textContent: 'Teacher sign-in' }), form([field('Password', el('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' }))], 'Sign in', async d => { await api('/api/login', 'POST', d); teacher = true; library = await api('/api/library'); desk(); })));
  const body = el('div'), tabs = el('nav', { className: 'tabs' }); tabs.setAttribute('aria-label', 'Teacher’s desk');
  TABS.forEach(([name], i) => { const b = el('button', { type: 'button', textContent: name }); b.setAttribute('aria-pressed', String(i === tab)); b.onclick = () => { tab = i; desk(); }; tabs.append(b); });
  try { await TABS[tab][1](body); } catch (e) { body.append(para(e.message)); }
  main.replaceChildren(el('div', { className: 'desk' }, el('h1', { textContent: 'Teacher’s desk' }), tabs, body));
}

/* ---------- practice.js uses these ---------- */
globalThis.APP = { el, api, mem, say, text, main, library: () => library };
/* ---------- start ---------- */
async function route() {
  const at = location.hash.slice(1), id = /^ch\d+/.exec(at)?.[0];
  PRACTICE.leave();
  try {
    if (PRACTICE.is(at)) { stop(); chapter = null; ribbon(); $('bar').hidden = true; frame(); main.replaceChildren(el('p', { className: 'wait', textContent: 'One moment…' })); return await PRACTICE.open(at); }
    if (at === 'teacher') { await desk(); return scrollTo({ top: 0, behavior: 'instant' }); }
    if (!id || !library.chapters.some(c => c.id === id)) { home(); return scrollTo({ top: 0, behavior: 'instant' }); }
    if (!chapter || chapter.id !== id) await openChapter(id);
    const n = at === id ? null : $(at); if (one()) show(n?.closest('.panel') || n?.querySelector('.panel') || leaves()[0]); else if (n) n.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: 0, behavior: 'instant' });
  } catch (e) { main.replaceChildren(el('p', { className: 'note', textContent: e.message })); }
}
(async () => {
  apply(); globalThis.speechSynthesis?.getVoices(); $('teacherlink').hidden = false;
  if (!PREVIEW) try { teacher = (await api('/api/me')).teacher; library = await api('/api/library'); } catch (e) { return void main.replaceChildren(el('p', { className: 'note', textContent: e.message })); }
  $('book').textContent = library.book.en; $('bookzh').textContent = library.book.zh; addEventListener('hashchange', route); route();
})();
}
