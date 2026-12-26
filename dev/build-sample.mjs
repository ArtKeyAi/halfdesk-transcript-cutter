// Builds suite/sample/ from dev/footage/ by running the suite's own actions in a scratch copy. Usage: node dev/build-sample.mjs
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { makeBench, project } from '../test/bench.mjs';

const b = makeBench();
const go = async (...a) => { const r = await b.run(...a); if (r.code) throw new Error(`${a[0]}: ${r.err}`); console.log(a[0], r.result); return r; };
const edit = (path, fn) => { const p = b.path(path); writeFileSync(p, `${JSON.stringify(fn(JSON.parse(readFileSync(p, 'utf8'))))}\n`); };
for (const f of ['small-plane.mp4', 'one-stone.mp4', 'shavings-phone.mp4', 'small-plane.words.json', 'one-stone.words.json']) cpSync(`${project}/dev/footage/${f}`, b.path('inbox', f));
await go('import-clip');
await go('attach-transcript', ['small-plane', 'small-plane.words.json']);
await go('attach-transcript', ['one-stone', 'one-stone.words.json']);
edit('clips/small-plane/cuts/main.json', (c) => ({ ...c, frame: { fit: 'crop', x: 0.73 } }));
await go('strike', ['small-plane', 'main', '3', 'cut', 'Said again right after']);
await go('new-cut', ['small-plane', 'main', 'the-reveal']);
await go('strike', ['small-plane', 'the-reveal', '1-2,5-14,19-20', 'cut', 'Not part of the reveal']);
await go('tidy', ['one-stone', 'main', 'true', 'true', 'natural']);
await Promise.all([go('export-clip', ['small-plane', 'the-reveal', 'reels']), go('export-clip', ['small-plane', 'main', 'x']), go('export-clip', ['one-stone', 'main', 'linkedin'])]);
await go('strike', ['small-plane', 'main', '8', 'cut', 'A tangent: it leaves the story']);
await Promise.all([go('check-sound', ['small-plane', 'main']), go('check-sound', ['one-stone', 'main']), go('check-sound', ['shavings-phone', 'main'])]);
b.rows.recipes = [
  { name: 'Talking head to vertical', platforms: 'reels, shorts, tiktok', retakes: true, fillers: true, pacing: 'snappy', fit: 'crop', captions: 'word by word', voice: 'medium', punch: true },
  { name: 'Full length for YouTube', platforms: 'youtube', retakes: true, fillers: true, pacing: 'natural', fit: 'blur', captions: 'none', voice: 'light', punch: false },
  { name: 'Sound only', platforms: 'podcast', retakes: true, fillers: true, pacing: 'natural', fit: 'crop', captions: 'none', voice: 'medium', punch: false },
];
b.rows.batch = [
  { clip: 'small-plane', recipe: 'Full length for YouTube', cut: 'main', status: 'waiting' },
  { clip: 'one-stone', recipe: 'Sound only', cut: 'main', status: 'waiting' },
];
b.rows.cuts.find((c) => c.name === 'the-reveal').note = 'Four pounds, and the first shaving';
const out = `${project}/suite/sample`;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(b.path('clips'), `${out}/clips`, { recursive: true });
cpSync(b.path('exports'), `${out}/exports`, { recursive: true });
const strip = ({ id, ...row }) => row;
writeFileSync(`${out}/rows.json`, `${JSON.stringify(Object.fromEntries(['clips', 'cuts', 'exports', 'recipes', 'batch'].map((k) => [k, (b.rows[k] ?? []).map(strip)])), null, 1)}\n`);
const files = execFileSync('find', [out, '-type', 'f']).toString().trim().split('\n').map((f) => [statSync(f).size, f.slice(out.length)]).sort((x, y) => y[0] - x[0]);
console.log(files.slice(0, 8), `${(files.reduce((n, f) => n + f[0], 0) / 1048576).toFixed(1)} MB`);
b.done();
