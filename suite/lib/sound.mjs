// The sound: how loud it is every hundredth of a second, where someone speaks, and the finished track. The clean-up
// chains and the two-pass loudness come from ffmpeg-skill (MIT); so does the rule that quiet room tone is never raised.
import { closeSync, openSync, readSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { CLEAN, cleanRoom } from './clean.mjs';
import { ffmpeg } from './ff.mjs';

export const STEP = 0.01;
export const RATE = 48000;
const db = (x) => (x > 0 ? 20 * Math.log10(x) : -90);
const at = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? -90;

/** The level per 10 ms in whole dBFS, with the threshold that tells speech from the room for this recording. */
export async function measureLevels(path, { raw = false } = {}) {
  const size = 160;
  const out = [];
  let rest = Buffer.alloc(0);
  await ffmpeg([...(raw ? RAW : []), '-i', path, '-vn', '-ac', '1', '-ar', '16000', '-af', 'aresample=async=1:first_pts=0', '-f', 's16le', '-'], {
    onChunk(chunk) {
      const all = rest.length ? Buffer.concat([rest, chunk]) : chunk;
      const n = Math.floor(all.length / 2 / size);
      for (let k = 0; k < n; k++) {
        let sum = 0;
        for (let i = 0; i < size; i++) { const v = all.readInt16LE((k * size + i) * 2) / 32768; sum += v * v; }
        out.push(Math.max(-90, Math.round(db(Math.sqrt(sum / size)))));
      }
      rest = Buffer.from(all.subarray(n * size * 2));
    },
  });
  return { step: STEP, ...threshold(out), db: out };
}
export function threshold(levels) {
  const sorted = [...levels].sort((a, b) => a - b);
  const floor = at(sorted, 0.1), loud = at(sorted, 0.95);
  // digital silence between takes would put the floor at -90: the threshold still never goes under -60
  return { floor, loud, threshold: Math.round(Math.min(-30, Math.max(-60, floor + 0.35 * (loud - floor)))), speech: loud - floor >= 14 && loud > -45 };
}

/** Where someone speaks: runs over the threshold, with gaps under `join` seconds closed and blips dropped. */
export function speechSpans(levels, { join: close = 0.3, least = 0.12 } = {}) {
  if (!levels.speech) return [];
  const spans = [];
  let open = -1;
  for (let i = 0; i <= levels.db.length; i++) {
    const on = i < levels.db.length && levels.db[i] > levels.threshold;
    if (on && open < 0) open = i;
    if (!on && open >= 0) { spans.push([open * levels.step, i * levels.step]); open = -1; }
  }
  const out = [];
  for (const [s, e] of spans) { const last = out[out.length - 1]; if (last && s - last[1] < close) last[1] = e; else out.push([s, e]); }
  return out.filter(([s, e]) => e - s >= least);
}

/**
 * Words whose times were stretched into the pause beside them, put back on the sound. Speech engines do this often: a
 * word is said to start half a second before it does. Each word keeps the side of a silence where most of it lies.
 */
export function settleWords(words, levels) {
  const spans = speechSpans(levels, { join: 0.18, least: 0.03 });
  if (spans.length === 0) return words;
  const quiet = [];
  let from = 0;
  for (const [s, e] of spans) { if (s - from >= 0.18) quiet.push([from, s]); from = e; }
  quiet.push([from, Infinity]);
  let q = 0;
  const out = words.map((w) => ({ ...w }));
  for (const w of out) {
    while (q > 0 && quiet[q - 1][1] > w.s) q--;
    while (q < quiet.length && quiet[q][1] <= w.s) q++;
    for (let k = q; k < quiet.length && quiet[k][0] < w.e; k++) {
      const [a, b] = quiet[k];
      const left = Math.max(0, a - w.s), right = Math.max(0, w.e - b);
      if (left === 0 && right === 0) continue; // all of it in the quiet: too faint to move
      if (left >= right) w.e = Math.max(w.s + 0.03, a); else w.s = Math.min(w.e - 0.03, b);
    }
  }
  // and the other way round: engines also end a word before its sound does. The first and last word of a stretch of
  // sound reach to its edges, so a short pause after them never clips them.
  let first = 0;
  for (const [a, b] of spans) {
    while (first < out.length && (out[first].s + out[first].e) / 2 < a) first++;
    let last = first;
    while (last < out.length && (out[last].s + out[last].e) / 2 <= b) last++;
    if (last === first) continue;
    const head = out[first], tail = out[last - 1];
    if (head.s > a && head.s - a <= 0.5 && (first === 0 || out[first - 1].e <= a)) head.s = a;
    if (tail.e < b && b - tail.e <= 0.5 && (last === out.length || out[last].s >= b)) tail.e = b;
    first = last;
  }
  for (let i = 1; i < out.length; i++) { if (out[i].s < out[i - 1].e) { const m = (out[i].s + out[i - 1].e) / 2; out[i - 1].e = Math.max(out[i - 1].s + 0.01, m); out[i].s = Math.max(out[i - 1].e, Math.min(m, out[i].e)); if (out[i].e <= out[i].s) out[i].e = out[i].s + 0.01; } }
  return out.map((w) => ({ ...w, s: Math.round(w.s * 1000) / 1000, e: Math.round(w.e * 1000) / 1000 }));
}

/** The kept ranges of the source's sound as one raw file: cut on the same frames as the picture, a 4 ms ramp at each join. */
export async function cutSound(path, compiled, folder) {
  const whole = join(folder, 'whole.raw'), cut = join(folder, 'cut.raw');
  await ffmpeg(['-i', path, '-vn', '-ac', '2', '-ar', String(RATE), '-af', 'aresample=async=1:first_pts=0', '-f', 's16le', whole]);
  const from = openSync(whole, 'r'), to = openSync(cut, 'w');
  const ramp = Math.round(0.004 * RATE);
  try {
    compiled.ranges.forEach((r, k) => {
      const start = Math.round((r.a / compiled.fps) * RATE), end = Math.round((r.b / compiled.fps) * RATE);
      // the length comes from where the piece lands in the result, so rounding never builds up over many joins
      const landed = Math.round(((r.at * compiled.fps + (r.b - r.a)) / compiled.fps) * RATE) - Math.round(r.at * RATE);
      for (let done = 0; done < landed; ) {
        const n = Math.min(landed - done, RATE * 4);
        const block = Buffer.alloc(n * 4);
        readSync(from, block, 0, Math.min(n, Math.max(0, end + 2 - start - done)) * 4, (start + done) * 4);
        for (let i = 0; i < n; i++) {
          const pos = done + i;
          let g = 1;
          if (k > 0 && pos < ramp) g = pos / ramp;
          if (k < compiled.ranges.length - 1 && landed - pos <= ramp) g = Math.min(g, (landed - pos - 1) / ramp);
          if (g < 1) for (const c of [0, 2]) block.writeInt16LE(Math.round(block.readInt16LE(i * 4 + c) * g), i * 4 + c);
        }
        writeSync(to, block);
        done += n;
      }
    });
  } finally { closeSync(from); closeSync(to); }
  return cut;
}

/** Evening out a voice. Taking the room out from behind it, for medium and strong, happens before this (clean.mjs). */
export const VOICE = {
  off: '',
  light: 'highpass=f=80,acompressor=threshold=-18dB:ratio=2:attack=5:release=80:makeup=1',
  medium: 'highpass=f=80,deesser=i=0.4,acompressor=threshold=-18dB:ratio=2:attack=5:release=80:makeup=1',
  strong: 'highpass=f=80,deesser=i=0.5,acompressor=threshold=-20dB:ratio=2.5:attack=5:release=120:makeup=1.5',
};
const RAW = ['-f', 's16le', '-ar', String(RATE), '-ac', '2'];

/** Loudness by EBU R128: integrated LUFS, true peak in dBTP, range in LU, and the level each 0.1 s. */
export async function loudness(path, { raw = false, curve = false } = {}) {
  const log = await ffmpeg([...(raw ? RAW : []), '-i', path, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { log: true });
  const last = log.slice(log.lastIndexOf('Summary:'));
  const pick = (re) => { const v = Number(re.exec(last)?.[1]); return Number.isFinite(v) ? v : null; };
  const lufs = pick(/I:\s+(-?[\d.]+|-inf) LUFS/), tp = pick(/Peak:\s+(-?[\d.]+|-inf) dBFS/), range = pick(/LRA:\s+(-?[\d.]+) LU/);
  const points = [], level = (v) => Math.max(-70, Number.isFinite(Number(v)) ? Number(v) : -70);
  if (curve) for (const m of log.matchAll(/t:\s*([\d.]+)\s+TARGET:\S+ LUFS\s+M:\s*(-?[\d.]+|-inf|nan)\s+S:\s*(-?[\d.]+|-inf|nan)/g)) points.push([Number(m[1]), level(m[2]), level(m[3])]);
  // the three-second level needs three seconds to fill: before that, and in a very short cut, it is the momentary one
  const long = (points[points.length - 1]?.[0] ?? 0) > 6;
  const steady = points.filter(([t]) => t >= (long ? 3 : 0.4)).map(([t, m, s]) => [t, long ? s : m]);
  // the meter reads -70 for "nothing over the gate": that is no figure, not a very quiet one
  return { lufs: lufs === null || lufs <= -69.9 ? null : lufs, tp, range, curve: steady };
}

export const AMBIENT = -40;
/** How far the voice stands above the room, in dB: its usual level against the quiet moments. */
export function aboveRoom({ db: all }) { const live = all.filter((v) => v > -75).sort((a, b) => a - b); return live.length < 50 ? null : at(live, 0.9) - at(live, 0.1); }
/** Cleans up, then brings the track to the target in two passes. Returns what it did. */
export async function finishSound(source, folder, { voice = 'light', lufs = -14, ceiling = -1.5 }) {
  const before = await loudness(source, { raw: true });
  const out = join(folder, 'sound.wav');
  if (before.lufs === null || before.lufs <= AMBIENT) {
    // room tone, wind or nothing: raising it to a speech level raises the noise
    await ffmpeg([...RAW, '-i', source, '-c:a', 'pcm_s16le', out]);
    return { path: out, before, left: true, mode: 'left as it was' };
  }
  const cut = CLEAN[voice] ? cleanRoom(source, join(folder, 'clean.raw'), CLEAN[voice]) : source;
  const chain = VOICE[voice] ? `${VOICE[voice]},` : '';
  const target = `loudnorm=I=${lufs}:TP=${ceiling}:LRA=11`;
  const log = await ffmpeg([...RAW, '-i', cut, '-af', `${chain}${target}:print_format=json`, '-f', 'null', '-'], { log: true });
  const m = JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1));
  const second = `${target}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true:print_format=json`;
  const log2 = await ffmpeg([...RAW, '-i', cut, '-af', `${chain}${second},aresample=${RATE}`, '-c:a', 'pcm_s16le', out], { log: true });
  const mode = /"normalization_type"\s*:\s*"(\w+)"/.exec(log2)?.[1] ?? 'linear';
  return { path: out, before, left: false, mode };
}
