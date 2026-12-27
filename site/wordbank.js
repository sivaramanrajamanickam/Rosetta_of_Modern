/* The teacher's Word bank: search both lists and correct the pairs. The lists come from mnle/wordbank.py.
   The teacher's corrections are kept by the server and put on top here, so they show at once. */
{
const EN = 0, ZH = 1, PAGE = 30, SHOW = [['all', 'All words'], ['check', 'To check'], ['taught', 'Taught'], ['met', 'In the story, not taught'], ['new', 'Not met yet'], ['mine', 'My corrections']];
const view = { q: '', show: 'all', form: '', side: EN, size: PAGE };
let lists, base, person, settled, changes = [], used = [new Map(), new Map()];
const id = (en, zh) => `${en}|${zh}`, flat = t => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/[\s'’]/g, '').toLowerCase(), num = n => n.toLocaleString('en');
const parts = (side, a, b) => side === EN ? [a, b] : [b, a]; // a word of `side` and its partner, as [English, Mandarin]

function open(d) {
  const en = d.en.map(([word, form, level, source]) => ({ word, form, level, source })), zh = d.zh.map(([word, pinyin, form, hsk, source]) => ({ word, pinyin, sound: flat(pinyin), form, level: hsk && `HSK ${hsk}`, source }));
  d.en.forEach((r, i) => { en[i].partners = r[4].map(x => zh[x].word); }); d.zh.forEach((r, i) => { zh[i].partners = r[5].map(x => en[x].word); });
  for (const [i, [chapter, times]] of Object.entries(d.taught)) Object.assign(en[i], { taught: chapter, times }); for (const [i, chapter] of Object.entries(d.taught_zh)) zh[i].taught = chapter;
  for (const i of d.met_en) en[i].met = true; for (const i of d.met_zh) zh[i].met = true;
  lists = [en, zh].map(l => new Map(l.map(r => [r.word, r]))); const keys = list => new Set(list.map(([e, z]) => id(en[e].word, zh[z].word)));
  base = new Set(en.flatMap(r => r.partners.map(z => id(r.word, z)))); person = keys(d.person); settled = keys(d.teacher);
}
/* The partners of one word after the corrections. The same rule as `corrected` in mnle/pairs.py. */
function partners(side, word, list = changes) {
  const mine = list === changes ? used[side].get(word) || [] : list.filter(c => parts(side, c.en, c.zh)[0] === word), out = [...(lists[side].get(word)?.partners || [])];
  for (const c of mine) { const x = parts(side, c.en, c.zh)[1]; if (c.say === 'add' && !out.includes(x)) { const old = c.instead && parts(side, c.instead.en, c.instead.zh), i = old && old[0] === word ? out.indexOf(old[1]) : -1; if (i < 0) out.push(x); else out.splice(i, 0, x); } }
  return out.filter(x => !mine.some(c => c.say === 'wrong' && parts(side, c.en, c.zh)[1] === x));
}
function take(list) { changes = list; used = [EN, ZH].map(side => { const m = new Map(); for (const c of list) { const w = parts(side, c.en, c.zh)[0]; m.set(w, [...(m.get(w) || []), c]); } return m; }); }
const wordOf = (side, word) => lists[side].get(word) || { word, form: '', level: '', source: 'partner', pinyin: '', sound: '', partners: [] };
/* Words to teach must keep a partner. A word that is only there as a partner may go. */
const listed = (side, word) => !['partner', 'story'].includes(wordOf(side, word).source);
const said = (en, zh) => used[EN].get(en)?.find(c => c.zh === zh);
const toCheck = (en, zh) => person.has(id(en, zh)) && !said(en, zh);
const statusOf = (en, zh) => { const c = said(en, zh); return c?.say === 'add' ? 'You added this' : c?.say === 'right' || settled.has(id(en, zh)) ? 'You confirmed this' : toCheck(en, zh) ? 'Needs your check' : ''; };
const everyWord = side => [...lists[side].values(), ...[...used[side].keys()].filter(w => !lists[side].has(w)).map(w => wordOf(side, w))];

function search() {
  const han = /[\u4e00-\u9fff]/.test(view.q), q = han ? view.q.replace(/\s/g, '') : view.q.trim().toLowerCase(), sound = flat(q), side = view.side, other = 1 - side;
  /* 0 is the best match: the word itself, its beginning, inside it, then the same for its partners */
  const near = (s, r) => { const w = r.word.toLowerCase(); if (s === ZH && !han) return !sound || !r.sound ? 9 : r.sound === sound ? 1 : r.sound.startsWith(sound) ? 2 : 9; return (s === ZH) !== han ? 9 : w === q ? 0 : w.startsWith(q) ? 1 : w.includes(q) ? 2 : 9; };
  const out = [];
  for (const r of everyWord(side)) {
    if (view.form && r.form !== view.form) continue; if (view.show === 'taught' && !r.taught || view.show === 'met' && !r.met || view.show === 'new' && (r.taught || r.met)) continue;
    const mates = partners(side, r.word); if (!mates.length) continue; if (view.show === 'check' && !mates.some(m => toCheck(...parts(side, r.word, m)))) continue;
    const score = q ? Math.min(near(side, r), 3 + Math.min(...mates.map(m => near(other, wordOf(other, m))))) : 0; if (score < 9) out.push([score, r.word]);
  }
  return (q ? out.sort((a, b) => a[0] - b[0]) : out).map(x => x[1]);
}

globalThis.WORDBANK = async (page, { el, api, para, form, field }) => {
  const [d, mine] = await Promise.all([lists ? null : api('/api/words'), api('/api/words/mine')]); if (d) open(d); take(mine.list);
  let found = [], editing = null;
  const msg = el('p', { className: 'msg told' }), list = el('div'), total = el('p', { className: 'words-note' }), intro = el('p', { className: 'lead' }); msg.setAttribute('role', 'status'); total.setAttribute('aria-live', 'polite');
  const zhText = (t, c = '') => el('span', { lang: 'zh-Hans', className: c, textContent: t }), button = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });

  /* Sends corrections, unless a word to teach would lose its last partner. */
  async function save(add, note) {
    const next = [...changes.filter(c => !add.some(a => a.en === c.en && a.zh === c.zh)), ...add.filter(a => a.say !== 'clear')];
    for (const a of add) for (const side of [EN, ZH]) { const w = parts(side, a.en, a.zh)[0]; if (listed(side, w) && !partners(side, w, next).length) throw new Error(`“${w}” would have no partner. Give it the right one first.`); }
    take((await api('/api/words/mine', 'POST', { changes: add })).list); editing = null; paint(); msg.textContent = note;
  }
  /* The next match to check gets the focus, so that many can be confirmed with the Enter key. */
  async function confirm(p) { const at = [...list.querySelectorAll('.right')].indexOf(document.activeElement); await save([{ ...p, say: 'right' }], `Confirmed: ${p.en} = ${p.zh}`); if (at >= 0) list.querySelectorAll('.right')[at]?.focus(); }
  const act = run => async () => { try { await run(); } catch (e) { msg.textContent = e.message; } };
  /* A pair that only the corrections hold is taken out of them. A pair of the lists is marked as wrong. */
  const drop = p => ({ ...p, say: base.has(id(p.en, p.zh)) ? 'wrong' : 'clear' });
  const pairOf = (side, a, b) => { const [en, zh] = parts(side, a, b); return { en, zh }; };
  function undo(c) {
    const back = [c, ...(c.say === 'add' && c.instead ? changes.filter(x => x.say === 'wrong' && x.en === c.instead.en && x.zh === c.instead.zh) : [])];
    if (c.say === 'add') for (const x of changes) if (x !== c && x.say === 'add' && x.instead && c.instead && id(x.instead.en, x.instead.zh) === id(c.instead.en, c.instead.zh)) back.push(x);
    /* corrections that are already in the lists need the opposite correction */
    return save(back.map(({ en, zh, say }) => ({ en, zh, say: say === 'add' && base.has(id(en, zh)) ? 'wrong' : say === 'wrong' && !base.has(id(en, zh)) ? 'add' : 'clear' })), 'Undone.');
  }
  const LABEL = ['English', 'Mandarin'];
  /* A typed English word is written as the list writes it. */
  const tidy = (side, t) => { t = t.trim().replace(/\s+/g, ' '); return side === EN && !lists[EN].has(t) && lists[EN].has(t.toLowerCase()) ? t.toLowerCase() : t; };
  function box(side, name, label) {
    const input = el('input', { name, required: true, maxLength: side === EN ? 60 : 12, autocomplete: 'off', lang: side === ZH ? 'zh-Hans' : 'en' }), help = el('small');
    input.oninput = () => { const w = tidy(side, input.value), r = lists[side].get(w); help.textContent = !w ? '' : r ? side === ZH ? `In the list: ${r.pinyin}` : 'In the list' : side === ZH ? 'A new word. Its pinyin is added when the next chapter is built.' : 'A new word'; };
    const f = field(label, input); f.append(help); return f;
  }
  function editor(side, word, mate) {
    const other = 1 - side, old = mate && pairOf(side, word, mate), first = old && (c => c?.say === 'add' && c.instead || old)(said(old.en, old.zh));
    const alone = mate && listed(other, mate) && partners(other, mate).length < 2, fields = [box(other, 'partner', mate ? `The right ${LABEL[other]} for “${word}”` : `Another ${LABEL[other]} partner for “${word}”`)];
    if (alone) fields.push(box(side, 'second', `“${mate}” also needs its own ${LABEL[side]} partner`));
    const make = (a, b) => ({ ...pairOf(side, a, b), say: 'add', ...(old ? { instead: { en: first.en, zh: first.zh } } : {}) });
    const second = f => { const t = tidy(side, f.second.value); if (!t) throw new Error(`Write a partner for “${mate}” too.`); if (t === word) throw new Error(`That is the match you are changing. Write another word for “${mate}”.`); return make(t, mate); };
    const f = form(fields, mate ? 'Save the change' : 'Add it', async x => {
      const right = tidy(other, x.partner); if (right === mate) throw new Error('That is the match you are changing. Press Right if it is correct.');
      const add = partners(side, word).includes(right) ? [] : [make(word, right)]; if (!mate && !add.length) throw new Error('It already has this partner.');
      if (mate) add.push(drop(old)); if (alone) add.push(second(f)); await save(add, mate ? `Changed: ${word} = ${right}` : `Added: ${word} = ${right}`);
    });
    if (mate && (partners(side, word).length > 1 || !listed(side, word))) f.querySelector('.row').append(button('Only remove this match', act(() => save([drop(old), ...(alone ? [second(f)] : [])], `Removed: ${word} = ${mate}`))));
    f.querySelector('.row').append(button('Cancel', () => { editing = null; paint(); })); return f;
  }
  function row(word) {
    const side = view.side, r = wordOf(side, word), other = 1 - side, open = (mate, key) => () => { editing = key; paint(); list.querySelector('form input')?.focus(); };
    const facts = [r.form ? `Form ${r.form}` : '', r.level, r.taught ? `Taught in Chapter ${r.taught}${r.times ? `, read ${r.times} time${r.times > 1 ? 's' : ''}` : ''}` : r.met ? 'In the story, not taught yet' : 'Not met yet'].filter(Boolean).join(' · ');
    const mates = partners(side, word), body = el('div', {}, ...mates.flatMap(m => {
      const p = pairOf(side, word, m), key = id(p.en, p.zh), check = toCheck(p.en, p.zh), x = wordOf(other, m), c = said(p.en, p.zh);
      return [el('div', { className: 'partner' + (check ? ' check' : '') }, ...(other === ZH ? [zhText(m), el('span', { textContent: x.pinyin })] : [el('span', { className: 'means', textContent: m })]), el('span', { className: 'status', textContent: statusOf(p.en, p.zh) }),
        el('span', { className: 'acts' }, check ? button('Right', act(() => confirm(p)), 'go right') : null, c ? button('Undo', act(() => undo(c))) : null, button('Change', open(m, `${word}|${m}`)))),
      ...(editing === `${word}|${m}` ? [editor(side, word, m)] : [])];
    }), mates.length ? null : el('p', { className: 'words-note', textContent: 'No partner now, so this word leaves the list.' }), editing === `${word}|` ? editor(side, word) : button('Add a partner', open(null, `${word}|`), 'more'));
    return el('div', { className: 'wordrow' }, el('div', {}, side === ZH ? zhText(word, 'headword') : el('span', { className: 'headword', textContent: word }), side === ZH && r.pinyin ? el('div', { textContent: r.pinyin }) : null, el('small', { textContent: facts })), body);
  }
  /* Newest first. A removed pair that another one replaced is told in the row of the new one. */
  const entries = () => { const replaced = new Set(changes.filter(c => c.say === 'add' && c.instead).map(c => id(c.instead.en, c.instead.zh))); return changes.filter(c => c.say !== 'wrong' || !replaced.has(id(c.en, c.zh))).reverse(); };
  const mineRow = c => el('div', { className: 'partner' }, el('span', { className: 'means', textContent: c.en }), zhText(c.zh), el('span', { textContent: wordOf(ZH, c.zh).pinyin }), el('span', { className: 'status', textContent: { right: 'Confirmed', wrong: 'Removed' }[c.say] || (c.instead ? `Added in place of ${c.instead.en} = ${c.instead.zh}` : 'Added') }), el('span', { className: 'acts' }, button('Undo', act(() => undo(c)))));

  /* Draws the same results again after a correction, so that a row does not jump away while it is read. */
  function paint() {
    const own = entries();
    msg.textContent = ''; const left = [...person].filter(k => { const [en, zh] = k.split('|'); return toCheck(en, zh); }).length;
    intro.textContent = `${num(lists[EN].size)} English and ${num(lists[ZH].size)} Mandarin words, with their partners. ${num(left)} matches still need a person’s check. Your corrections are used in the plan of the next chapter at once. Finished chapters do not change.`;
    for (const b of shows.children) { b.setAttribute('aria-pressed', String(b.value === view.show)); if (b.value === 'check') b.textContent = `To check (${num(left)})`; if (b.value === 'mine') b.textContent = `My corrections (${num(own.length)})`; }
    for (const b of sides.children) b.setAttribute('aria-pressed', String(+b.value === view.side)); const isMine = view.show === 'mine'; tools.hidden = isMine;
    if (isMine) { total.textContent = own.length ? '' : 'You have not corrected a pair yet.'; return list.replaceChildren(...own.map(mineRow)); }
    total.textContent = found.length ? `${num(found.length)} word${found.length > 1 ? 's' : ''}` : 'No word fits. Try a shorter word, or choose All words and Any form.';
    list.replaceChildren(...found.slice(0, view.size).map(row), ...(found.length > view.size ? [el('div', { className: 'row' }, button('Show more', () => { view.size += PAGE; paint(); }))] : []));
  }
  const fresh = () => { view.size = PAGE; editing = null; found = view.show === 'mine' ? [] : search(); paint(); };
  const input = el('input', { type: 'search', name: 'word', id: 'f-word', value: view.q, placeholder: 'adventure, 冒险 or maoxian', autocomplete: 'off' }); let wait; input.oninput = () => { clearTimeout(wait); wait = setTimeout(() => { view.q = input.value; fresh(); }, 180); };
  const shows = el('div', { className: 'row', role: 'group', ariaLabel: 'Which words' }, ...SHOW.map(([value, t]) => { const b = button(t, () => { view.show = value; fresh(); }); b.value = value; return b; }));
  const sides = el('span', { className: 'views', role: 'group', ariaLabel: 'Which language comes first' }, ...['English first', 'Mandarin first'].map((t, i) => { const b = button(t, () => { view.side = i; fresh(); }); b.value = i; return b; }));
  const forms = el('select', { ariaLabel: 'Form' }, ...['', '1', '2', '3', '4', '5'].map(value => el('option', { value, textContent: value ? `Form ${value}` : 'Any form' }))); forms.value = view.form; forms.onchange = () => { view.form = forms.value; fresh(); };
  const tools = el('div', { className: 'find' }, el('div', {}, el('label', { htmlFor: 'f-word', textContent: 'Search in English, Chinese characters or pinyin' }), input), el('div', { className: 'row' }, sides, forms));
  page.append(el('section', {}, el('h2', { textContent: 'Word bank' }), intro, el('div', { className: 'find' }, shows), tools, msg, total, list)); fresh();
};
}
