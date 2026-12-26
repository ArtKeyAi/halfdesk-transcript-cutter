import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as c from '../suite/dashboard/lib/cut.mjs';

const w = (t, s, e) => ({ t, s, e });
// one sentence with a 1 s pause, a filler, then a second sentence; 10 s in all
const words = [w('One', 1, 1.4), w('two.', 1.5, 2), w('Um,', 3, 3.3), w('three', 3.4, 4), w('four.', 4.1, 5), w('Five', 5.2, 6), w('six.', 6.1, 7)];
const cut = (over = {}) => ({ ...c.newCut(), ...over });
const near = (a, b, tol = 0.034) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

test('with pauses left alone and nothing struck, the cut is the whole recording', () => {
  const r = c.compile(words, cut({ pacing: 'leave' }), 10, 30);
  assert.equal(r.seconds, 10);
  assert.equal(r.joins.length, 0);
});
test('natural pauses: 1 s becomes 0.4 s, the lead 0.2 s, the tail 0.4 s, worked out by hand', () => {
  // kept: 0.8–2.2 and 2.8–7.4 = 1.4 + 4.6
  const r = c.compile(words, cut(), 10, 30);
  near(r.seconds, 6.0);
  assert.deepEqual(r.ranges.map((x) => [x.a, x.b]), [[24, 66], [84, 222]]);
});
test('a pause shorter than the limit is not touched', () => {
  assert.equal(c.compile(words, cut(), 10, 30).joins.filter((j) => j.after === 4).length, 0);
});
test('striking a sentence takes its words and its spare silence, and leaves one join', () => {
  const r = c.compile(words, c.strikeWords(words, cut({ pacing: 'leave' }), 2, 4), 10, 30);
  const struckJoins = r.joins.filter((j) => j.kind === 'strike');
  assert.equal(struckJoins.length, 1);
  assert.ok(r.words.every((x) => ![2, 3, 4].includes(x.i)));
  near(r.seconds, 10 - (5 + 0.2 - 0.0 - 2 - 0.2 - 0.2), 0.07); // 2.2–5.0 goes: 0.2 s kept after "two.", 0.2 s before "Five"
});
test('every range is on whole frames and lands where the one before ends', () => {
  const r = c.compile(words, c.strikeWords(words, cut(), 2, 2), 10, 29.97);
  let at = 0;
  for (const x of r.ranges) { assert.ok(Number.isInteger(x.a) && Number.isInteger(x.b) && x.b > x.a); near(x.at, at, 1e-9); at += (x.b - x.a) / 29.97; }
  near(r.seconds, at, 1e-9);
});
test('everything struck is an empty cut, not a broken one', () => {
  const r = c.compile(words, c.strikeWords(words, cut(), 0, 6), 10, 30);
  assert.equal(r.seconds, 0);
  assert.equal(r.ranges.length, 0);
  assert.equal(c.clock(r.seconds), '0:00.0');
});
test('striking then bringing back is where it started', () => {
  const start = cut();
  assert.deepEqual(c.restoreWords(words, c.strikeWords(words, start, 1, 4), 1, 4).strikes, start.strikes);
});
test('bringing back the middle of a strike leaves both ends out', () => {
  const r = c.restoreWords(words, c.strikeWords(words, cut(), 0, 6), 3, 3);
  assert.deepEqual(c.struck(words, r.strikes).map(Boolean), [true, true, true, false, true, true, true]);
});
test('an agent cannot strike what the person brought back, and the person can', () => {
  let k = c.strikeWords(words, cut(), 2, 4, 'agent', 'tangent');
  k = c.restoreWords(words, k, 3, 3, 'you');
  k = c.strikeWords(words, k, 0, 6, 'agent');
  assert.equal(c.struck(words, k.strikes)[3], null);
  k = c.strikeWords(words, k, 3, 3, 'you');
  assert.ok(c.struck(words, k.strikes)[3]);
});
test('strikes are times, so they survive a new transcript with other word breaks', () => {
  const k = c.strikeWords(words, cut(), 2, 4);
  const again = [w('One', 1, 1.4), w('two.', 1.5, 2), w('Umthree', 3, 4), w('four.', 4.1, 5), w('Five', 5.2, 6), w('six.', 6.1, 7)];
  assert.deepEqual(c.struck(again, k.strikes).map(Boolean), [false, false, true, true, false, false]);
});
test('a pause set by hand wins over the pacing, and never grows past what was recorded', () => {
  const r = c.compile(words, cut({ gaps: { '2.00': 0.1 } }), 10, 30);
  near(r.gaps.find((g) => g.after === 1).keep, 0.1, 1e-9);
  near(c.compile(words, cut({ gaps: { '2.00': 99 } }), 10, 30).gaps.find((g) => g.after === 1).keep, 1, 1e-9);
});
test('source time to cut time and back', () => {
  const r = c.compile(words, c.strikeWords(words, cut(), 2, 4), 10, 30);
  const to = c.mapper(r.ranges), back = c.unmapper(r.ranges);
  for (const t of [0.9, 1.7, 5.5, 6.9]) near(back(to(t)), t, 1e-6);
  near(to(3.5), r.joins.find((j) => j.kind === 'strike').at, 1e-6); // a struck moment lands on its join
});
test('sentences end at a full stop, a long pause and forty words', () => {
  assert.deepEqual(c.sentences(words).map((s) => s.text), ['One two.', 'Um, three four.', 'Five six.']);
  assert.equal(c.sentences([w('left', 0, 1), w('hanging', 1, 2), w('It', 3.6, 4)]).length, 2);
  assert.equal(c.sentences(Array.from({ length: 81 }, (_, i) => w('a', i, i + 0.9))).length, 3);
});
test('fillers are found by language, and a language without a list loses nothing', () => {
  assert.deepEqual(c.fillers(words), [2]);
  assert.deepEqual(c.fillers([w('er', 0, 0.2)], 'no'), []);
  assert.deepEqual(c.fillers([w('Ummm', 0, 0.2), w('umbrella', 1, 2)]), []);
});
const say = (...lines) => { let t = 0; return lines.flatMap((l) => { const out = l.split(' ').map((x) => { const y = w(x, t, t + 0.3); t += 0.32; return y; }); t += 0.9; return out; }); };
test('the same line said again is found, with the apology between', () => {
  const v = say('White vinegar will take that off overnight.', 'Actually, let me say that again.', 'Plain white vinegar will take that off overnight.');
  assert.deepEqual(c.retakes(v).map((r) => [r.first, r.second, r.lose]), [[0, 2, [0, 1]]]);
});
test('lines that only share a few words are not takes of each other', () => {
  assert.deepEqual(c.retakes(say('I went to the market on Monday.', 'You went to the bank on Friday with cash.', 'There it is.', 'And there it is.')), []);
});
test('a line repeated a minute later is a chorus, not a retake', () => {
  const a = say('White vinegar will take that off.'), b = a.map((x) => ({ ...x, s: x.s + 60, e: x.e + 60 }));
  assert.deepEqual(c.retakes([...a, ...b]), []);
});
test('captions: at most two lines, no word alone when it can be shared, never overlapping', () => {
  const v = say('In the morning, rinse it, dry it, and rub in a little oil before you put it all away.');
  const r = c.compile(v, cut({ pacing: 'leave' }), 12, 30);
  const q = c.cues(r, { chars: 18 });
  for (const [i, x] of q.entries()) {
    assert.ok(x.words.reduce((n, y) => n + y.t.length + 1, -1) <= 36 + 1);
    assert.ok(x.words.length > 1);
    if (q[i + 1]) assert.ok(x.e <= q[i + 1].s + 1e-9);
  }
  assert.equal(q.flatMap((x) => x.words).length, v.length);
});
test('the crop keeps the platform shape inside the picture, on even numbers', () => {
  assert.deepEqual(c.cropBox(1920, 1080, 1080, 1920, 0.5), { x: 656, y: 0, w: 606, h: 1080 });
  for (const x of [0, 0.3, 1]) { const b = c.cropBox(1921, 1081, 1080, 1920, x); assert.ok(b.x >= 0 && b.x + b.w <= 1921 && [b.x, b.y, b.w, b.h].every((n) => n % 2 === 0)); }
  assert.deepEqual(c.cropBox(1280, 720, 1920, 1080), { x: 0, y: 0, w: 1280, h: 720 });
  // a tall phone clip moves up and down, and a zoom gives room both ways: always inside, always even, always the right shape
  assert.deepEqual([0, 0.5, 1].map((y) => c.cropBox(1080, 2400, 1080, 1920, 0.5, y).y), [0, 240, 480]);
  assert.deepEqual(c.cropBox(1080, 1920, 1080, 1920, 1, 0, 2), { x: 540, y: 0, w: 540, h: 960 });
  for (const [w, h] of [[1921, 1081], [478, 850], [1080, 2400]]) for (const x of [0, 0.37, 1]) for (const y of [0, 0.61, 1]) for (const z of [1, 1.33, 3, 9]) for (const [pw, ph] of [[1080, 1920], [1920, 1080], [1080, 1080]]) { const b = c.cropBox(w, h, pw, ph, x, y, z); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h && [b.x, b.y, b.w, b.h].every((n) => n % 2 === 0) && Math.abs(b.w / b.h - pw / ph) < 0.04, JSON.stringify([w, h, x, y, z, b])); }
});
test('the clock never rounds up, shows hours, and has no NaN or -0', () => {
  assert.equal(c.clock(59.99), '0:59.9');
  assert.equal(c.clock(3661.25), '1:01:01.2');
  assert.equal(c.clock(NaN), '0:00.0');
  assert.equal(c.clock(-0.0001), '0:00.0');
  assert.equal(c.clock(0.3), '0:00.3');
});
test('sentence numbers: lists and ranges, and a plain refusal for the rest', () => {
  assert.deepEqual(c.numbers('3, 5-7 3', 9), [3, 5, 6, 7]);
  for (const bad of ['0', '10', '7-5', 'two', '1;2']) assert.throws(() => c.numbers(bad, 9));
});
test('a damaged cut file opens as a usable cut', () => {
  for (const bad of [null, 7, 'x', { strikes: 'no', gaps: 4, frame: { x: 9 } }, { strikes: [{ s: 3, e: 1 }, null, { s: 1, e: 2 }], pacing: 'fast' }]) { const r = c.readCut(bad); assert.ok(r.frame.x >= 0 && r.frame.x <= 1 && c.PACING[r.pacing]); }
  assert.equal(c.readCut({ strikes: [{ s: 3, e: 1 }, { s: 1, e: 2 }] }).strikes.length, 1);
});
test('the fingerprint changes with anything that changes the file, and with nothing else', () => {
  const f = (k) => c.fingerprint(c.compile(words, k, 10, 30), k), a = cut();
  assert.equal(f(a), f(structuredClone(a)));
  for (const k of [c.strikeWords(words, a, 5, 5), { ...a, frame: { fit: 'blur', x: 0.5 } }, { ...a, voice: 'strong' }, { ...a, captions: 'none' }, { ...a, punch: true }]) assert.notEqual(f(k), f(a));
});
test('joins close to a word are the ones cut into sound', () => {
  const db = Array.from({ length: 1000 }, (_, i) => (i >= 300 && i < 330 ? -15 : -70));
  const j = (from, to) => ({ from, to });
  assert.equal(c.tightJoins([j(3.1, 6), j(5, 8)], { step: 0.01, threshold: -45, db }).length, 1);
});
test('an hour of speech compiles in well under a second', () => {
  const v = Array.from({ length: 10000 }, (_, i) => w(i % 9 ? 'word' : 'word.', i * 0.36, i * 0.36 + 0.3));
  let k = cut();
  for (let i = 0; i < 9000; i += 45) k = { ...k, strikes: [...k.strikes, { s: v[i].s, e: v[i + 9].e, by: 'you' }] };
  const t = performance.now();
  c.compile(v, k, 3600, 30);
  assert.ok(performance.now() - t < 300);
});
test('a cut from before crops could move or zoom is still the same cut, so its exports are not called old', () => {
  const old = { ...c.newCut(), frame: { fit: 'crop', x: 0.3 } };
  assert.deepEqual(c.readCut(JSON.parse(JSON.stringify(old))).frame, { fit: 'crop', x: 0.3 });
  assert.deepEqual(c.readCut({ frame: { fit: 'crop', x: 0.3, y: 0.2, zoom: 1.5 } }).frame, { fit: 'crop', x: 0.3, y: 0.2, zoom: 1.5 });
  assert.deepEqual(c.readCut({ frame: { fit: 'crop', x: 7, y: -2, zoom: 50 } }).frame, { fit: 'crop', x: 1, y: 0, zoom: 3 });
  assert.deepEqual(c.frameOf({ fit: 'pad', x: 0.5, y: 0.5, zoom: 1 }), { fit: 'pad', x: 0.5 });
});
test('what the three pages put into one file is said in words', () => {
  const words = [{ t: 'One.', s: 0, e: 1 }, { t: 'Two.', s: 2, e: 3 }], cut = { ...c.newCut({ voice: 'strong' }), strikes: [{ s: 2, e: 3, by: 'you' }], frame: { fit: 'crop', x: 0.5, zoom: 1.5 } };
  assert.deepEqual(c.partsOf(cut, c.compile(words, cut, 4, 30), c.PLATFORMS.reels), { script: '1 strike, natural pauses', frame: 'Cropped at 150%, word-by-word captions', sound: 'Strong clean-up, loudness set' });
  assert.equal(c.partsOf(cut, c.compile(words, cut, 4, 30), null).frame, null);
});
