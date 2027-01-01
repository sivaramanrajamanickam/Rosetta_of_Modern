/* Turns the beats of a chapter into comic panels. The people and most places come from studio-art.js; this file holds
   the places and objects of this story, the camera, and the rules that give a line its face when the script gives none.
   Pictures hold no story text: words stay on the page, where they can be coloured, tapped and resized. */
globalThis.COMIC = (() => {
const A = BQ.art, { R, C, T, INK } = A, FLOOR = 868;
const line = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`, G = (x, t = '') => `<g ${line} ${t}>${x}</g>`;
const word = (x, y, s, t, f = INK, e = '') => T(x, y, s, f, t, `text-anchor="middle" font-weight="800" ${e}`), many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const boards = (y, a, b) => R(0, y, 1600, 900 - y, a) + many(4, i => R(0, y + [0, 40, 100, 180][i], 1600, 4, b)) + many(9, i => `<path d="M${800 + (i - 4) * 180} ${y}L${800 + (i - 4) * 420} 900" stroke="${b}" stroke-width="4"/>`);

/* ---------- places of this story ---------- */
const crate = (x, y, w, h, c) => R(x, y - h, w, h, c, 4, line) + `<path d="M${x + 8} ${y - h / 2}h${w - 16}" stroke="${INK}" stroke-width="3" opacity=".35"/>`;
A.BG.room9 = ['Room 9', () => R(0, 0, 1600, 640, '#f0dfba') + R(0, 470, 1600, 170, '#b5793f') + R(0, 462, 1600, 14, '#8a5528') + many(20, i => R(i * 84, 484, 4, 156, '#99632f'))
  + G(R(120, 130, 330, 250, '#a9e1f5', 4) + `<path d="M285 130v250M120 255h330" stroke="#fff" stroke-width="12"/><path d="M104 384h362" stroke-width="12"/>`) + `<path d="M130 390L20 900H620L440 390Z" fill="#fff6cf" opacity=".28"/>`
  + G(R(560, 170, 400, 20, '#8a5528') + R(560, 330, 400, 20, '#8a5528')) + crate(580, 170, 90, 70, '#d8a566') + crate(690, 170, 120, 54, '#c18a4a') + many(7, i => R(840 + i * 16, 100 + i % 3 * 8, 14, 70 - i % 3 * 8, ['#c7402d', '#2f6fd0', '#f5b81f', '#3d8a54'][i % 4], 2, `stroke="${INK}" stroke-width="3"`)) + many(9, i => R(580 + i * 18, 262 + i % 4 * 6, 15, 68 - i % 4 * 6, ['#3d8a54', '#f5b81f', '#7b4bb3', '#c7402d', '#2f6fd0'][i % 5], 2, `stroke="${INK}" stroke-width="3"`)) + crate(800, 330, 140, 64, '#d8a566')
  + G(R(1080, 90, 280, 550, '#7d4a26', 4) + R(1106, 118, 100, 190, '#97602f', 3) + R(1234, 118, 100, 190, '#97602f', 3) + R(1106, 340, 100, 260, '#97602f', 3) + R(1234, 340, 100, 260, '#97602f', 3) + C(1332, 372, 12, 12, '#f5b81f')) + G(C(1220, 212, 56, 56, '#f5b81f')) + word(1220, 236, 70, '9') + boards(640, '#c98d52', '#a8703b')];
const shop = (x, w, c, top, sign) => R(x, 190, w, 450, c) + R(x, 180, w, 18, '#fff') + many(3, i => G(R(x + 26 + i * (w - 40) / 3, 230, (w - 40) / 3 - 14, 130, top, 60)) + `<path d="M${x + 26 + i * (w - 40) / 3 + ((w - 40) / 3 - 14) / 2} 232v126" stroke="${INK}" stroke-width="4"/>`) + R(x, 390, w, 52, '#fff8e8', 0, line) + word(x + w / 2, 428, 34, sign) + R(x + 24, 460, w - 48, 180, '#5b4636') + R(x + 40, 480, w - 80, 120, '#ffe9ad') + `<path d="M${x} 442h${w}l20 44h-${w + 40}z" fill="${top}" stroke="${INK}" stroke-width="4"/>`;
A.BG.street = ['Shop street', () => R(0, 0, 1600, 640, '#9fdcf4') + C(300, 90, 110, 36, '#fff') + C(1180, 70, 140, 40, '#fff') + shop(-20, 400, '#e9795d', '#17a2ab', 'KEDAI KERTAS') + shop(380, 400, '#f6c75a', '#3d8a54', 'ALAT TULIS') + shop(780, 400, '#7cc4a6', '#c7402d', 'KUNCI 钥匙') + shop(1180, 440, '#f2a7ad', '#2f6fd0', 'KOPITIAM') + R(0, 640, 1600, 70, '#d9d2c5') + R(0, 706, 1600, 194, '#77808c') + many(6, i => R(60 + i * 280, 800, 150, 14, '#fff'))];
A.BG.bus = ['Bus stop', () => R(0, 0, 1600, 640, '#9fdcf4') + C(260, 120, 130, 40, '#fff') + C(1400, 90, 120, 36, '#fff') + many(5, i => C(i * 400, 560, 260, 120, i % 2 ? '#4bb36c' : '#3da15d')) + R(0, 560, 1600, 80, '#6cc067')
  + G(R(330, 170, 940, 46, '#c7402d', 6) + R(370, 216, 26, 430, '#5f6d7a') + R(1204, 216, 26, 430, '#5f6d7a') + R(396, 250, 808, 250, '#d7f1f4', 0, 'opacity=".75"') + R(430, 540, 740, 30, '#a8683a', 6) + R(480, 570, 22, 76, '#5f6d7a') + R(1098, 570, 22, 76, '#5f6d7a')) + word(800, 206, 34, 'HENTIAN BAS', '#fff') + G(R(1370, 250, 18, 396, '#5f6d7a') + R(1310, 190, 140, 110, '#2f6fd0', 12)) + word(1380, 264, 54, 'BAS', '#fff') + R(0, 640, 1600, 90, '#d5d0c6') + R(0, 724, 1600, 176, '#77808c') + many(6, i => R(40 + i * 290, 810, 150, 14, '#f5b81f'))];
A.BG.home = ['Jun Wei’s room', () => R(0, 0, 1600, 640, '#8fb7cf') + R(0, 560, 1600, 80, '#6b94ae') + G(R(980, 110, 360, 280, '#20305e', 4) + C(1240, 190, 34, 34, '#fff3c4') + `<path d="M1160 110v280M980 250h360" stroke="#fff" stroke-width="12"/>`) + G(R(180, 180, 380, 20, '#a8683a')) + many(8, i => R(210 + i * 26, 108 + i % 3 * 8, 22, 72 - i % 3 * 8, ['#c7402d', '#f5b81f', '#fff', '#3d8a54'][i % 4], 2, `stroke="${INK}" stroke-width="3"`)) + G('<path d="M430 160l60-16 70-30-20 36 20 10-70 6-40 20z" fill="#fff"/>') + G(R(420, 560, 760, 34, '#c4844c', 6) + R(460, 594, 26, 180, '#a8683a') + R(1114, 594, 26, 180, '#a8683a') + '<path d="M1050 560v-90l60-50" fill="none" stroke-width="10"/><path d="M1070 440l70-60 40 60z" fill="#f5b81f"/>') + '<path d="M1090 450L880 560h330z" fill="#fff3a8" opacity=".5"/>' + boards(640, '#b98a5e', '#9a6e45')];

const tree = (x, w, y, c = '#8a5a34') => G(`<path d="M${x - w / 2} 700q${w * .2}-300 0-720h${w}q-${w * .2} 420 0 720q${w * .5} 26 ${w * .9} 30h-${w * 2.8}q${w * .7}-4 ${w * .9}-30z" fill="${c}"/>`), leafy = (y, c) => many(11, i => C(i * 160, y + (i % 3) * 22, 130, 84, c));
A.BG.forest = ['Forest trail', () => R(0, 0, 1600, 700, '#cdeccf') + many(8, i => R(60 + i * 210, 0, 46 + i % 3 * 16, 640, ['#a9cfa0', '#9cc595'][i % 2])) + C(300, 620, 420, 110, '#7fbf78') + C(1180, 620, 560, 120, '#74b56d') + R(0, 640, 1600, 260, '#5f9f58') + '<path d="M620 640q120 90-180 260h760q-200-150-330-260z" fill="#d6b483"/>'
  + tree(170, 120) + tree(1450, 140, 0, '#7d4f2c') + leafy(-10, '#3f8f4c') + leafy(-60, '#2f7a3f') + many(6, i => G(`<path d="M${40 + i * 300} 700q-30-60-60-60q40 0 60 40q0-60 30-84q0 50-10 84q30-40 60-30q-40 16-60 50z" fill="#3f8f4c"/>`, 'stroke-width="3"'))];
A.BG.waterfall = ['Waterfall', () => R(0, 0, 1600, 640, '#bfe6f5') + C(200, 120, 320, 190, '#4f9a57') + C(1420, 110, 330, 200, '#4f9a57') + R(0, 190, 560, 480, '#8d8f8a') + R(1040, 190, 560, 480, '#8d8f8a') + R(540, 120, 520, 540, '#6f726e')
  + G('<path d="M560 130q-60 120-20 260t-40 260h-500M1040 130q60 120 20 260t40 260h500" fill="none"/>') + '<path d="M620 110h360q30 260 20 560h-400q-10-300 20-560z" fill="#e9f8ff"/>' + many(7, i => `<path d="M${650 + i * 52} 130q${i % 2 ? 14 : -14} 250 0 520" stroke="#9fd6ee" stroke-width="${i % 2 ? 8 : 14}" fill="none"/>`)
  + R(0, 640, 1600, 260, '#58b6c9') + many(10, i => `<path d="M${i * 170 - 20} ${700 + i % 3 * 60}q40-16 80 0t80 0" stroke="#d3f2f7" stroke-width="7" fill="none"/>`) + C(800, 664, 290, 34, '#fff', 'opacity=".9"') + R(0, 800, 1600, 100, '#b9a98a') + many(7, i => G(C(90 + i * 240, 806 + i % 2 * 20, 74, 26, ['#a7a9a3', '#8d8f8a'][i % 2]), 'stroke-width="4"')) + leafy(-50, '#2f7a3f')];

/* ---------- objects: [drawing, middle x, middle y] in a scene ---------- */
const keyShape = (c, t = '') => G(`<circle cy="-60" r="46" fill="${c}"/><circle cy="-60" r="18" fill="#fff"/><path d="M-13 -16h26v130h36v24h-36v18h26v24h-52z" fill="${c}"/>${t}`);
const smallKey = (x, y, c) => `<g transform="translate(${x} ${y}) scale(.42)">${keyShape(c)}</g>`;
const wall = G(R(420, 90, 900, 370, '#8f623d', 10) + '<path d="M440 110h860M440 230h860M440 350h860" stroke-width="8"/>') + [0, 1, 2].map(r => many(12, i => smallKey(472 + i * 72, 156 + r * 120, ['#f5b81f', '#c9ced6', '#d98d4b'][(i + r) % 3]))).join('');
const fan = G('<path d="M800 868v-250" stroke-width="16"/><ellipse cx="800" cy="868" rx="80" ry="16" fill="#8d99a6"/><circle cx="800" cy="560" r="86" fill="#eef4f7"/><g fill="#17a2ab"><path d="M800 560q-70-20-50-62q40-20 50 62z"/><path d="M800 560q70-20 62 28q-20 36-62-28z"/><path d="M800 560q-20 70-62 44q-14-40 62-44z"/></g><circle cx="800" cy="560" r="16" fill="#ffd02e"/>');
const box = G('<rect x="900" y="742" width="210" height="122" rx="6" fill="#a8683a"/><path d="M892 742h226l-16-46H908z" fill="#c4844c"/><path d="M900 800h210"/><rect x="980" y="764" width="48" height="50" rx="6" fill="#e6b93f"/><path d="M990 764v-14q14-20 28 0v14" fill="none"/><circle cx="1004" cy="786" r="6" fill="#2a2140"/>') + word(1004, 852, 32, '1987');
const table = G(R(620, 640, 480, 30, '#c4844c', 6) + R(650, 670, 24, 196, '#a8683a') + R(1046, 670, 24, 196, '#a8683a'));
const map = G('<path d="M0 0l50 16 50-16 50 16v96l-50-16-50 16-50-16z" fill="#fff7df"/><path d="M50 16v96M100 0v96" stroke-width="3"/><path d="M16 70q40-40 70 0t50-30" fill="none" stroke="#e5304f" stroke-dasharray="10 8"/>', 'transform="translate(780 330) rotate(-14)"');
const letter = label => G('<path d="M0 0h170v104H0z" fill="#fff"/><path d="M0 0l85 60 85-60" fill="#f3efe4"/><path d="M34 0v-30h96V0" fill="#e07a8a"/><circle cx="82" cy="-14" r="8" fill="#fff" stroke-width="3"/>', 'transform="translate(735 762) rotate(-5)"') + word(820, 852, 30, label, INK, 'transform="rotate(-5 820 852)"'), envelope = letter('RM200');
const book = x => G(`<rect x="${x}" y="480" width="84" height="106" rx="6" fill="#2f6fd0" transform="rotate(-6 ${x + 42} 533)"/><path d="M${x + 16} 482l11 102" stroke="#fff" stroke-width="4"/>`);
const THINGS = {
  map, fan, box, envelope, table, keywall: wall, book: book(738), book2: book(752), book3: book(600),
  boards: G([0, 1, 2].map(i => R(860 + i * 26, 560 - i * 16, 190, 300, ['#fff', '#ffe9ad', '#d7f1f4'][i], 4)).reverse().join('')),
  photoboards: G([0, 1, 2].map(i => R(560 + i * 250, 430, 210, 420, ['#fff', '#ffe9ad', '#d7f1f4'][i], 4) + [0, 1, 2, 3].map(k => R(580 + i * 250 + k % 2 * 90, 456 + (k >> 1) * 130, 76, 96, ['#d9b98c', '#8fd3c8', '#e8c39a', '#b9aee0'][(i + k) % 4], 4)).join('') + `<path d="M${580 + i * 250} 736h166M${580 + i * 250} 770h120M${580 + i * 250} 804h150" stroke-width="6" opacity=".55"/>`).join('')),
  van: G('<path d="M640 800v-250q0-50 50-50h420q40 0 60 36l70 120q20 6 20 40v104z" fill="#5fae5a"/><path d="M640 690h616" /><path d="M1010 540h90q16 0 26 20l44 84h-160z" fill="#cfeefa"/>' + R(680, 540, 130, 100, '#cfeefa', 10) + R(840, 540, 130, 100, '#cfeefa', 10) + C(760, 806, 58, 58, '#2a2140') + C(760, 806, 24, 24, '#c9ced6') + C(1140, 806, 58, 58, '#2a2140') + C(1140, 806, 24, 24, '#c9ced6') + C(1236, 716, 16, 20, '#ffe9ad') + '<path d="M1180 770h76"/>'),
  rubbish: G('<path d="M1060 850q-20-70 20-90l-10-22h60l-10 22q44 20 24 90z" fill="#dfe6ea"/>' + R(880, 790, 40, 66, '#9fd6ee', 8) + R(890, 770, 20, 22, '#4f9fc4', 3) + '<path d="M960 856q-6-40 30-36l30 16q30 2 30 20z" fill="#c9503c"/>' + R(1180, 816, 70, 40, '#f5b81f', 6)),
  signboard: G(R(700, 560, 20, 300, '#8a5a34') + R(980, 560, 20, 300, '#8a5a34') + R(640, 420, 420, 190, '#fff', 8)) + word(850, 500, 46, 'WORK STARTS') + word(850, 568, 50, '30 DAYS', '#c7402d'),
  counter: G(R(860, 690, 620, 210, '#b9814f') + R(840, 664, 660, 34, '#d9a468', 6)) + smallKey(960, 646, '#f5b81f'),
  ball: G('<circle cx="800" cy="826" r="42" fill="#fff"/><path d="M800 806l19 14-7 22h-24l-7-22z" fill="#2a2140" stroke="none"/><path d="M800 806v-22M819 820l21-7M812 842l13 18M788 842l-13 18M781 820l-21-7" stroke-width="4"/>'),
  oil: G('<ellipse cx="820" cy="862" rx="46" ry="13" fill="#c98a00"/><path d="M806 858q12-6 24-2" stroke="#fff" fill="none"/>'),
  can: G('<path d="M1204 588h70v62h-70z" fill="#c9503c"/><path d="M1204 588l22-22h26l22 22z" fill="#d98d4b"/><path d="M1228 566l-40-34" stroke-width="7"/>'),
  bucket: G('<path d="M1010 764h130l-16 102h-98z" fill="#5b8fd6"/><path d="M1010 764q65-70 130 0" fill="none"/><ellipse cx="1075" cy="764" rx="65" ry="13" fill="#a9d8f2"/>'),
  board: G(R(380, 90, 840, 300, '#2f5d50', 8) + '<path d="M800 120v240" stroke="#fff"/>') + word(590, 180, 58, 'FACT', '#fff') + word(1010, 180, 58, 'GUESS', '#fff')
};
A.BG.keyshop = ['Key shop', () => R(0, 0, 1600, 640, '#d9a66b') + R(0, 500, 1600, 140, '#8f5a30') + `<g transform="translate(-260 0) scale(1.3 1.02)">${wall}</g>` + boards(640, '#a9774c', '#8a5c36')];
const BEHIND = new Set(['keywall', 'board', 'table', 'photoboards', 'van', 'signboard']); // seen behind the people
/* one object, large, around 0 0 and about 300 high */
const at = (k, x, y, s) => `<g transform="scale(${s}) translate(${-x} ${-y})">${THINGS[k]}</g>`, note = (c, n) => G(R(-170, -84, 340, 168, c, 10) + C(70, 0, 50, 58, '#fff', 'opacity=".55"')) + word(-80, 26, 74, n);
const lockBig = G('<path d="M-70 -30v-60q0-70 70-70t70 70v60" fill="none" stroke="#2a2140" stroke-width="46"/><path d="M-70 -30v-60q0-70 70-70t70 70v60" fill="none" stroke="#c9ced6" stroke-width="32"/>' + R(-120, -40, 240, 190, '#f5b81f', 20) + C(0, 34, 24, 24, INK) + '<path d="M0 40l-16 60h32z" fill="#2a2140"/>') + '<path d="M-94 -8q8-16 30-16" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/>';
const page = (c, rows) => G(R(-150, -165, 300, 330, c, 8) + many(6, i => `<path d="M-120 ${-110 + i * 46}h${rows[i % rows.length]}" stroke-width="6" opacity=".6"/>`));
const sketched = old => `<g transform="translate(0 10)" fill="none">${G('<path d="M-90 130q6-70 90-70t90 70" fill="none"/>' + C(0, -20, 62, 68, 'none') + (old ? '<path d="M-62 -30q0-66 62-66t62 66q-20-34-62-34t-62 34z" fill="#fff"/>' + C(-26, -22, 20, 18, 'none') + C(26, -22, 20, 18, 'none') + '<path d="M-6 -22h12M-54 6q8 8 4 18M54 6q-8 8-4 18"/>' : '<path d="M-62 -30q0-66 62-66t62 66q-20-34-62-34t-62 34z" fill="#4a3a30"/>') + '<path d="M-26 -24v7M26 -24v7M-26 14q26 24 52 0" fill="none"/>' + R(-34, 84, 68, 48, old ? 'none' : '#fff3c4', 8) + '<path d="M-20 84v-14q0-20 20-20t20 20v14" fill="none"/>')}</g>`;
const SHOWN = {
  map: at('map', 840, 370, 2.1), fan: at('fan', 800, 640, 1), box: at('box', 1005, 780, 1.7), envelope: at('envelope', 820, 800, 1.7), oldletter: `<g transform="scale(1.7) translate(-820 -800)">${letter('1987')}</g>`, clubmoney: `<g transform="scale(1.7) translate(-820 -800)">${letter('CLUB')}</g>`, ball: at('ball', 800, 826, 3.2), oil: at('oil', 820, 862, 3), can: at('can', 1234, 595, 2.2), keywall: at('keywall', 870, 275, .85), lock: lockBig,
  table: at('table', 860, 720, 1) + `<path d="M-60 -90h120" stroke="${INK}" stroke-width="5" stroke-dasharray="14 12"/><path d="M-60 -90v-70h120v70" fill="none" stroke="${INK}" stroke-width="5" stroke-dasharray="14 12"/>`,
  coin: G(C(0, 0, 130, 130, '#c9ced6') + C(0, 0, 104, 104, '#e4e8ec')) + word(0, 26, 82, '20'),
  notebook: G(R(-130, -165, 260, 330, '#2f6fd0', 12, 'transform="rotate(-6)"') + '<path d="M-96 -156l34 326" stroke="#fff" stroke-width="8"/>' + R(-34, -90, 130, 70, '#fff', 6, 'transform="rotate(-6)"')),
  key: `<g transform="rotate(28) scale(.98)">${keyShape('#d98d4b')}</g>` + G(R(10, -140, 170, 76, '#fff7df', 10, 'transform="rotate(8)"')) + word(98, -82, 50, '1987', '#c7402d', 'transform="rotate(8)"'),
  shinykey: `<g transform="rotate(28)">${keyShape('#f5b81f')}</g>`,
  keyring: G(C(0, -90, 84, 84, 'none', 'stroke="#2a2140" stroke-width="26"') + C(0, -90, 84, 84, 'none', 'stroke="#c9ced6" stroke-width="14"')) + [-64, -32, 0, 34, 66].map((a, i) => `<g transform="translate(${a * 1.1} ${10 - Math.abs(a) * .5}) rotate(${-a * .55}) scale(${i === 3 ? .5 : .82})">${`<g transform="translate(0 90)">${keyShape(i === 3 ? '#d98d4b' : ['#f5b81f', '#c9ced6'][i % 2])}</g>`}</g>`).join(''),
  budget: page('#fffbe6', [90, 130, 110]) + word(80, -92, 40, '90', '#c7402d') + word(80, 0, 40, '50', '#c7402d') + word(80, 92, 40, '30', '#c7402d'),
  receipt: G('<path d="M-100 -165h200v320l-25-18-25 18-25-18-25 18-25-18-25 18-25-18-25 18z" fill="#fff"/><path d="M-70 -110h140M-70 -60h90M-70 -10h110"/>') + word(0, 90, 58, 'RM75', '#c7402d'),
  four: [[-60, -60, -12], [-20, -20, -5], [20, 20, 3], [60, 60, 9]].map(([x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r})">${note('#e07a8a', '10')}</g>`).join(''),
  five: `<g transform="rotate(-7) scale(1.1)">${note('#7cc48e', '5')}</g>`, page: page('#fffbe6', [220, 190, 230, 150]),
  pen: `<g transform="rotate(38)">${G(R(-20, -170, 40, 250, '#4f6fc4', 8) + '<path d="M-20 80h40l-20 60z" fill="#fff7df"/>' + R(-20, -170, 40, 44, '#17131f', 8))}</g>`,
  sketch: page('#fffbe6', [0]) .replace(/<path d="M-120[^>]*>/g, '') + sketched(false), sketchold: page('#fffbe6', [0]).replace(/<path d="M-120[^>]*>/g, '') + sketched(true),
  bell: G('<path d="M-110 90q30-30 30-110q0-100 80-110q80 10 80 110q0 80 30 110z" fill="#f5b81f"/><path d="M-130 90h260v26h-260z" fill="#d99a12"/><path d="M0 -130v-34"/>' + C(0, 136, 24, 24, '#8a5528')),
  drop: G('<path d="M0 -150q110 130 110 200a110 110 0 0 1-220 0q0-70 110-200z" fill="#6ec3ee"/><path d="M-60 60q6 50 52 58" stroke="#fff" stroke-width="12" fill="none"/>'),
  bag: G('<path d="M-60 -96v-30q0-36 60-36t60 36v30" fill="none" stroke-width="12"/>' + R(-130, -100, 260, 250, '#17a2ab', 30) + R(-96, 10, 192, 110, '#0f7f87', 18) + R(-16, -2, 32, 34, '#f5b81f', 6)),
  openbox: G('<path d="M-160 -40l-20-110h360l-20 110z" fill="#8a5528"/>' + R(-160, -40, 320, 180, '#a8683a', 8) + R(-140, -40, 280, 34, '#4d2f1a') + '<path d="M-160 50h320"/>') + `<g transform="translate(0 -66) rotate(-6) scale(.9)">${G(R(-95, -52, 190, 104, '#f2dfa4', 4) + '<path d="M-95 -52l95 62 95-62" fill="none"/>')}${word(0, 42, 30, '1987')}</g>`,
  greenmap: G(R(-185, -150, 370, 300, '#f3e4b8', 6) + '<path d="M-62 -150v300M62 -150v300" stroke-width="3" opacity=".4"/><path d="M-150 110q40-90 90-50t70-60 60-70 60-20" fill="none" stroke="#2f8f4e" stroke-width="9" stroke-dasharray="20 14"/><path d="M116 -110l34 34M150 -110l-34 34" stroke="#2f8f4e" stroke-width="10"/><path d="M-20 60l22-50 22 50zM30 84l22-50 22 50zM-90 -20l22-50 22 50z" fill="#8fc98a"/>'),
  form: page('#fff', [200, 160, 210]) + word(60, 140, 40, '✓', '#3d8a54'), newnote: page('#fff', [0]).replace(/stroke-width="6" opacity="\.6"/g, '') + many(5, i => `<path d="M-116 ${-104 + i * 46}q14-16 28 0t28 0 28 0 28 0${i % 2 ? '' : ' 28 0 28 0'}" stroke="#2f8f4e" stroke-width="7" fill="none" stroke-linecap="round"/>`) + word(80, 140, 54, 'M.', '#2f8f4e'),
  budget100: page('#fffbe6', [90, 130, 110]) + word(74, -92, 40, '100', '#c7402d') + word(80, 0, 40, '60', '#c7402d') + word(80, 92, 40, '40', '#c7402d'),
  plug: G('<path d="M0 -40v-60q0-60 80-60h90" fill="none" stroke-width="16"/>' + R(-60, -46, 120, 110, '#4f6fc4', 16) + R(-36, 64, 20, 66, '#e4e8ec', 4) + R(16, 64, 20, 66, '#e4e8ec', 4)) + G('<path d="M-130 120l-34 20M130 120l34 20M-120 60h-40M120 60h40" stroke="#f5b81f" stroke-width="10"/>'),
  ants: G('<path d="M-190 70h380" stroke="#d6b483" stroke-width="34"/>') + [-130, 0, 130].map(x => G(C(x - 30, 44, 22, 16, '#3a2c24') + C(x, 40, 16, 13, '#3a2c24') + C(x + 28, 38, 18, 15, '#3a2c24') + `<path d="M${x - 24} 56l-10 22M${x} 52v26M${x + 20} 52l10 24" stroke-width="4"/><path d="M${x - 40} 10q40-70 90-20q-40 40-90 20z" fill="#5fae5a"/>`)).join(''),
  hornbill: G('<path d="M-60 150q-60-120 10-190q30-40 80-30q50 14 46 70q0 110-70 190z" fill="#2a2140"/><path d="M-52 150l-26 30h70l14-44z" fill="#fff"/><path d="M40 -60q100-20 140 50q-70-10-132 16z" fill="#f5d46a"/><path d="M30 -70q10-60 86-52q24 6 20 30q-40-10-92 24z" fill="#e9795d"/>' + C(34, -42, 13, 13, '#fff') + C(36, -42, 5, 5, INK) + '<path d="M-44 20q-20 60 10 110" stroke="#fff" fill="none"/>') + G('<path d="M-190 164h380" stroke="#8a5a34" stroke-width="22"/>'),
  redcross: G('<path d="M-130 180q24-180 0-360h260q-24 180 0 360z" fill="#8a5a34"/><path d="M-80 -150q14 140-6 300M86 -150q-14 150 6 300" stroke-width="4" opacity=".5" fill="none"/>') + '<path d="M-62 -70L62 70M62 -70L-62 70" stroke="#e5304f" stroke-width="34" stroke-linecap="round"/><path d="M62 74v34M-62 74v22" stroke="#e5304f" stroke-width="12" stroke-linecap="round"/>',
  tin: G(R(-150, -60, 300, 170, '#9fb4c0', 14) + R(-162, -96, 324, 52, '#c3d2da', 12) + '<path d="M-60 70q-20-70 30-86q40-10 46 26l44 6-44 14q-6 36-40 46z" fill="#2a2140"/><path d="M16 -4l46 4-44 16z" fill="#f5b81f"/>'),
  sign: at('signboard', 850, 560, .95),
  photo: G(R(-120, -165, 250, 330, '#fff', 4) + R(-98, -143, 206, 250, '#d9b98c') + '<path d="M130 -165l-18 40 14 36-20 44 18 50-16 46 20 44-14 70h40v-330z" fill="#8fd3c8" stroke="none"/><path d="M130 -165l-18 40 14 36-20 44 18 50-16 46 20 44-14 70" fill="none"/>'
    + '<path d="M-70 107q4-92 70-92t70 92z" fill="#f7efdc"/>' + C(0, -40, 48, 52, '#e8c39a') + '<path d="M-50 -46q-2-58 50-58t50 58q-22-26-50-26t-50 26z" fill="#3a2c24"/><path d="M-20 -38v8M20 -38v8M-20 -14q20 20 40 0" fill="none"/>' + R(-34, 52, 68, 50, '#f5b81f', 8) + '<path d="M-20 52v-16q0-20 20-20t20 20v16" fill="none" stroke-width="9"/>') + word(-4, 148, 34, '1987', '#8a5528'),
  coins: [[-90, 70], [0, 84], [92, 66], [-46, 20], [48, 14], [0, -40], [-120, -30], [116, -40]].map(([x, y], i) => `<g transform="translate(${x} ${y})">${G(C(0, 0, 50, 50, i % 3 ? '#e4e8ec' : '#f5d46a') + C(0, 0, 38, 38, 'none', 'stroke-width="3"'))}${word(0, 14, 36, i % 3 ? '50' : '20')}</g>`).join(''),
  door: G(R(-130, -170, 260, 340, '#ffe9ad') + '<path d="M-130 -170l170 40v330l-170 -30z" fill="#7d4a26"/>' + C(14, 40, 11, 11, '#f5b81f')) + G(C(-46, -40, 34, 36, '#f5b81f')) + word(-46, -20, 50, '9')
};

/* ---------- faces for lines the script leaves open ---------- */
const FEEL = [[/\b(sorry|apologi[sz]e|my fault)\b/, 'sad', 'sorry'], [/\b(ha ha|funny|joke)\b/, 'laugh'], [/\b(well done|amazing|perfect|we are rich)\b/, 'laugh', 'cheer'], [/\b(stop|wrong|how dare)\b.*!/, 'angry', 'point'], [/\b(oh no|gone|disappeared|help)\b/, 'surprised'], [/\b(afraid|scared|worried|trouble)\b/, 'worried'], [/^(hello|good morning|welcome|goodbye)\b/, 'happy', 'wave'], [/\b(thank|great|good idea|glad)\b/, 'happy']];
function feel(l, c) { const t = l.en.toLowerCase(), f = FEEL.find(x => x[0].test(t)); return f ? { expr: f[1], pose: f[2] || c.pose } : l.kind === 'thought' ? { expr: c.expr === 'neutral' ? 'think' : c.expr, pose: c.pose } : /!$/.test(t) && c.expr === 'neutral' ? { expr: 'happy', pose: c.pose } : c; }

/* ---------- from lines to panels ---------- */
/* A panel holds one line, or two that belong together: a caption with the words that follow it, or a short question with its short answer. */
function panels(scene, lines) {
  const out = [], beats = scene.beats, size = l => l.en.split(' ').length, no = l => l.id.slice(-3); let b = beats[0], last = null;
  for (const l of lines) {
    const own = beats.find(x => x.line === no(l)), prev = last && last.lines.at(-1), n = last ? last.lines.length : 0; if (own) b = own;
    const joins = n === 1 && !(own && /^(show|wide)/.test(own.shot)) && !last.shot.startsWith('show') && !(own && own.sound)
      && ((prev.kind === 'narration' && l.kind !== 'narration' && size(prev) <= 14) || (prev.kind === 'speech' && l.kind === 'speech' && size(prev) <= 7 && size(l) <= 7));
    if (joins && l.kind !== 'narration') { last.lines.push(l); last.beat = b; if (own && own.shot) last.shot = own.shot; if (prev.who !== l.who && prev.kind === 'speech') last.shot = 'two'; continue; }
    last = { lines: [l], beat: b, shot: own ? own.shot : '', sound: own ? own.sound : '', fresh: own ? own.set : [] }; out.push(last);
  }
  out.forEach((p, i) => { if (!p.shot) p.shot = p.lines.at(-1).kind === 'narration' ? (i % 3 ? 'two' : 'wide') : p.lines.at(-1).kind === 'thought' || i % 2 ? 'close' : 'two'; p.full = p.shot === 'wide' || p.shot === 'group'; });
  /* Two small panels share a row. A small one left alone takes the whole row. */
  let open = null; out.forEach((p, i) => { if (p.full) { if (open) open.full = true; open = null; } else if (open) { const w = i % 4 < 2; open.span = w ? 'a' : 'b'; p.span = w ? 'b' : 'a'; open = null; } else open = p; }); if (open) open.full = true;
  return out;
}

/* ---------- the camera ---------- */
const TINT = { morning: ['#ffd27a', .14], evening: ['#ff7a3c', .22], night: ['#131a4f', .5] }, TOP = { classroom: '#d6f3ee', corridor: '#fdf3da', store: '#7f7fa1', room9: '#f0dfba', home: '#8fb7cf', keyshop: '#d9a66b', forest: '#2f7a3f', waterfall: '#2f7a3f' };
const tall = id => { const b = (BQ.PEOPLE[id] || { look: {} }).look.build; return b === 'young' ? 530 : 575; };
const data = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
const pack = (svg, heads) => ({ svg, heads, get src() { return data(svg); } });
function sfx(t, x, y, k) { return `<g transform="translate(${x} ${y}) rotate(-8) scale(${k})"><g class="sfx">${T(0, 0, 92, '#ffd02e', t, `text-anchor="middle" font-weight="900" stroke="${INK}" stroke-width="16" paint-order="stroke" stroke-linejoin="round"`)}</g></g>`; }
/* w and h: size of the panel on the page. free: how much of its top belongs to the words. Returns the picture and where each speaker's head is, in page units. */
function draw(p, w, h, free) {
  const art = h - free;
  if (p.shot.startsWith('show ')) {
    const k = Math.min(art / 400, w / 440), W = w / k, H = h / k, cy = H - art / k / 2;
    const rays = many(26, i => { const a = i * Math.PI / 13; return i % 2 ? '' : `<path d="M${W / 2} ${cy}L${W / 2 + Math.cos(a) * 2400} ${cy + Math.sin(a) * 2400}L${W / 2 + Math.cos(a + .24) * 2400} ${cy + Math.sin(a + .24) * 2400}Z" fill="#fff" opacity=".38"/>`; }), hue = ['#8fd6cc', '#ffcf5c', '#f3a183', '#9fc3ee'][p.lines[0].id.charCodeAt(p.lines[0].id.length - 2) % 4];
    return pack(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${w}" height="${h}">${R(0, 0, W, H, hue)}<g class="rays">${rays}</g><g transform="translate(${W / 2} ${cy})"><g class="shown">${SHOWN[p.shot.slice(5)]}</g></g>${p.sound ? sfx(p.sound, W / 2, H - 30, Math.min(1, W / (p.sound.length * 74))) : ''}</svg>`, {});
  }
  const b = p.beat, talk = p.lines.filter(l => l.kind !== 'narration'), cast = b.cast.map(c => { const l = talk.findLast(x => x.who === c.id); return l && !p.fresh.includes(c.id) ? { ...c, ...feel(l, c) } : c; }), named = c => p.lines.some(l => l.kind === 'narration' && l.en.includes(BQ.PEOPLE[c.id].name.split(' ').slice(...(c.id === 'jun' ? [1] : [0, 1])).join(' ')));
  let on = p.full && p.shot !== 'close' && p.shot !== 'two' ? cast : cast.filter(c => talk.some(l => l.who === c.id));
  if (!on.length) on = cast.filter(c => p.fresh.includes(c.id)); if (!on.length) on = cast.filter(named); if (!on.length) on = p.shot === 'close' ? cast.filter(c => c.id === 'jun').concat(cast).slice(0, 1) : cast;
  if (p.shot === 'two' && on.length === 1 && cast.length > 1) { const near = cast.filter(c => c !== on[0]).sort((x, y) => Math.abs(x.x - on[0].x) - Math.abs(y.x - on[0].x))[0]; if (Math.abs(near.x - on[0].x) < 760) on = [on[0], near]; }
  if (!on.length) on = [{ x: 800, id: '' }];
  const xs = on.map(c => c.x), high = Math.max(...on.map(c => tall(c.id))), close = p.shot === 'close' && on.length === 1, y0 = FLOOR - high - 14, y1 = close ? y0 + 350 : p.shot === 'wide' ? 900 : on.length > 1 ? 800 : y0 + 430, pad = close ? 150 : 175;
  let x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad; if (p.shot === 'wide' && x1 - x0 < 1000) { const m = (x0 + x1) / 2; x0 = m - 500; x1 = m + 500; }
  let k = Math.min(w / (x1 - x0), art / (y1 - y0)); k = Math.max(k, w / 1600); const W = w / k, H = h / k, X = Math.max(0, Math.min(1600 - W, (x0 + x1) / 2 - W / 2)), low = Math.min(900, y0 + art / k), Y = low - H;
  const back = b.things.filter(t => BEHIND.has(t)).map(t => THINGS[t]).join(''), front = b.things.filter(t => !BEHIND.has(t)).map(t => THINGS[t]).join(''), base = A.BG[b.place] || A.BG.classroom;
  A.BG.now = ['', () => base[1]() + back];
  const tint = TINT[b.light], roof = Y < 0 ? R(0, Y - 5, 1600, 6 - Y, TOP[b.place] || '#9fdcf4') + (tint ? R(0, Y - 5, 1600, 5 - Y, tint[0], 0, `opacity="${tint[1]}"`) : '') : '';
  const inner = A.scene({ bg: 'now', time: b.light, cast, props: [], fx: '' }, BQ.PEOPLE) + roof + front + (p.sound ? sfx(p.sound, X + W * .5, Math.min(low - 40 / k, low - 30), Math.min(1.6, W / (p.sound.length * 74))) : '');
  return pack(A.svg(inner, `${X} ${Y} ${W} ${H}`, `width="${w}" height="${h}"`), Object.fromEntries(cast.map(c => [c.id, (c.x - X) * k])));
}
/* A picture without words, for the cover and the chapter cards. */
const still = (beat, w, h, shot = 'group') => draw({ shot, full: shot !== 'close' && shot !== 'two', beat: { things: [], light: 'day', ...beat }, fresh: [], lines: [{ id: 'x-000', kind: 'narration', en: '', who: '' }], sound: '' }, w, h, 0).src;
const face = (id, expr = 'happy') => { const L = BQ.PEOPLE[id]; return L ? data(A.face(L.look, expr).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" ')) : ''; };
return { panels, draw, still, face };
})();
