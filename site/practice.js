/* Practice after a chapter, and the daily review. The tasks are made here from the chapter itself, without AI and without cost.
   memory.js decides when a word returns. Tapping and listening in the reader never count: only an answer does.
   app.js gives this file its tools (globalThis.APP) and calls PRACTICE.open for the addresses #practise, #practise-ch01, #review, #speak-ch01, #write-ch01. */
globalThis.PRACTICE = (() => {
  const M = MEMORY, NEW_WORDS = 6, REVIEW = 20, el = (...a) => APP.el(...a), packs = new Map();
  const btn = (textContent, run, className = '') => { const b = el('button', { type: 'button', textContent, className }); b.onclick = run; return b; };
  const go = (textContent, href, className = '') => el('a', { className: 'btn ' + className, href, textContent });
  const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const data = () => M.tidy(APP.mem.get('learn', null)) || M.empty(), save = d => APP.mem.set('learn', d);
  const pack = async id => { if (!packs.has(id)) packs.set(id, await APP.api(`/chapters/${id}.json`)); return packs.get(id); };
  const english = () => 'speechSynthesis' in globalThis && speechSynthesis.getVoices().some(v => /^en/i.test(v.lang));
  const skills = () => english() ? M.SKILLS : ['r', 'p']; // without an English voice there are no listening tasks
  const zh = (t, c) => el('span', { lang: 'zh-Hans', className: c || 'han', textContent: t });
  const page = (...kids) => { APP.main.replaceChildren(el('div', { className: 'practice' }, ...kids)); scrollTo({ top: 0, behavior: 'instant' }); };
  let job = 0, recorder = null;

  /* ---------- words that must not stand next to each other as answers, and words that should ---------- */
  const clash = (a, b) => a.zh.some(x => b.zh.some(y => x.includes(y) || y.includes(x)));
  const ALIKE = [['borrow', 'lend', 'return'], ['spend', 'save', 'pay'], ['cheap', 'expensive'], ['voice', 'noise'], ['look for', 'look at', 'look out', 'look after'], ['turn on', 'turn off'], ['fault', 'accident', 'problem'], ['at last', 'at least', 'at once'], ['blame', 'forgive', 'apologise'], ['lost', 'locked']];
  const near = (w, pool) => { const at = w.zh[0].length; return pool.map(x => [Math.abs(x.zh[0].length - at) + Math.random() * 1.5, x]).sort((a, b) => a[0] - b[0]).map(x => x[1]); };
  function others(w, pool, n = 3) { const out = []; for (const x of near(w, pool)) { if (out.length === n) break; if (x.word !== w.word && !clash(w, x) && !out.some(y => clash(x, y))) out.push(x); } return out; }

  /* ---------- a line, cut at the word that is asked. Offsets are code points. ---------- */
  const lineOf = (p, id) => p.lines.find(l => l.id === id);
  function pieces(line, word) {
    const chars = Array.from(line.en), out = []; for (const [a, b] of [...line.words.find(x => x.word === word).spans].sort((x, y) => x[0] - y[0])) { const last = out.at(-1); if (last && !chars.slice(last[1], a).join('').trim()) last[1] = b; else out.push([a, b]); }
    return out;
  }
  const cut = (line, a, b) => Array.from(line.en).slice(a, b).join('');
  function sentence(line, spans, draw) { const box = el('p', { className: 'ask-en', lang: 'en' }); let at = 0; for (const [a, b] of spans) { box.append(cut(line, at, a), draw(cut(line, a, b))); at = b; } box.append(cut(line, at)); return box; }
  function mandarin(line, spans, word) { // the Mandarin of the line, with the word marked, or its meaning group when the word is not in one piece
    const chars = Array.from(line.zh), own = word ? line.zh.indexOf(word) : -1, from = own < 0 ? 0 : Array.from(line.zh.slice(0, own)).length, hit = own >= 0 ? [[from, from + Array.from(word).length]] : line.groups.filter(g => g.en.some(([a, b]) => spans.some(([x, y]) => a < y && b > x))).flatMap(g => g.zh).sort((x, y) => x[0] - y[0]), box = el('p', { className: 'ask-zh', lang: 'zh-Hans' }); let at = 0;
    for (const [a, b] of hit) { box.append(chars.slice(at, a).join(''), el('mark', { textContent: chars.slice(a, b).join('') })); at = b; } box.append(chars.slice(at).join('')); return box;
  }
  /* the finished line in both languages with matching colours and sound, as in the reader */
  function both(line) {
    const box = el('div', { className: 'proof' }, el('div', {}, APP.text(line, 'en'), APP.text(line, 'zh')), btn('Listen', () => APP.say([[line.en, 'en-GB'], [line.zh, 'zh-CN']])));
    box.addEventListener('click', e => { const g = e.target.closest('.g'); if (!g) return; box.querySelectorAll('.g').forEach(n => n.classList.toggle('hit', n.dataset.g === g.dataset.g)); }); return box;
  }
  const speaker = (p, line) => { const who = globalThis.BQ?.PEOPLE[line.who] ? line.who : 'jun', name = p.cast[line.who]; return el('div', { className: 'speaker' }, el('img', { src: COMIC.face(who, 'neutral'), alt: '' }), el('b', { textContent: line.kind === 'speech' && name ? name.name : 'Jun Wei tells the story' })); };

  /* ---------- the tasks. Each one draws itself into `box` and calls done(grade, message, line) once ---------- */
  function choices(box, options, done) { // options: [{ node, ok }]
    const list = el('div', { className: 'options' }); let over = false;
    mix(options).forEach((o, i) => {
      const b = el('button', { type: 'button', className: 'option' }, el('i', { textContent: i + 1 }), o.node); b.dataset.ok = o.ok ? 1 : 0;
      b.onclick = () => { if (over) return; over = true; list.querySelectorAll('button').forEach(x => { x.disabled = true; if (x.dataset.ok === '1') { x.classList.add('right'); x.append(el('em', { textContent: '✓' })); } }); if (!o.ok) { b.classList.add('wrong'); b.append(el('em', { textContent: '✗' })); } done(o.ok ? M.RIGHT : M.WRONG); };
      list.append(b);
    });
    box.append(list);
  }
  const meaning = (w, i) => el('span', {}, zh(w.zh[i]), el('small', { textContent: w.py[i] }));
  const answerText = t => `${t.w.word}: ${t.w.zh[t.i]} (${t.w.py[t.i]})`;

  const TASKS = {
    ask(t, box, done) { // about the story
      box.append(el('h1', { textContent: t.q.q })); choices(box, t.q.a.map((a, i) => ({ node: a, ok: !i })), g => done(g, null, t.q.lines.map(id => lineOf(t.p, id))));
    },
    read(t, box, done) { // reading: the word in its sentence, choose the meaning
      const spans = pieces(t.line, t.w.word); box.append(el('h1', { textContent: 'What does the marked word mean here?' }), speaker(t.p, t.line), sentence(t.line, spans, s => el('mark', { textContent: s })));
      choices(box, [{ node: meaning(t.w, t.i), ok: true }, ...others(t.w, t.pool).map(x => ({ node: meaning(x, 0), ok: false }))], g => done(g, answerText(t), [t.line]));
    },
    pick(t, box, done) { // words that are easily mixed up
      const spans = pieces(t.line, t.w.word); box.append(el('h1', { textContent: 'Which word fits?' }), speaker(t.p, t.line), sentence(t.line, spans, () => el('span', { className: 'gap', textContent: '      ' })), mandarin(t.line, spans, t.w.zh[t.i]));
      choices(box, [{ node: t.w.word, ok: true }, ...t.alike.map(x => ({ node: x, ok: false }))], g => done(g, answerText(t), [t.line]));
    },
    listen(t, box, done) { // listening: the word is only heard
      const play = () => APP.say([[t.w.word, 'en-GB']]); box.append(el('h1', { textContent: 'Listen. What does the word mean?' }), el('div', { className: 'row' }, btn('▶ Play the word', play, 'go big')));
      choices(box, [{ node: meaning(t.w, t.i), ok: true }, ...others(t.w, t.pool).map(x => ({ node: meaning(x, 0), ok: false }))], g => done(g, answerText(t), [t.line])); play();
    },
    type(t, box, done) { // recall: write the word yourself
      const spans = pieces(t.line, t.w.word), want = spans.map(([a, b]) => cut(t.line, a, b)).join(' '), msg = el('p', { className: 'msg' }), input = el('input', { name: 'word', autocomplete: 'off', spellcheck: false, maxLength: 60 }); msg.setAttribute('role', 'status'); input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off'); input.setAttribute('aria-label', 'The missing word');
      const hint = want.split(' ').map(x => x[0] + ' _'.repeat(x.length - 1)).join('   '), check = el('button', { className: 'go', textContent: 'Check' }), skip = btn('I don’t know', () => finish(M.WRONG)); let tries = 0, over = false;
      const finish = g => { if (over) return; over = true; input.disabled = check.disabled = skip.disabled = true; msg.textContent = ''; done(g, `${want}: ${t.w.zh[t.i]} (${t.w.py[t.i]})`, [t.line]); };
      const f = el('form', {}, el('label', {}, el('span', { className: 'letters', textContent: hint }), input), el('div', { className: 'row' }, check, skip), msg);
      f.onsubmit = e => { e.preventDefault(); const s = tidyWord(input.value), good = tidyWord(want); if (!s) return; if (s === good) return finish(tries ? M.HARD : M.RIGHT);
        const close = s === tidyWord(t.w.word) ? 'This is the right word. Now change it so that it fits the sentence.' : good.length > 3 && slips(s, good) === 1 ? 'Very close. Check the spelling.' : ''; if (close && !tries++) { msg.textContent = close; input.focus(); } else finish(M.WRONG); };
      box.append(el('h1', { textContent: 'Write the missing word' }), mandarin(t.line, spans, t.w.zh[t.i]), sentence(t.line, spans, () => el('span', { className: 'gap', textContent: '      ' })), f); if (matchMedia('(pointer:fine)').matches) input.focus();
    },
    order(t, box, done) { // build a sentence of the story again
      const words = t.line.en.split(' '), tray = el('div', { className: 'tiles' }), row = el('div', { className: 'tiles answer' }), check = btn('Check', () => { const ok = [...row.children].map(b => b.textContent).join(' ') === t.line.en; for (const b of box.querySelectorAll('button')) b.disabled = true; done(ok ? M.RIGHT : M.WRONG, ok ? null : 'The story says it like this:', [t.line]); }, 'go'); row.setAttribute('aria-label', 'Your sentence'); check.disabled = true;
      let list = mix(words); if (list.join() === words.join()) list = [...words].reverse();
      for (const w of list) { const b = btn(w, () => { (b.parentNode === tray ? row : tray).append(b); check.disabled = tray.children.length > 0; b.focus(); }, 'tile'); tray.append(b); }
      box.append(el('h1', { textContent: 'Put the sentence in order' }), mandarin(t.line, []), row, tray, el('div', { className: 'row' }, check));
    }
  };
  const tidyWord = s => s.toLowerCase().replace(/’/g, "'").replace(/[.,!?;:]/g, '').replace(/iz(e|es|ed|ing)\b/g, 'is$1').replace(/\s+/g, ' ').trim();
  function slips(a, b) { // how many letters are wrong, missing, too many or swapped
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
    return d[a.length][b.length];
  }

  /* One task for one skill of one word. `not` is a line that was used already: a new sentence shows that the word is known, not the sentence. */
  function wordTask(p, w, skill, pool, not) {
    const fresh = mix(w.lines).sort((a, b) => (a[0] === not) - (b[0] === not)), t = { p, w, skill, pool, line: lineOf(p, fresh[0][0]), i: fresh[0][1] ?? 0 };
    if (skill === 'l') return { ...t, kind: 'listen' }; if (skill === 'p') return { ...t, kind: 'type' };
    const group = ALIKE.find(g => g.includes(w.word)), at = group && fresh.find(([id]) => { const l = lineOf(p, id), s = pieces(l, w.word); return s.length === 1 && cut(l, ...s[0]) === w.word; });
    if (at && Math.random() < .5) return { ...t, kind: 'pick', line: lineOf(p, at[0]), i: at[1] ?? 0, alike: [...group.filter(x => x !== w.word), ...others(w, pool).map(x => x.word).filter(x => !group.includes(x))].slice(0, 3) };
    return { ...t, kind: 'read' };
  }
  const short = l => { const n = l.en.split(' ').length; return n >= 4 && n <= 8 && /^[A-Z][^.?!…“”]+[.?!]$/.test(l.en) && new Set(l.en.toLowerCase().split(' ')).size === n; };

  /* ---------- what to ask ---------- */
  async function chapterTasks(id) {
    const p = await pack(id), P = p.practice, d = data(), got = d.chapters[id]?.right || [], pool = P.words;
    const asks = mix(P.ask.map((q, i) => ({ kind: 'ask', p, q, i })).filter(x => !got.includes(x.i))).slice(0, 3).sort((a, b) => a.i - b.i);
    const fresh = mix(pool.filter(w => !d.words[w.word])).sort((a, b) => (b.no === p.no) - (a.no === p.no)).slice(0, NEW_WORDS), can = skills();
    const first = fresh.map(w => wordTask(p, w, 'r', pool)), then = fresh.map((w, i) => wordTask(p, w, can.includes('l') && i % 2 ? 'l' : 'p', pool, first[i].line.id)), line = mix(p.lines.filter(short))[0], half = Math.ceil(first.length / 2);
    return [asks[0], ...first.slice(0, half), asks[1], ...first.slice(half), asks[2], ...then, line && { kind: 'order', p, line }].filter(Boolean);
  }
  async function reviewTasks() {
    const d = data(), out = [], open = new Set(); let list = M.due(d, M.today(), skills());
    for (const x of list) { // at most four chapters are opened for one review
      if (out.length === REVIEW) break; const home = [...d.words[x.word].c].reverse(); let id = home.find(c => open.has(c)); if (!id && open.size < 4) id = home[0]; if (!id) continue;
      let p; try { p = await pack(id); open.add(id); } catch { continue; } // the teacher has taken this chapter back
      const w = p.practice.words.find(y => y.word === x.word); if (w) out.push(wordTask(p, w, x.skill, p.practice.words, out.find(y => y.w.word === x.word)?.line.id));
    }
    const seen = {}; return out.map(t => [seen[t.w.word] = (seen[t.w.word] || 0) + 1, t]).sort((a, b) => a[0] - b[0]).map(x => x[1]); // the same word twice, but not twice in a row
  }

  /* ---------- a round of tasks ---------- */
  async function round(title, tasks, id) {
    const mine = ++job, queue = [...tasks], score = { right: 0, of: 0, wrong: new Set() }; let n = 0; const total = () => n + queue.length;
    if (!queue.length) return id ? result(title, score, id) : hub();
    const step = () => {
      if (mine !== job) return; const t = queue.shift(); if (!t) { sync().catch(() => {}); return result(title, score, id); } n++;
      const box = el('div', { className: 'task' }), foot = el('div', { className: 'feedback', hidden: true }); foot.setAttribute('role', 'status'); let over = false;
      page(el('header', { className: 'far' }, el('b', { textContent: title }), el('span', { textContent: `${n} / ${total()}` }), el('progress', { max: total(), value: n - 1 }), go('Stop', '#practise')), box, foot);
      TASKS[t.kind](t, box, (grade, note, lines) => {
        if (over || mine !== job) return; over = true; const ok = grade > M.WRONG, d = data();
        if (!t.again) { score.of++; if (ok) score.right++; }
        if (t.w) { M.record(d, t.w.word, t.p.id, t.skill, grade); if (!ok) score.wrong.add(t.w.word); }
        const c = d.chapters[t.p.id] ||= { right: [], total: 0, at: 0 }; c.total = t.p.practice.words.length; c.at = Date.now(); if (t.kind === 'ask' && ok && !c.right.includes(t.i)) c.right.push(t.i);
        save(d);
        const back = !ok && (t.again || 0) < 2 && t.kind !== 'order'; if (back) queue.splice(Math.min(3, queue.length), 0, { ...t, again: (t.again || 0) + 1 });
        const next = btn(queue.length ? 'Next' : 'Finish', step, 'go big'); foot.className = 'feedback ' + (ok ? 'ok' : 'no'); foot.hidden = false;
        foot.append(el('h2', { textContent: ok ? grade === M.HARD ? 'Right, with some help' : 'Right' : 'Not yet' }), ...(note ? [el('p', { className: 'note-line', textContent: note })] : []), ...lines.map(both), ...(back ? [el('p', { textContent: 'This comes again in a moment.' })] : []), next); next.focus({ preventScroll: true }); foot.scrollIntoView({ block: 'end', behavior: 'instant' });
      });
    };
    step();
  }
  async function result(title, s, id) {
    const p = id && await pack(id), P = p && p.practice, d = data(), left = P ? P.words.filter(w => !d.words[w.word]).length : 0, wrong = [...s.wrong];
    page(el('div', { className: 'done' }, el('h1', { textContent: s.of ? `${s.right} of ${s.of} right the first time` : 'You have practised every word of this chapter' }),
      wrong.length ? el('p', { textContent: `These words come back tomorrow: ${wrong.join(', ')}.` }) : s.of ? el('p', { textContent: 'Each word comes back on the day when you may start to forget it.' }) : null,
      el('div', { className: 'row' }, ...(P ? [left ? btn(`Practise the next words (${left} left)`, () => start(id), 'go') : null, P.say.length ? go('Speak', '#speak-' + id) : null, P.write ? go('Write', '#write-' + id) : null] : []).filter(Boolean), go('My practice', '#practise'))));
  }
  const start = async id => round(`Chapter ${(await pack(id)).no}`, await chapterTasks(id), id);

  /* ---------- speaking: the recording never leaves the device, and nobody gives it marks ---------- */
  function hush() { if (!recorder) return; const r = recorder; recorder = null; if (r.state !== 'inactive') r.stop(); r.stream.getTracks().forEach(t => t.stop()); }
  async function speak(id) {
    const p = await pack(id), able = !!(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder);
    page(el('h1', { textContent: 'Speak' }), el('p', { textContent: able ? 'Listen to the line. Then record yourself and compare. Your recording stays on this device and is gone when you leave this page.' : 'Listen to the line, then say it aloud. This device cannot record here.' }),
      ...p.practice.say.map(x => { const line = lineOf(p, x), msg = el('p', { className: 'msg' }), mineBox = el('div'); msg.setAttribute('role', 'status');
        const rec = btn('● Record', async () => {
          if (recorder) { hush(); return; } let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { msg.textContent = 'The microphone is off. Allow it in the browser, or say the line without recording.'; return; }
          if (!rec.isConnected) return stream.getTracks().forEach(t => t.stop());
          const parts = [], r = recorder = new MediaRecorder(stream); r.ondataavailable = e => parts.push(e.data); r.onstop = () => { rec.textContent = '● Record again'; rec.classList.remove('rec'); msg.textContent = ''; stream.getTracks().forEach(t => t.stop()); if (recorder === r) recorder = null; const a = el('audio', { controls: true, src: URL.createObjectURL(new Blob(parts, { type: r.mimeType })) }); a.setAttribute('aria-label', 'Your recording'); mineBox.replaceChildren(el('b', { textContent: 'You' }), a); };
          globalThis.speechSynthesis?.cancel(); r.start(); rec.textContent = '■ Stop'; rec.classList.add('rec'); msg.textContent = 'Recording…'; setTimeout(() => { if (recorder === r) hush(); }, 30000);
        });
        return el('section', { className: 'speak' }, speaker(p, line), both(line), able ? el('div', { className: 'row' }, rec) : null, msg, mineBox); }),
      el('div', { className: 'row' }, p.practice.write ? go('Next: write', '#write-' + id, 'go') : null, go('My practice', '#practise')));
  }

  /* ---------- writing: the app checks what code can check and says so ---------- */
  async function write(id) {
    const p = await pack(id), W = p.practice.write, box = el('textarea', { name: 'text', rows: 7, maxLength: 1500, spellcheck: false, value: APP.mem.get('write.' + id, '') }), list = el('ul', { className: 'checks' }), msg = el('p', { className: 'msg' }); box.setAttribute('aria-label', 'Your text'); msg.setAttribute('role', 'status');
    const look = () => { const s = box.value, low = s.toLowerCase(), parts = s.split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean), marks = [...W.words.map(w => [new RegExp(`\\b${w}`).test(low), `Uses “${w}”`]), [parts.length >= 3, 'Has three sentences'], [!!parts.length && parts.every(x => /^[“"']?[A-Z0-9]/.test(x)), 'Every sentence starts with a capital letter'], [/[.!?]["”']?$/.test(s.trim()), 'Ends with a full stop, a question mark or an exclamation mark']];
      list.replaceChildren(...marks.map(([ok, t]) => el('li', { className: ok ? 'yes' : '' }, ok ? '✓ ' : '○ ', t))); APP.mem.set('write.' + id, s); };
    box.oninput = look; look();
    page(el('h1', { textContent: 'Write' }), el('p', { className: 'ask-en', textContent: W.task }), el('p', {}, 'Use these words: ', el('b', { textContent: W.words.join(', ') })), box, list, el('p', { textContent: 'The app cannot judge your grammar or your ideas. Show your text to your teacher or a friend. It stays on this device.' }),
      el('div', { className: 'row' }, btn('Copy my text', async () => { try { await navigator.clipboard.writeText(box.value); msg.textContent = 'Copied.'; } catch { box.select(); msg.textContent = 'Press and hold the text to copy it.'; } }, 'go'), go('My practice', '#practise')), msg);
  }

  /* ---------- my practice ---------- */
  const LEVELS = { weak: ['Weak', 'You missed these last time.'], growing: ['Growing', 'You have answered these correctly. Keep going.'], strong: ['Strong', 'You have written these from memory on two different days.'] };
  const count = d => { const n = { weak: [], growing: [], strong: [] }; for (const [w, x] of Object.entries(d.words)) n[M.level(x)]?.push(w); return n; };
  const when = d => { const k = M.nextDay(d, skills()) - M.today(); return k === Infinity ? '' : k <= 1 ? 'tomorrow' : `in ${k} days`; };
  const words = async (list, d) => { const out = []; for (const w of list) { let m; for (const c of d.words[w].c) { try { m = (await pack(c)).practice.words.find(x => x.word === w); } catch { /* not open for pupils now */ } if (m) break; } out.push(el('span', {}, w, ...(m ? [' ', zh(m.zh[0])] : []))); } return out; };
  function hub() {
    job++; const d = data(), now = M.due(d, M.today(), skills()), n = count(d), any = Object.keys(d.words).length, chapters = APP.library().chapters;
    page(el('h1', { textContent: 'My practice' }),
      el('section', { className: 'today' + (now.length ? ' yes' : '') }, el('h2', { textContent: now.length ? `${plural(new Set(now.map(x => x.word)).size, 'word')} to review today` : any ? 'Nothing to review today' : 'Start with a chapter' }), el('p', { textContent: now.length ? 'A few minutes now helps you keep them.' : any ? `The next words come back ${when(d)}.` : 'Read a chapter, then practise it. Its words will come back here on the right day.' }), now.length ? go('Start the review', '#review', 'go big') : null),
      ...(any ? [el('section', {}, el('h2', { textContent: 'My words' }), ...Object.entries(LEVELS).map(([k, [name, why]]) => { const box = el('div', { className: 'chips' }), x = el('details', { className: 'lv ' + k }, el('summary', {}, el('b', { textContent: n[k].length }), ` ${name}`), el('p', { textContent: why }), box); x.ontoggle = async () => { if (x.open && !box.children.length) box.replaceChildren(...await words(n[k].sort(), d)); }; return x; }))] : []),
      el('section', {}, el('h2', { textContent: 'Chapters' }), ...(chapters.length ? chapters.map(c => { const k = Object.values(d.words).filter(w => w.c.includes(c.id)).length, all = d.chapters[c.id]?.total; return el('div', { className: 'chrow' }, el('div', {}, el('b', { textContent: `${c.no}. ${c.title.en}` }), el('span', { textContent: all ? `${Math.min(k, all)} of ${all} words started` : 'Not practised yet' })), el('div', { className: 'row' }, go('Practise', '#practise-' + c.id, any ? '' : 'go'), go('Speak', '#speak-' + c.id), go('Write', '#write-' + c.id))); }) : [el('p', { textContent: 'Your teacher will open Chapter 1 soon.' })])), keep(d, any));
  }

  /* ---------- a practice code: progress on another device, without a name ---------- */
  async function sync() { const code = APP.mem.get('code', null); if (!code) return; const r = await APP.api('/api/progress', 'POST', { code, data: data() }); save(M.join(data(), M.tidy(r.data) || M.empty())); }
  function clear() { for (const k of ['learn', 'code', ...APP.library().chapters.map(c => 'write.' + c.id)]) APP.mem.set(k, null); }
  function keep(d, any) {
    const code = APP.mem.get('code', null), msg = el('p', { className: 'msg' }), say = async (run, ok) => { msg.textContent = 'One moment…'; try { await run(); msg.textContent = ok || ''; } catch (e) { msg.textContent = e.message; } }; msg.setAttribute('role', 'status');
    const input = el('input', { name: 'code', autocomplete: 'off', maxLength: 12, placeholder: 'ABCD-2345' }); input.setAttribute('aria-label', 'Practice code'); input.setAttribute('autocapitalize', 'characters');
    const enter = el('form', { className: 'row' }, input, el('button', { textContent: 'Use this code' })); enter.onsubmit = e => { e.preventDefault(); say(async () => { const c = input.value.trim().toUpperCase(), r = await APP.api('/api/progress', 'POST', { code: c, data: data() }); APP.mem.set('code', r.code); save(M.tidy(r.data)); hub(); }); };
    const leave = btn('Someone else will use this device', () => { if (!leave.sure) { leave.sure = true; leave.textContent = code ? 'Clear my practice from this device' : 'Clear it? Without a code it is lost'; return; } say(async () => { if (code) await sync(); clear(); hub(); }); });
    const drop = btn('Delete my code', () => { if (!drop.sure) { drop.sure = true; drop.textContent = 'Delete the saved copy?'; return; } say(async () => { await APP.api('/api/progress', 'DELETE', { code }); APP.mem.set('code', null); hub(); }); });
    return el('section', {}, el('h2', { textContent: code ? 'My practice code' : 'Keep my practice' }), ...(code
      ? [el('p', { className: 'code', textContent: code }), el('p', { textContent: 'Write this code down. Enter it on another phone or computer and your practice is there too. Do not share it.' })]
      : [el('p', { textContent: 'Your practice is saved on this device. With a practice code you can go on with it on another one. You do not need a name or an email address. With a code, your teacher can see which words the whole class finds difficult, but not who you are.' }), el('div', { className: 'row' }, any ? btn('Make a code', () => say(async () => { const r = await APP.api('/api/progress', 'POST', { data: data() }); APP.mem.set('code', r.code); hub(); }), 'go') : null), el('p', { textContent: 'You have a code already?' }), enter]), ...(any || code ? [el('div', { className: 'row' }, leave, code ? drop : null)] : []), msg);
  }

  /* ---------- places in the other pages ---------- */
  function card() { // on the home page
    const d = data(), n = new Set(M.due(d, M.today(), skills()).map(x => x.word)).size; if (!Object.keys(d.words).length) return null;
    return el('section', { className: 'due' }, el('div', {}, el('h2', { textContent: n ? `${plural(n, 'word')} to review today` : 'Nothing to review today' }), el('p', { textContent: n ? 'They come back now so that you do not forget them.' : `The next words come back ${when(d)}.` })), go(n ? 'Start the review' : 'My practice', n ? '#review' : '#practise', n ? 'go big' : ''));
  }
  /* on the teacher's desk: which words the class finds difficult, and the questions of each chapter */
  async function desk(box) {
    const c = await APP.api('/api/class'), all = c.words.filter(w => w.answers >= 3), pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–', part = (t, ...k) => el('section', {}, el('h2', { textContent: t }), ...k), p = t => el('p', { className: 'lead', textContent: t });
    box.append(part('How the class is doing', el('div', { className: 'nums' }, ...[[c.pupils, 'practice codes'], [c.active, 'practised in the last 7 days'], [pct(c.skills.r[1], c.skills.r[0]), 'right when reading'], [pct(c.skills.l[1], c.skills.l[0]), 'right when listening'], [pct(c.skills.p[1], c.skills.p[0]), 'right when writing the word']].map(([a, b]) => el('div', {}, el('b', { textContent: a }), b))),
      p('Pupils practise without a name. Only those who made a practice code are counted here, and you see the class, not one pupil. Tapping and listening in the story do not count, only answers do.')));
    box.append(part('Words the class finds difficult', all.length ? el('div', { className: 'scroll' }, el('table', { className: 'strength' }, el('thead', {}, el('tr', {}, ...['Word', 'Right answers', 'Answers', 'Pupils who missed it last time'].map(t => el('th', { textContent: t })))), el('tbody', {}, ...all.slice(0, 40).map(w => el('tr', {}, el('td', { textContent: w.word }), el('td', { textContent: pct(w.right, w.answers) }), el('td', { textContent: w.answers }), el('td', { textContent: `${w.weak} of ${w.pupils}` })))))) : p('No answers yet. A word is listed after three answers.')));
    const list = part('Questions and tasks', p('Pupils get these after the chapter. They belong to the chapter, so read them before you approve it. The word tasks are made from the lines of the story.')); box.append(list);
    for (const x of APP.library().chapters) { const P = (await pack(x.id)).practice; list.append(el('details', {}, el('summary', { textContent: `Chapter ${x.no}: ${x.title.en}` }), el('ol', {}, ...P.ask.map(q => el('li', {}, q.q, ' ', el('b', { textContent: q.a[0] }), el('br'), el('small', { textContent: 'Wrong answers: ' + q.a.slice(1).join(' / ') })))), P.write ? p(`Writing: ${P.write.task} Words: ${P.write.words.join(', ')}.`) : null, el('a', { className: 'btn', href: '#practise-' + x.id, textContent: 'Try it as a pupil' }))); }
  }

  async function open(at) {
    const [, what, id] = /^(practise|review|speak|write)(?:-(ch\d\d))?$/.exec(at) || []; hush();
    if (what === 'review') return round('Review', await reviewTasks());
    if (!id) { hub(); if (APP.mem.get('code', null)) { const mine = job; sync().then(() => { if (mine === job && location.hash === '#practise' && !document.querySelector('.practice details[open], .practice input:focus')) hub(); }).catch(() => {}); } return; }
    job++; return what === 'speak' ? speak(id) : what === 'write' ? write(id) : start(id);
  }
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea') || !/^[1-4]$/.test(e.key)) return; document.querySelectorAll('.task .option')[e.key - 1]?.click(); });
  return { open, card, desk, leave() { job++; hush(); }, is: at => /^(practise|review|speak|write)(-ch\d\d)?$/.test(at), _: { slips, tidyWord } };
})();
