/* Draws the pictures of a chapter with the art code of English Quest Studio, so the characters look the same in both.
   Only the finished pictures are kept here. Run: node tools/draw_scenes.cjs <folder of studio_english_practical> */
globalThis.window = globalThis;
const fs = require('fs'), path = require('path'), studio = path.resolve(process.argv[2] || '../studio_english_practical');
for (const f of ['core', 'art', 'anime', 'world']) require(path.join(studio, 'js', f + '.js'));
const BQ = globalThis.BQ, A = BQ.art, chars = Object.fromEntries(BQ.CAST.map(c => [c.id, c]));
const goh = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'characters.json'))).characters.goh;
chars['ch:goh'] = { id: 'ch:goh', type: 'char', v: 1, st: 'approved', d: { ...goh, voice: { g: 'm' } } }; // our own character, not in the studio
const who = (id, x, pose, expr, flip) => ({ id: 'ch:' + id, x, pose, expr, flip: !!flip });
const ink = 'stroke="#2a2140" stroke-width="5" stroke-linejoin="round"';
const fan = `<g ${ink}><path d="M800 868v-250" stroke-width="16"/><ellipse cx="800" cy="868" rx="80" ry="16" fill="#8d99a6"/><circle cx="800" cy="560" r="86" fill="#eef4f7"/><g fill="#17a2ab"><path d="M800 560q-70-20-50-62q40-20 50 62z"/><path d="M800 560q70-20 62 28q-20 36-62-28z"/><path d="M800 560q-20 70-62 44q-14-40 62-44z"/></g><circle cx="800" cy="560" r="16" fill="#ffd02e"/></g>`;
const box = `<g ${ink}><rect x="900" y="742" width="210" height="122" rx="6" fill="#a8683a"/><path d="M892 742h226l-16-46H908z" fill="#c4844c"/><path d="M900 800h210" /><rect x="980" y="764" width="48" height="50" rx="6" fill="#e6b93f"/><path d="M990 764v-14q14-20 28 0v14" fill="none"/><circle cx="1004" cy="786" r="6" fill="#2a2140"/></g><text x="1004" y="850" font-family="sans-serif" font-weight="700" font-size="32" text-anchor="middle" fill="#2a2140">1987</text>`;
const book = `<g ${ink}><rect x="562" y="560" width="78" height="100" rx="6" fill="#2f6fd0" transform="rotate(8 600 610)"/><path d="M578 562l-13 94" stroke="#fff" stroke-width="4"/></g>`;
const map = `<g ${ink} transform="translate(780 330) rotate(-14)"><path d="M0 0l50 16 50-16 50 16v96l-50-16-50 16-50-16z" fill="#fff7df"/><path d="M50 16v96M100 0v96" stroke-width="3"/><path d="M16 70q40-40 70 0t50-30" fill="none" stroke="#e5304f" stroke-width="5" stroke-dasharray="10 8"/></g>`;
const envelope = `<g ${ink} transform="translate(735 742) rotate(-5)"><path d="M0 0h170v104H0z" fill="#fff"/><path d="M0 0l85 60 85-60" fill="#f3efe4"/><path d="M34 0v-30h96V0" fill="#e07a8a"/><circle cx="82" cy="-14" r="8" fill="#fff" stroke-width="3"/></g><text x="820" y="832" font-family="sans-serif" font-weight="700" font-size="30" text-anchor="middle" fill="#2a2140" transform="rotate(-5 820 832)">RM200</text>`;
const key = (x, y, c, n = 1) => `<g transform="translate(${x} ${y}) scale(${n})" stroke="#2a2140" stroke-width="4"><circle r="17" fill="${c}"/><circle r="6" fill="#fff"/><path d="M-5 16h10v52h14v9H5v8h10v9H-5z" fill="${c}"/></g>`;
const wall = `<g ${ink}><rect x="420" y="90" width="900" height="370" rx="10" fill="#8f623d"/><path d="M440 110h860M440 230h860M440 350h860" stroke-width="8"/></g>` + [0, 1, 2].flatMap(r => Array.from({ length: 12 }, (_, i) => key(472 + i * 72, 134 + r * 120, ['#e6b93f', '#c9ced6', '#d98d4b'][(i + r) % 3], .92))).join('');
const counter = `<g ${ink}><rect x="860" y="690" width="620" height="210" fill="#b9814f"/><rect x="840" y="664" width="660" height="34" rx="6" fill="#d9a468"/></g>${key(960, 634, '#e6b93f', .5)}`;
const ball = `<g ${ink}><circle cx="800" cy="826" r="42" fill="#fff"/><path d="M800 806l19 14-7 22h-24l-7-22z" fill="#2a2140" stroke="none"/><path d="M800 806v-22M819 820l21-7M812 842l13 18M788 842l-13 18M781 820l-21-7" stroke-width="4"/></g>`;
const book2 = `<g ${ink}><rect x="752" y="480" width="84" height="106" rx="6" fill="#2f6fd0" transform="rotate(-6 794 533)"/><path d="M768 482l11 102" stroke="#fff" stroke-width="4"/></g>`;
const book3 = book2.replace('<g ', '<g transform="translate(-210 0)" ');
const drop = `<g ${ink}><ellipse cx="820" cy="850" rx="46" ry="13" fill="#e8b92c"/><path d="M806 846q12-6 24-2" stroke="#fff" fill="none"/></g>`;
const can = `<g ${ink}><path d="M1204 588h70v62h-70z" fill="#c9503c"/><path d="M1204 588l22-22h26l22 22z" fill="#d98d4b"/><path d="M1228 566l-40-34" stroke-width="7"/></g>`;
const board = `<g ${ink}><rect x="380" y="90" width="840" height="300" rx="8" fill="#2f5d50"/><path d="M800 120v240" stroke="#fff" stroke-width="4"/></g><g font-family="sans-serif" font-weight="700" font-size="58" text-anchor="middle" fill="#fff"><text x="590" y="180">FACT</text><text x="1010" y="180">GUESS</text></g><g font-family="sans-serif" font-size="34" text-anchor="middle" fill="#ffe9a8"><text x="590" y="250">oil by the door</text><text x="590" y="300">oil on the lock</text><text x="1010" y="250">He took it!</text></g>`;
/* chapter-scene: [place, light, people, drawn in front, drawn behind the people] */
const SCENES = {
  'ch01-sc01': ['corridor', 'morning', [who('jun', 430, 'shrug', 'worried'), who('aiman', 1150, 'walk', 'surprised', 1)], map],
  'ch01-sc02': ['classroom', 'morning', [who('jun', 480, 'point', 'worried'), who('salmah', 1180, 'hips', 'happy', 1)], fan],
  'ch01-sc03': ['classroom', 'day', [who('jun', 300, 'idle', 'worried'), who('mei', 620, 'hold', 'happy'), who('kavi', 1000, 'hips', 'angry'), who('aiman', 1330, 'shrug', 'laugh', 1)], ''],
  'ch01-sc04': ['store', 'day', [who('mei', 420, 'think', 'think'), who('jun', 740, 'idle', 'surprised'), who('din', 1290, 'idle', 'sad', 1)], box],
  'ch01-sc05': ['gate', 'evening', [who('mei', 520, 'hold', 'happy'), who('jun', 1080, 'wave', 'happy', 1)], book],
  'ch02-sc01': ['corridor', 'morning', [who('jun', 560, 'point', 'worried'), who('mei', 1060, 'wave', 'happy', 1)], book2],
  'ch02-sc02': ['store', 'day', [who('jun', 250, 'idle', 'worried'), who('kavi', 560, 'think', 'think'), who('salmah', 1030, 'point', 'happy', 1), who('aiman', 1340, 'cheer', 'laugh', 1)], envelope],
  'ch02-sc03': ['store', 'day', [who('jun', 210, 'idle', 'sad'), who('kavi', 460, 'hips', 'surprised'), who('aiman', 740, 'point', 'happy'), who('goh', 1200, 'hips', 'neutral', 1)], counter, wall],
  'ch02-sc04': ['store', 'day', [who('mei', 330, 'think', 'think'), who('goh', 700, 'shrug', 'sad'), who('din', 1330, 'idle', 'sad', 1)], box],
  'ch02-sc05': ['field', 'evening', [who('jun', 520, 'idle', 'sad'), who('aiman', 1100, 'wave', 'happy', 1)], ball],
  'ch03-sc01': ['store', 'morning', [who('jun', 300, 'idle', 'sad'), who('mei', 640, 'think', 'worried'), who('kavi', 980, 'hips', 'think'), who('aiman', 1320, 'shrug', 'surprised', 1)], ''],
  'ch03-sc02': ['corridor', 'day', [who('jun', 230, 'idle', 'worried'), who('mei', 560, 'point', 'surprised'), who('din', 1330, 'idle', 'neutral', 1)], drop + can],
  'ch03-sc03': ['classroom', 'day', [who('jun', 140, 'idle', 'sad'), who('salmah', 390, 'hips', 'neutral'), who('aiman', 1330, 'point', 'angry', 1)], '', board],
  'ch03-sc04': ['store', 'evening', [who('jun', 420, 'idle', 'surprised'), who('din', 770, 'point', 'sad', 1)], box + book3],
  'ch03-sc05': ['corridor', 'evening', [who('jun', 330, 'hold', 'sad'), who('mei', 660, 'idle', 'surprised', 1), who('kavi', 930, 'shrug', 'surprised', 1), who('aiman', 1330, 'walk', 'sad')], book3.replace('-210 0', '-464 -10')]
};
const out = path.join(__dirname, '..', 'site', 'art');
for (const [id, [bg, time, cast, front, behind = '']] of Object.entries(SCENES)) {
  const scene = props => A.scene({ bg, time, loc: '', cast: props, props: [] }, chars, {});
  let art = scene(cast);
  if (behind) { const empty = scene([]); let i = 0; while (i < empty.length && empty[i] === art[i]) i++; i = art.lastIndexOf('<g', i); art = art.slice(0, i) + behind + art.slice(i); }
  fs.writeFileSync(path.join(out, `${id}.svg`), A.svg(art + front));
}
