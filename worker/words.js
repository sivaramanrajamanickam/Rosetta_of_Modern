/* The teacher's corrections of the word lists. Each pair has one row in the database, so two changes at once cannot erase each other.
   They reach the plan of the next chapter at once (mcp.js). Claude's tool word_corrections gives them as data/corrections.csv for the files. */
import { Fault } from './index.js';

const HAN = /^[\u4e00-\u9fff…]{1,12}$/, path = c => `word/${c.en}|${c.zh}`;
const pair = (x, saved) => {
  const en = String(x?.en ?? '').trim().replace(/\s+/g, ' '), zh = String(x?.zh ?? '').trim();
  if (!en || en.length > 60 || /[|/\n\r\u4e00-\u9fff]/.test(en)) throw new Fault(400, 'Write one English word or short phrase, without a slash.');
  if (!HAN.test(zh) || (!saved && zh.includes('…'))) throw new Fault(400, 'Write one Mandarin word in Chinese characters.');
  return { en, zh };
};
/* oldest first */
export const corrections = async st => (await st.list('word/')).map(r => ({ ...r.data, at: r.at })).sort((a, b) => a.at - b.at || a.n - b.n);
export async function saveCorrections(st, b) {
  if (!Array.isArray(b.changes) || !b.changes.length || b.changes.length > 6) throw new Fault(400, 'There is nothing to save.');
  const list = b.changes.map((x, n) => {
    if (!['right', 'wrong', 'add', 'clear'].includes(x?.say)) throw new Fault(400, 'Choose what to do with the pair.');
    return { ...pair(x, x.say !== 'add'), say: x.say, n, ...(x.instead ? { instead: pair(x.instead, true) } : {}) };
  });
  for (const c of list) await (c.say === 'clear' ? st.del(path(c)) : st.set(path(c), c));
  return { list: await corrections(st) };
}
/* The Mandarin partners of one English word. The same rule as `corrected` in mnle/pairs.py. */
export function corrected(options, word, changes, replaceOnly) {
  const out = [...options], mine = changes.filter(c => c.en === word);
  for (const c of mine) if (c.say === 'add' && !out.includes(c.zh)) { const i = c.instead?.en === word ? out.indexOf(c.instead.zh) : -1; if (i >= 0) out.splice(i, 0, c.zh); else if (!replaceOnly) out.push(c.zh); }
  const left = out.filter(z => !mine.some(c => c.say === 'wrong' && c.zh === z)); return left.length ? left : [...options];
}
export const meaning = (text, word, changes, replaceOnly) => text ? corrected(text.split('/'), word, changes, replaceOnly).join('/') : corrected([], word, changes).join('/');
const cell = t => /[",]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
export const asFile = changes => ['say,english,mandarin,instead_english,instead_mandarin', ...changes.map(c => [c.say, c.en, c.zh, c.instead?.en || '', c.instead?.zh || ''].map(cell).join())].join('\n') + '\n';
