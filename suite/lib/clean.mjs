// Takes the room out from behind a voice: hiss, fans, traffic, the hum of a crowd. FFmpeg's own noise filter hardly touches
// a real room, so this is done here, on the raw sound. The quiet moments of the recording say how loud the room is in each
// band of the sound; then every moment, each band that isn't clearly above that is turned down, never to nothing.
import { closeSync, fstatSync, openSync, readSync, writeSync } from 'node:fs';

const N = 2048, HOP = N / 4, BANDS = N / 2 + 1;
const cos = new Float64Array(N / 2), sin = new Float64Array(N / 2), flip = new Uint16Array(N), win = new Float64Array(N);
for (let i = 0; i < N / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / N); sin[i] = -Math.sin((2 * Math.PI * i) / N); }
for (let i = 0; i < N; i++) { let r = 0; for (let b = 0, v = i; b < 11; b++, v >>= 1) r = (r << 1) | (v & 1); flip[i] = r; win[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); }
/** In place, both ways: the way back is the same with the sign of the imaginary part turned, and a division by N. */
function fft(re, im) {
  for (let i = 0; i < N; i++) { const j = flip[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= N; size *= 2) {
    const half = size / 2, step = N / size;
    for (let at = 0; at < N; at += size) for (let k = 0, w = 0; k < half; k++, w += step) {
      const a = at + k, b = a + half, x = re[b] * cos[w] - im[b] * sin[w], y = re[b] * sin[w] + im[b] * cos[w];
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}

/** Calls `use(re, im)` with the spectrum of every overlapping piece of a stereo 16-bit file: left is real, right imaginary. */
function pieces(file, frames, use) {
  const l = new Float64Array(N), r = new Float64Array(N), re = new Float64Array(N), im = new Float64Array(N), block = Buffer.alloc(HOP * 4);
  for (let t = 0; t * HOP < frames + N; t++) { // the first pieces begin before the sound and the last end after it
    l.copyWithin(0, HOP); r.copyWithin(0, HOP);
    block.fill(0);
    if (t * HOP < frames) readSync(file, block, 0, Math.min(HOP, frames - t * HOP) * 4, t * HOP * 4);
    for (let i = 0; i < HOP; i++) { l[N - HOP + i] = block.readInt16LE(i * 4) / 32768; r[N - HOP + i] = block.readInt16LE(i * 4 + 2) / 32768; }
    let loud = 0;
    for (let i = 0; i < N; i++) { re[i] = l[i] * win[i]; im[i] = r[i] * win[i]; loud += re[i] * re[i] + im[i] * im[i]; }
    fft(re, im);
    use(t, re, im, loud / N);
  }
}
const power = (re, im, k) => { const m = (N - k) % N; return (re[k] * re[k] + im[k] * im[k] + re[m] * re[m] + im[m] * im[m]) / 4; };

export const CLEAN = { medium: { floor: -14, over: 1.3 }, strong: { floor: -20, over: 1.8 } };
/** Cleans `from` into `to`: raw stereo, 16 bit. `floor` is the most any band is turned down, in dB. */
export function cleanRoom(from, to, { floor, over }) {
  const input = openSync(from, 'r'), output = openSync(to, 'w');
  try {
    const frames = Math.floor(fstatSync(input).size / 4);
    // first time through: how loud each band usually is when nobody speaks, from a count of its levels in half decibels
    const count = Array.from({ length: BANDS }, () => new Uint32Array(400)), last = Array.from({ length: 5 }, () => new Float64Array(BANDS));
    let seen = 0;
    pieces(input, frames, (t, re, im, loud) => {
      const now = last[t % 5];
      for (let k = 0; k < BANDS; k++) now[k] = power(re, im, k);
      if (loud < 5e-8 || t < 4) return; // nothing at all was recorded here, so it says nothing about the room
      seen++;
      for (let k = 0; k < BANDS; k++) { const p = (last[0][k] + last[1][k] + last[2][k] + last[3][k] + last[4][k]) / 5; count[k][Math.max(0, Math.min(399, Math.round((10 * Math.log10(p + 1e-14) + 140) * 2)))]++; }
    });
    const raw = count.map((c) => { let n = 0, i = 0; while (i < 399 && (n += c[i]) < seen * 0.12) i++; return 10 ** ((i / 2 - 140) / 10) * 1.8 * over; });
    const room = raw.map((_, k) => { let sum = 0; for (let j = -3; j <= 3; j++) sum += raw[Math.max(0, Math.min(BANDS - 1, k + j))]; return sum / 7; });
    // second time through: turn down what the room is, leave what stands above it, and put the pieces back together
    const least = 10 ** (floor / 20), before = new Float64Array(BANDS), gain = new Float64Array(BANDS), ol = new Float64Array(N), or = new Float64Array(N), block = Buffer.alloc(HOP * 4);
    pieces(input, frames, (t, re, im) => {
      for (let k = 0; k < BANDS; k++) {
        const above = power(re, im, k) / (room[k] + 1e-14), voice = 0.96 * before[k] + 0.04 * Math.max(above - 1, 0), g = voice / (1 + voice);
        before[k] = g * g * above;
        gain[k] = Math.max(g, least);
      }
      for (let k = 0; k < BANDS; k++) {
        let g = 0;
        for (let j = -2; j <= 2; j++) g += gain[Math.max(0, Math.min(BANDS - 1, k + j))];
        g /= 5;
        re[k] *= g; im[k] *= g;
        if (k > 0 && k < N / 2) { re[N - k] *= g; im[N - k] *= g; }
      }
      for (let i = 0; i < N; i++) im[i] = -im[i];
      fft(re, im);
      for (let i = 0; i < N; i++) { ol[i] += (re[i] / N) * win[i]; or[i] -= (im[i] / N) * win[i]; }
      const at = (t + 1) * HOP - N; // where in the sound the first quarter of this piece lies: it is finished now
      if (at >= 0 && at < frames) {
        const n = Math.min(HOP, frames - at), put = (v) => Math.max(-32768, Math.min(32767, Math.round(v * 16384))); // four windows overlap and add up to two
        for (let i = 0; i < n; i++) { block.writeInt16LE(put(ol[i]), i * 4); block.writeInt16LE(put(or[i]), i * 4 + 2); }
        writeSync(output, block, 0, n * 4);
      }
      ol.copyWithin(0, HOP); ol.fill(0, N - HOP); or.copyWithin(0, HOP); or.fill(0, N - HOP);
    });
    return to;
  } finally { closeSync(input); closeSync(output); }
}
