/* Copies the drawing code of English Quest Studio and the looks of our people into one file for the app.
   The app then draws every comic panel itself, so a new chapter needs no picture files. Run after a change in either: node tools/take_art.cjs <folder of studio_english_practical> */
const fs = require('fs'), path = require('path'), studio = path.resolve(process.argv[2] || '../studio_english_practical'), root = path.join(__dirname, '..');
const js = n => fs.readFileSync(path.join(studio, 'js', n + '.js'), 'utf8').trim(), people = JSON.parse(fs.readFileSync(path.join(root, 'content', 'characters.json'))).characters;
const looks = Object.fromEntries(Object.entries(people).map(([k, c]) => [k, { name: c.name, zh: c.zh, role: c.role, look: c.look, voice: c.voice }]));
fs.writeFileSync(path.join(root, 'site', 'studio-art.js'), `/* Made by tools/take_art.cjs from English Quest Studio. Do not edit here. */\nglobalThis.BQ = { WORLD: { sign: 'ST AIDAN’S' } };\n${js('art')}\n${js('anime')}\nBQ.PEOPLE = ${JSON.stringify(looks)};\n`);
