/* When does a word come back? FSRS-6 with its published starting values (open-spaced-repetition), without the steps inside one day.
   The browser uses this file to plan reviews, and the Worker uses it to check and join saved progress. Nothing here is a name or a text of a pupil.

   progress = { v: 1, words: { borrow: { c: ['ch01'], r: card, l: card, p: card } }, chapters: { ch01: { right: [0, 2], total: 89, at } } }
   r = knows the meaning when reading, l = when listening, p = can write the word. Each has its own card:
   card = [stability in days, difficulty 1 to 10, day it is due, day of the last answer, time of the last answer, answers, right answers, right in a row] */
globalThis.MEMORY = (() => {
  const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
  const SKILLS = ['r', 'l', 'p'], WRONG = 1, HARD = 2, RIGHT = 3, LONGEST = 365, F = Math.pow(0.9, -1 / W[20]) - 1;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), start = g => clamp(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);
  /* the chance, 0 to 1, that the word is still known after `days` */
  const chance = (days, s) => Math.pow(1 + F * days / s, -W[20]);
  const empty = () => ({ v: 1, words: {}, chapters: {} });
  const today = (ms = Date.now()) => Math.floor((ms - new Date(ms).getTimezoneOffset() * 60e3) / 864e5);

  /* The first answer of a day decides. A word that is repeated on the same day is practice, not proof, so it moves nothing. */
  function answer(card, grade, day, at) {
    let [s, d, due, last, , n, ok, row] = card || [0, 0, 0, 0, 0, 0, 0, 0];
    if (n && last === day && (grade > WRONG || !row)) return card;
    if (!n) { s = W[grade - 1]; d = start(grade); }
    else {
      const r = chance(Math.max(0, day - last), s);
      const lost = () => Math.min(s, W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)));
      s = grade === WRONG ? lost() : s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * (grade === HARD ? W[15] : 1));
      d = clamp(W[7] * (W[4] - Math.exp(W[5] * 3) + 1) + (1 - W[7]) * (d - W[6] * (grade - 3) * (10 - d) / 9), 1, 10);
    }
    s = clamp(s, 0.01, 36500); due = day + clamp(Math.round(s), 1, LONGEST);
    return [+s.toFixed(4), +d.toFixed(4), due, day, at, n + 1, ok + (grade > WRONG ? 1 : 0), grade > WRONG ? row + 1 : 0];
  }
  /* saves one answer; the other two skills of a new word start on the next day */
  function record(data, word, chapter, skill, grade, day = today(), at = Date.now()) {
    const w = data.words[word] ||= { c: [] }; if (!w.c.includes(chapter)) w.c.push(chapter);
    w[skill] = answer(w[skill], grade, day, at);
    for (const k of SKILLS) w[k] ||= [0, 0, day + 1, 0, 0, 0, 0, 0];
    return w;
  }
  /* weak: the last answer was wrong in at least one skill. strong: written from memory on two days in a row of answers, and nothing is weak. */
  function level(w) {
    const seen = SKILLS.map(k => w[k]).filter(c => c && c[5]); if (!seen.length) return 'new';
    return seen.some(c => !c[7]) ? 'weak' : w.p && w.p[7] >= 2 ? 'strong' : 'growing';
  }
  /* cards to ask today, the ones most likely forgotten first */
  function due(data, day = today(), skills = SKILLS) {
    const out = [];
    for (const [word, w] of Object.entries(data.words)) for (const skill of skills) { const c = w[skill]; if (c && c[2] <= day) out.push({ word, skill, chance: c[5] ? chance(Math.max(0, day - c[3]), c[0]) : 0.95 }); }
    return out.sort((a, b) => a.chance - b.chance);
  }
  const nextDay = (data, skills = SKILLS) => Object.values(data.words).reduce((m, w) => skills.reduce((x, k) => w[k] ? Math.min(x, w[k][2]) : x, m), Infinity);

  /* Builds a new object from the known fields only, so nothing else (a name, a text) can be stored. Returns null for something else. */
  function tidy(x) {
    if (!x || typeof x !== 'object' || typeof x.words !== 'object' || typeof x.chapters !== 'object' || !x.words || !x.chapters) return null;
    const out = empty(), id = c => typeof c === 'string' && /^ch\d{2}$/.test(c), num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e14;
    const words = Object.entries(x.words), chapters = Object.entries(x.chapters); if (words.length > 4000 || chapters.length > 99) return null;
    for (const [word, w] of words) {
      if (!/^[a-z][a-z' -]{0,39}$/i.test(word) || !w || typeof w !== 'object' || !Array.isArray(w.c)) return null;
      const n = { c: [...new Set(w.c.filter(id))].slice(0, 99) };
      for (const k of SKILLS) if (w[k] != null) { if (!Array.isArray(w[k]) || w[k].length !== 8 || !w[k].every(num)) return null; n[k] = [...w[k]]; }
      out.words[word] = n;
    }
    for (const [c, v] of chapters) { if (!id(c) || !v || !Array.isArray(v.right) || !num(v.total) || !num(v.at)) return null; out.chapters[c] = { right: [...new Set(v.right.filter(q => Number.isInteger(q) && q >= 0 && q < 50))].sort((a, b) => a - b), total: v.total, at: v.at }; }
    return out;
  }
  /* Two devices with the same code: for each card the later answer counts. */
  function join(a, b) {
    const out = structuredClone(a);
    for (const [word, w] of Object.entries(b.words)) {
      const o = Object.hasOwn(out.words, word) ? out.words[word] : null; if (!o) { out.words[word] = structuredClone(w); continue; }
      o.c = [...new Set([...o.c, ...w.c])]; for (const k of SKILLS) if (w[k] && (!o[k] || w[k][4] > o[k][4])) o[k] = [...w[k]];
    }
    for (const [c, v] of Object.entries(b.chapters)) { const o = out.chapters[c]; out.chapters[c] = o ? { right: [...new Set([...o.right, ...v.right])].sort((x, y) => x - y), total: v.at > o.at ? v.total : o.total, at: Math.max(v.at, o.at) } : structuredClone(v); }
    return out;
  }
  return { SKILLS, WRONG, HARD, RIGHT, empty, today, chance, answer, record, level, due, nextDay, tidy, join };
})();
