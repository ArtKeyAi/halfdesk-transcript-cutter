import { continueRender, delayRender, Easing, interpolate, staticFile } from 'remotion';
import raw from './data.json';

export const INK = '#171717', SOFT = '#525252', FAINT = '#a3a3a3', PEN = '#b45309', PAPER = '#ffffff';
export const FONT = 'Inter Film';
if (typeof document !== 'undefined') {
  const wait = delayRender('Inter');
  const face = new FontFace(FONT, `url(${staticFile('inter.woff2')}) format('woff2')`, { weight: '100 900' });
  face.load().then(() => { document.fonts.add(face); continueRender(wait); });
}
export const out = Easing.bezier(0.2, 0.9, 0.25, 1);
export const both = Easing.bezier(0.6, 0, 0.2, 1);
export const ramp = (f: number, a: number, b: number, from = 0, to = 1, easing: (n: number) => number = out) => interpolate(f, [a, b], [from, to], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing });
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export type State = 'raw' | 'repeat' | 'um' | 'strike8' | 'strike1' | 'natural' | 'fillers' | 'later';
export const words = raw.words;
export const DURATION = raw.duration;
const states = Object.fromEntries(raw.states.map((s) => [s.name, s]));
export const seconds = (s: State) => states[s]!.seconds;
/** Where a moment of the recording lands in a cut, and whether it is still in it. */
export function place(s: State, t: number): [number, boolean] {
  let end = 0;
  for (const [a, b, at] of states[s]!.ranges as Array<[number, number, number]>) {
    if (t < a) return [at, false];
    if (t <= b) return [at + t - a, true];
    end = at + b - a;
  }
  return [end, false];
}
/** The same loudness curve as the suite's own strip. */
export const loud = (from: number, to: number) => {
  let m = -90;
  for (let i = Math.max(0, Math.floor(from * 100)), e = Math.min(raw.db.length, Math.max(i + 1, Math.ceil(to * 100))); i < e; i++) if (raw.db[i]! > m) m = raw.db[i]!;
  return Math.min(1, Math.max(0.03, 10 ** ((m - raw.loud - 2) / 24)));
};
let ctx: CanvasRenderingContext2D | null = null;
export const measure = (text: string, size: number, weight = 500) => {
  ctx ??= document.createElement('canvas').getContext('2d');
  ctx!.font = `${weight} ${size}px "${FONT}"`;
  return ctx!.measureText(text).width;
};
