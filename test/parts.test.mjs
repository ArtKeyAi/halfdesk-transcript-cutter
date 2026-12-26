import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { CLEAN, cleanRoom } from '../suite/lib/clean.mjs';
import { scribe } from '../suite/lib/cloud.mjs';
import { preferences, slugOf } from '../suite/lib/desk.mjs';
import { assFile, edlFile, srtFile } from '../suite/lib/export.mjs';
import { settleWords, speechSpans, threshold } from '../suite/lib/sound.mjs';
import { parseCues, parseWords } from '../suite/lib/transcript.mjs';
import { compile, cutTitle, newCut, partFiles, PLATFORMS, wordsOffer } from '../suite/dashboard/lib/cut.mjs';

test('SRT and VTT cues become words that share the cue by length', () => {
  const v = parseCues('\uFEFFWEBVTT\n\n1\n00:00:01,000 --> 00:00:03,000\n<i>Hello</i> there\n\n00:04.500 --> 00:05.500 align:start\nBye &amp; thanks\n');
  assert.deepEqual(v.map((x) => x.t), ['Hello', 'there', 'Bye', '&', 'thanks']);
  assert.ok(Math.abs(v[1].e - 3) < 1e-9 && v[0].s === 1 && v[2].s === 4.5);
});
test('word times are read from Whisper, whisper.cpp and ElevenLabs shapes', () => {
  assert.equal(parseWords({ segments: [{ words: [{ word: ' Hi', start: 0, end: 1 }] }] }).words[0].t, 'Hi');
  assert.deepEqual(parseWords({ transcription: [{ tokens: [{ text: '[_BEG_]', offsets: { from: 0, to: 0 } }, { text: ' work', offsets: { from: 0, to: 300 } }, { text: 'shop', offsets: { from: 300, to: 700 } }] }] }).words, [{ t: 'workshop', s: 0, e: 0.7 }]);
  assert.deepEqual(parseWords({ words: [{ text: 'Hi', start: 0, end: 1, type: 'word' }, { text: ' ', start: 1, end: 2, type: 'spacing' }] }).words.length, 1);
});
test('the threshold sits between the room and the voice, and a hum alone is not speech', () => {
  const talk = [...Array(500).fill(-65), ...Array(500).fill(-18)];
  const t = threshold(talk);
  assert.ok(t.speech && t.threshold > -65 && t.threshold < -18);
  assert.equal(threshold(Array(500).fill(-50)).speech, false);
  assert.deepEqual(speechSpans({ step: 0.01, ...t, db: talk }), [[5, 10]]);
});
test('a word stretched into the pause before it is put back on its sound', () => {
  const db = [...Array(100).fill(-70), ...Array(60).fill(-15), ...Array(100).fill(-70), ...Array(60).fill(-15)];
  const v = settleWords([{ t: 'One', s: 0.2, e: 1.6 }, { t: 'two', s: 1.6, e: 3.2 }], { step: 0.01, ...threshold(db), db });
  assert.deepEqual(v.map((x) => [x.s, x.e]), [[1, 1.6], [2.6, 3.2]]);
});
test('a word that ends before its sound does is carried to the end of it', () => {
  const db = [...Array(100).fill(-70), ...Array(80).fill(-15), ...Array(100).fill(-70)];
  const v = settleWords([{ t: 'Hello', s: 1.05, e: 1.5 }], { step: 0.01, ...threshold(db), db });
  assert.deepEqual([v[0].s, v[0].e], [1, 1.8]);
});
test('a caption is text: braces and backslashes never become commands', () => {
  const r = compile([{ t: '{\\p1}hi', s: 0, e: 1 }], newCut({ pacing: 'leave' }), 2, 30);
  const line = assFile(r, PLATFORMS.reels, 'clean').split('\n').find((l) => l.startsWith('Dialogue'));
  assert.ok(line.endsWith('(/p1)hi'));
});
test('SRT times and EDL timecodes add up to the cut', () => {
  const v = [{ t: 'One.', s: 1, e: 2 }, { t: 'Two.', s: 5, e: 6 }];
  const r = compile(v, newCut(), 10, 25);
  assert.match(srtFile(r), /^1\n00:00:00,200 --> /);
  const last = edlFile(r, 'Tïtle', 'a.mov').trim().split('\n').filter((l) => /^\d{3} /.test(l)).at(-1).split(' ').at(-1);
  const [, , s, f] = last.split(':').map(Number);
  assert.equal(s * 25 + f, r.frames);
});
test('preferences come from the file, over the defaults', () => {
  const p = preferences('---\nplatform: YouTube\npacing: Leave them\ncaptions: "Word by word"\nvoice: "Off"\n---\nNotes: x\n');
  assert.deepEqual([p.platform, p.captions, p.voice, p.pacing], ['youtube', 'word by word', 'off', 'leave']);
});
test('a drop: footage is imported whatever its case, and anything else is left in the inbox', () => {
  assert.deepEqual(partFiles(['inbox/IMG_0042.MOV', 'inbox/talk.srt', 'inbox/a.b.Mp4', 'inbox/mp4', 'inbox/memo.wav']), { footage: ['inbox/IMG_0042.MOV', 'inbox/a.b.Mp4', 'inbox/memo.wav'], rest: ['inbox/talk.srt', 'inbox/mp4'] });
  // the desk takes drops itself: without this in the app, a drop only copies the file and no clip appears
  assert.match(readFileSync(new URL('../suite/dashboard/App.tsx', import.meta.url), 'utf8'), /<DropFootage \/>/);
});
test('words are offered for anything with sound, because a noisy room hides a voice from the meter', () => {
  assert.deepEqual([wordsOffer(true, 900), wordsOffer(false, 900), wordsOffer(false, 0)], ['speech', 'unsure', 'silent']);
});
test('every popup has room around its text: the kit gives a popover none', () => {
  let seen = 0;
  for (const folder of ['components', 'pages']) for (const name of readdirSync(new URL(`../suite/dashboard/${folder}/`, import.meta.url))) {
    const text = readFileSync(new URL(`../suite/dashboard/${folder}/${name}`, import.meta.url), 'utf8');
    for (const [tag] of text.matchAll(/<PopoverContent[^>]*/g)) { seen++; assert.match(tag, /className="[^"]*\bp-[3-6]\b/, `${name}: ${tag}`); }
  }
  assert.equal(seen, 4);
});
test('cleaning takes the room down behind a voice, and leaves the voice, its timing and its length alone', () => {
  const dir = mkdtempSync(join(tmpdir(), 'clean-')), rate = 48000, frames = rate * 6 + 777;
  const talks = (i) => Math.floor(i / rate) % 2 === 1; // seconds 1, 3 and 5
  const make = (noise, voice) => { let seed = 7; const b = Buffer.alloc(frames * 4); for (let i = 0; i < frames; i++) for (const c of [0, 1]) { seed = (seed * 16807) % 2147483647; b.writeInt16LE(Math.round(32767 * (noise * (seed / 1073741823.5 - 1) + (talks(i) ? voice * Math.sin((2 * Math.PI * (c ? 440 : 660) * i) / rate) : 0))), i * 4 + c * 2); } return b; };
  const level = (b, c, from, to) => { let sum = 0; for (let i = from; i < to; i++) sum += (b.readInt16LE(i * 4 + c * 2) / 32768) ** 2; return 10 * Math.log10(sum / (to - from)); };
  try {
    writeFileSync(join(dir, 'in.raw'), make(0.03, 0.2));
    for (const [name, least] of [['medium', 11], ['strong', 16]]) {
      const out = readFileSync(cleanRoom(join(dir, 'in.raw'), join(dir, `${name}.raw`), CLEAN[name])), was = readFileSync(join(dir, 'in.raw'));
      assert.equal(out.length, was.length);
      for (const c of [0, 1]) {
        assert.ok(level(was, c, rate * 2.4, rate * 2.9) - level(out, c, rate * 2.4, rate * 2.9) > least, `${name}: the room goes down`);
        assert.ok(Math.abs(level(was, c, rate * 3.3, rate * 3.8) - level(out, c, rate * 3.3, rate * 3.8)) < 0.6, `${name}: the voice keeps its level`);
      }
      // the same tone at the same moment: a shift of a few samples would turn it against the original
      let along = 0, all = 0;
      for (let i = rate * 3.3; i < rate * 3.8; i++) { along += was.readInt16LE(i * 4) * out.readInt16LE(i * 4); all += was.readInt16LE(i * 4) ** 2; }
      assert.ok(along / all > 0.93 && along / all < 1.02, `${name}: ${along / all}`);
    }
    writeFileSync(join(dir, 'none.raw'), Buffer.alloc(rate * 4));
    assert.ok(readFileSync(cleanRoom(join(dir, 'none.raw'), join(dir, 'still.raw'), CLEAN.strong)).every((v) => v === 0));
    writeFileSync(join(dir, 'tiny.raw'), make(0.03, 0.2).subarray(0, 40));
    assert.equal(readFileSync(cleanRoom(join(dir, 'tiny.raw'), join(dir, 'small.raw'), CLEAN.medium)).length, 40);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('a cut is called what the person named it, in any alphabet', () => {
  assert.deepEqual([{ name: 'main' }, { name: 'the-reveal' }, { name: 'cut-2', title: 'نسخة قصيرة' }, { name: 'main', title: 'Full talk' }, { name: 'short', title: ' ' }, null].map(cutTitle), ['Main cut', 'the reveal', 'نسخة قصيرة', 'Full talk', 'short', 'Main cut']);
});
test('names become safe folders in any script', () => {
  assert.equal(slugOf('  Café: Take #2 (final).mov'), 'cafe-take-2-final-mov');
  assert.equal(slugOf('../../etc'), 'etc');
  assert.equal(slugOf('日本語'), 'clip');
});
test('ElevenLabs: the request it gets, the words it returns, and what each refusal says', async () => {
  const seen = [];
  const server = createServer((req, res) => {
    const parts = [];
    req.on('data', (d) => parts.push(d));
    req.on('end', () => {
      seen.push({ key: req.headers['xi-api-key'], url: req.url, body: Buffer.concat(parts).toString('latin1') });
      if (req.headers['xi-api-key'] !== 'good') { res.writeHead(401); return res.end('{}'); }
      res.end(JSON.stringify({ language_code: 'en', words: [{ text: 'Hi', start: 0, end: 0.4, type: 'word' }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const file = join(mkdtempSync(join(tmpdir(), 'cloud-')), 's.mp3');
  writeFileSync(file, 'sound');
  try {
    assert.equal((await scribe(file, { key: 'good', language: 'en', base })).words[0].t, 'Hi');
    assert.equal(seen[0].url, '/v1/speech-to-text');
    assert.match(seen[0].body, /scribe_v2/);
    await assert.rejects(scribe(file, { key: 'bad', base }), /didn't accept the key/);
    await assert.rejects(scribe(file, { key: '', base }), /needs its key/);
  } finally { server.close(); }
});
test('the skills state the same platform numbers as the table the exports use', () => {
  const doc = readFileSync(new URL('../suite/skills/export-and-check/SKILL.md', import.meta.url), 'utf8');
  for (const p of Object.values(PLATFORMS)) if (p.w) assert.match(doc, new RegExp(`\\| ${p.short} \\| ${p.w}×${p.h} \\|.*${p.lufs} LUFS`));
});
