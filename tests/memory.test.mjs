/* The review schedule. The expected numbers come from ts-fsrs 5.4.2 with the same settings (0.9, no steps inside a day). */
import test from 'node:test';
import assert from 'node:assert/strict';
import '../site/memory.js';
const M = globalThis.MEMORY, run = list => { let c = null, day = 100; return list.map(([gap, g]) => { day += gap; c = M.answer(c, g, day, 1); return [c[0], c[1], c[2] - day]; }); };
const close = (a, b) => a.forEach((x, i) => x.forEach((v, j) => assert.ok(Math.abs(v - b[i][j]) < 0.002 * Math.max(1, b[i][j]), `${i}.${j}: ${v} and ${b[i][j]}`)));

test('the days grow after right answers and shrink after a wrong one, as in FSRS-6', () => {
  close(run([[0, 3], [2, 3], [11, 3], [46, 1], [2, 3]]), [[2.3065, 2.1181, 2], [10.9643, 2.1112, 11], [46.2802, 2.1043, 46], [2.9326, 7.39, 3], [6.5169, 7.3778, 7]]);
  close(run([[0, 1], [1, 3], [2, 1]]).map(x => x.slice(0, 2)), [[0.212, 6.4133], [1.8868, 6.4021], [0.5051, 8.8026]]);
});
test('a second answer on the same day changes nothing, unless a known word is missed', () => {
  const wrong = M.answer(null, 1, 100, 1), right = M.answer(null, 3, 100, 1);
  assert.equal(M.answer(wrong, 3, 100, 2), wrong); assert.equal(M.answer(right, 3, 100, 2), right);
  const missed = M.answer(right, 1, 100, 2); assert.equal(missed[7], 0); assert.equal(missed[2], 101);
});
test('a word is strong only after it was written on two different days', () => {
  const d = M.empty(); M.record(d, 'borrow', 'ch01', 'r', 3, 100, 1); assert.equal(M.level(d.words.borrow), 'growing');
  assert.deepEqual(M.due(d, 100), []); assert.deepEqual(M.due(d, 101).map(x => x.skill), ['l', 'p']);
  M.record(d, 'borrow', 'ch01', 'p', 3, 101, 2); M.record(d, 'borrow', 'ch01', 'p', 3, 101, 3); assert.equal(M.level(d.words.borrow), 'growing');
  M.record(d, 'borrow', 'ch01', 'p', 3, 104, 4); assert.equal(M.level(d.words.borrow), 'strong');
  M.record(d, 'borrow', 'ch01', 'l', 1, 104, 5); assert.equal(M.level(d.words.borrow), 'weak');
});
