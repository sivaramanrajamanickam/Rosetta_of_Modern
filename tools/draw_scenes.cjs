/* Draws the pictures of a chapter with the art code of English Quest Studio, so the characters look the same in both.
   Only the finished pictures are kept here. Run: node tools/draw_scenes.cjs <folder of studio_english_practical> */
globalThis.window = globalThis;
const fs = require('fs'), path = require('path'), studio = path.resolve(process.argv[2] || '../studio_english_practical');
for (const f of ['core', 'art', 'anime', 'world']) require(path.join(studio, 'js', f + '.js'));
const BQ = globalThis.BQ, A = BQ.art, chars = Object.fromEntries(BQ.CAST.map(c => [c.id, c]));
const who = (id, x, pose, expr, flip) => ({ id: 'ch:' + id, x, pose, expr, flip: !!flip });
const ink = 'stroke="#2a2140" stroke-width="5" stroke-linejoin="round"';
const fan = `<g ${ink}><path d="M800 868v-250" stroke-width="16"/><ellipse cx="800" cy="868" rx="80" ry="16" fill="#8d99a6"/><circle cx="800" cy="560" r="86" fill="#eef4f7"/><g fill="#17a2ab"><path d="M800 560q-70-20-50-62q40-20 50 62z"/><path d="M800 560q70-20 62 28q-20 36-62-28z"/><path d="M800 560q-20 70-62 44q-14-40 62-44z"/></g><circle cx="800" cy="560" r="16" fill="#ffd02e"/></g>`;
const box = `<g ${ink}><rect x="900" y="742" width="210" height="122" rx="6" fill="#a8683a"/><path d="M892 742h226l-16-46H908z" fill="#c4844c"/><path d="M900 800h210" /><rect x="980" y="764" width="48" height="50" rx="6" fill="#e6b93f"/><path d="M990 764v-14q14-20 28 0v14" fill="none"/><circle cx="1004" cy="786" r="6" fill="#2a2140"/></g><text x="1004" y="850" font-family="sans-serif" font-weight="700" font-size="32" text-anchor="middle" fill="#2a2140">1987</text>`;
const book = `<g ${ink}><rect x="562" y="560" width="78" height="100" rx="6" fill="#2f6fd0" transform="rotate(8 600 610)"/><path d="M578 562l-13 94" stroke="#fff" stroke-width="4"/></g>`;
const map = `<g ${ink} transform="translate(780 330) rotate(-14)"><path d="M0 0l50 16 50-16 50 16v96l-50-16-50 16-50-16z" fill="#fff7df"/><path d="M50 16v96M100 0v96" stroke-width="3"/><path d="M16 70q40-40 70 0t50-30" fill="none" stroke="#e5304f" stroke-width="5" stroke-dasharray="10 8"/></g>`;
const SCENES = {
  sc01: ['corridor', 'morning', [who('jun', 430, 'shrug', 'worried'), who('aiman', 1150, 'walk', 'surprised', 1)], map],
  sc02: ['classroom', 'morning', [who('jun', 480, 'point', 'worried'), who('salmah', 1180, 'hips', 'happy', 1)], fan],
  sc03: ['classroom', 'day', [who('jun', 300, 'idle', 'worried'), who('mei', 620, 'hold', 'happy'), who('kavi', 1000, 'hips', 'angry'), who('aiman', 1330, 'shrug', 'laugh', 1)], ''],
  sc04: ['store', 'day', [who('mei', 420, 'think', 'think'), who('jun', 740, 'idle', 'surprised'), who('din', 1290, 'idle', 'sad', 1)], box],
  sc05: ['gate', 'evening', [who('mei', 520, 'hold', 'happy'), who('jun', 1080, 'wave', 'happy', 1)], book]
};
const out = path.join(__dirname, '..', 'site', 'art');
for (const [id, [bg, time, cast, extra]] of Object.entries(SCENES)) {
  fs.writeFileSync(path.join(out, `ch01-${id}.svg`), A.svg(A.scene({ bg, time, loc: '', cast, props: [] }, chars, {}) + extra));
}
