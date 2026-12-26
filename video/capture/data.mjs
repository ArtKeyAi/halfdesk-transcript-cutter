// Works out the film's words, waveform and cut lengths with the suite's own cutting code, so every number on screen is real.
import fs from 'node:fs';
import { compile, gapKey, newCut, strikeWords } from '../../suite/dashboard/lib/cut.mjs';
const dir = new URL('../../suite/clips/small-plane/', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, dir)));
const { words } = read('words.json'), levels = read('levels.json'), D = 75.067;
const states = []; let cut = { ...newCut(), pacing: 'leave' };
const add = (name) => { const c = compile(words, cut, D, 30); states.push({ name, seconds: +c.seconds.toFixed(3), ranges: c.ranges.map((r) => [r.s, r.e, r.at].map((n) => +n.toFixed(3))) }); };
const out = (a, b) => { cut = strikeWords(words, cut, a, b); };
add('raw'); out(18, 25); add('repeat'); out(40, 40); add('um');
out(71, 84); add('strike8'); out(0, 6); add('strike1'); cut = { ...cut, pacing: 'natural' }; add('natural'); out(133, 133); add('fillers'); out(90, 102); add('later');
console.log(states.map((s) => `${s.name} ${s.seconds}`).join('\n'));
fs.writeFileSync(new URL('../src/data.json', import.meta.url), JSON.stringify({ duration: D, words, loud: levels.loud, db: levels.db.map(Math.round), states }));
