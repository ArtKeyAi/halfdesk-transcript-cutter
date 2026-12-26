import React from 'react';
import { AbsoluteFill, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { both, DURATION, FONT, INK, loud, FAINT, measure, mix, out, PAPER, PEN, place, ramp, seconds, SOFT, words, type State } from './kit';
import takes from './takes.json';

/* The film is one take on a timeline. It opens on a rambling line, a pen shortens it, and the strip that is left runs under
   everything. Each job is a pause in that strip that opens until the real screen fills the frame, then closes again. */

const SCREEN = 948; // the real screen, edge to edge; the strip runs in what is left below it
const LEFT = 48, SCALE = 1600 / DURATION; // pixels a second of the strip
const GAP = 24, OPEN = 15, CLOSE = 11;

type Take = Array<{ x: number; y: number; d: number; s: string | null }>;
interface Job { name: string; head: number; frames: number; captions: Array<[number, string]> }
const OPENING = 206;
const JOBS: Job[] = [
  { name: 'script', head: 7.4, frames: 300, captions: [[0, 'Strike a line, the video gets shorter'], [142, 'One click closes the long pauses'], [226, 'Play the cut before you export']] },
  { name: 'twice', head: 14, frames: 112, captions: [[0, 'Said twice? One click keeps the later take']] },
  { name: 'setup', head: 20.5, frames: 118, captions: [[0, 'Setup is one short chat']] },
  { name: 'frame', head: 27, frames: 108, captions: [[0, 'Frame it once for every platform']] },
  { name: 'result', head: 35, frames: 158, captions: [[0, 'Every finished file is measured']] },
];
const starts: number[] = []; { let at = OPENING; for (const j of JOBS) { starts.push(at); at += j.frames + GAP; } }
const END = starts[starts.length - 1]! + JOBS[JOBS.length - 1]!.frames;
export const LENGTH = END + 112;

const RATE: Record<string, number> = { script: 1.2, twice: 1.1, frame: 1.1, result: 1.6 };
const take = (name: string) => (takes as unknown as Record<string, Take>)[name]!;
const row = (name: string, f: number) => { const t = take(name); return t[Math.min(t.length - 1, Math.max(0, Math.floor(f * RATE[name]!)))]!; };
const at = (name: string, recorded: number) => recorded / RATE[name]!;

/* ---------- the strip ---------- */
const STEPS: Array<[number, State]> = [[starts[0]! + at('script', 75), 'strike8'], [starts[0]! + at('script', 127), 'strike1'], [starts[0]! + at('script', 177), 'natural'], [starts[0]! + at('script', 225), 'fillers'], [starts[1]! + at('twice', 75), 'later']];
const STEP = 0.14, BINS = Math.floor(DURATION / STEP);
const bins = Array.from({ length: BINS }, (_, i) => loud(i * STEP, (i + 1) * STEP));
const where = new Map<State, Array<[number, number]>>();
const spots = (s: State) => { if (!where.has(s)) where.set(s, Array.from({ length: BINS }, (_, i) => { const [x, inside] = place(s, (i + 0.5) * STEP); return [x, inside ? 1 : 0]; })); return where.get(s)!; };
function cutAt(f: number): { a: State; b: State; k: number; length: number } {
  let a: State = 'um', b: State = 'um', k = 1;
  for (const [t, s] of STEPS) if (f >= t) { a = b; b = s; k = ramp(f, t, t + 9); }
  return { a, b, k, length: mix(seconds(a), seconds(b), k) };
}
function wave(f: number, h: number, head: number, gap: number) {
  const { a, b, k } = cutAt(f), A = spots(a), B = spots(b);
  const sides: Array<{ top: string[]; low: string[] }> = [{ top: [], low: [] }, { top: [], low: [] }];
  for (let i = 0; i < BINS; i++) {
    const s = mix(A[i]![0], B[i]![0], k), on = mix(A[i]![1], B[i]![1], k);
    if (on < 0.02) continue;
    const right = s > head ? 1 : 0, x = (LEFT + s * SCALE + right * gap).toFixed(1), y = (bins[i]! * on * h) / 2;
    sides[right]!.top.push(`${x},${(-y).toFixed(1)}`); sides[right]!.low.unshift(`${x},${y.toFixed(1)}`);
  }
  return sides.map((s) => (s.top.length ? `M${s.top.join('L')}L${s.low.join('L')}Z` : ''));
}
const clock = (s: number) => `${Math.floor(s / 60)}:${(Math.floor((s % 60) * 10 + 1e-4) / 10).toFixed(1).padStart(4, '0')}`;

/** 0 while the paper shows, 1 while a screen is open. */
function openness(f: number) {
  for (let i = 0; i < JOBS.length; i++) {
    const s = starts[i]!, e = s + JOBS[i]!.frames;
    if (f < s) return { i, k: 0 };
    if (f < e) return { i, k: Math.min(ramp(f, s, s + OPEN, 0, 1, both), ramp(f, e - CLOSE, e, 1, 0, both)) };
  }
  return { i: JOBS.length, k: 0 };
}
const Strip: React.FC = () => {
  const f = useCurrentFrame();
  const { i, k } = openness(f);
  const last = i >= JOBS.length, job = JOBS[Math.min(i, JOBS.length - 1)]!, s = starts[Math.min(i, JOBS.length - 1)]!;
  const before = i > 0 && !last ? JOBS[i - 1]!.head : job.head;
  // between two jobs the head runs on to the next pause
  const head = last ? mix(job.head, seconds('later') + 0.2, ramp(f, END, END + 22, 0, 1, both)) : mix(before, job.head, ramp(f, s - GAP, s - 5, 0, 1, both));
  const inside = f - s;
  const gap = last ? ramp(f, END, END + 12, 56, 0) : f < OPENING ? ramp(f, OPENING - 8, OPENING, 0, 56) : mix(56, 96, k);
  const cy = mix(650, 1048, k), h = mix(230, 44, k), size = mix(60, 33, k), top = mix(440, 961, k);
  const { length } = cutAt(f);
  const paths = wave(f, h, head, gap);
  const x0 = LEFT + head * SCALE, end = LEFT + length * SCALE + gap;
  const travel = k > 0.5 ? Math.min(1, Math.max(0, inside / job.frames)) : 0;
  const px = x0 + gap * travel;
  const caption = last ? '' : [...job.captions].reverse().find(([t]) => inside >= t)?.[1] ?? job.captions[0]![1];
  const since = last ? 0 : [...job.captions].reverse().find(([t]) => inside >= t)?.[0] ?? 0;
  const shown = last ? 0 : since > 0 ? ramp(inside, since, since + 7) : ramp(f, s - GAP + 8, s - GAP + 17);
  const fits = Math.min(x0 + 2, 1920 - LEFT - (measure(caption, size) + 4));
  const running = job.name === 'script' || job.name === 'twice' ? (i < 2 && inside >= 0 && inside < job.frames ? row(job.name, inside).s : null) : null;
  const time = running ?? clock(length);
  const w = mix(3, 2.5, k);
  const bend = mix(14, 7, k);
  return (
    <AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: 'absolute' }}>
        <line x1={end} x2={LEFT + DURATION * SCALE + gap} y1={cy} y2={cy} stroke={FAINT} strokeWidth={2} strokeDasharray="3 8" opacity={last ? 1 : 1 - k} />
        <g transform={`translate(0 ${cy})`} fill={SOFT}><path d={paths[0]} /><path d={paths[1]} /></g>
        {gap > 12 && <path d={`M${x0 + 5} ${cy + h / 2 - bend}v${bend}H${x0 + gap - 5}v${-bend}`} fill="none" stroke={FAINT} strokeWidth={w} />}
        {!last && <line x1={px} x2={px} y1={mix(top + 12, cy - h / 2 - 4, k)} y2={cy + h / 2 + 6} stroke={PEN} strokeWidth={mix(5, 4, k)} opacity={f < OPENING ? ramp(f, OPENING - 8, OPENING) : 1} />}
      </svg>
      {!last && <div style={{ position: 'absolute', left: fits + mix(20, 0, k), top, fontSize: size, lineHeight: 1.2, fontWeight: 550, letterSpacing: '-0.018em', color: INK, whiteSpace: 'nowrap', opacity: shown }}>{caption}</div>}
      {f >= OPENING - 26 && !last && <div style={{ position: 'absolute', left: end + mix(28, 22, k), top: cy - size * 0.6, fontSize: mix(64, 33, k), lineHeight: `${size * 1.2}px`, fontWeight: 600, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', color: INK, whiteSpace: 'nowrap', opacity: ramp(f, OPENING - 26, OPENING - 16) }}>{time}</div>}
    </AbsoluteFill>
  );
};

/* ---------- the opening: a line as it was said ---------- */
const F = 66, K = F / 15, CY = 540;
function layout(state: State) {
  let x = 0;
  return words.map((w, i) => {
    const on = place(state, (w.s + w.e) / 2)[1] ? 1 : 0;
    const width = on * (measure(w.t, F) + 4 * K), x0 = x;
    const next = words[i + 1], pause = next && on ? next.s - w.e : 0;
    x += width + (pause > 0.15 ? Math.max(5, pause * 38) * K * 0.42 : 0);
    return { x: x0, w: width, on };
  });
}
const heights = words.map((w) => { const n = Math.max(5, Math.round(w.t.length * 3)); const t: string[] = [], l: string[] = []; for (let i = 0; i <= n; i++) { const y = loud(mix(w.s, w.e, Math.max(0, i - 0.5) / n), mix(w.s, w.e, Math.min(n, i + 0.5) / n)) / 2; t.push(`${(i / n).toFixed(3)},${(-y).toFixed(3)}`); l.unshift(`${(i / n).toFixed(3)},${y.toFixed(3)}`); } return `M${t.join('L')}L${l.join('L')}Z`; });
let layouts: Record<string, ReturnType<typeof layout>> | null = null;

const PEN1 = 88, CUT1 = 109, PEN2 = 141, CUT2 = 152, WIDE = 164, STRIP = OPENING - 10;
const Pen: React.FC<{ x: number; y: number; o: number }> = ({ x, y, o }) => (
  <svg width={200} height={240} viewBox="0 0 200 240" style={{ position: 'absolute', left: x - 6, top: y - 234, opacity: o }}>
    <path d="M6 234L18 196L38 208Z" fill={PEN} /><path d="M18 196L122 20L144 33L38 208Z" fill={INK} /><path d="M122 20L130 7Q134 1 141 5L149 10Q156 14 152 20L144 33Z" fill={SOFT} />
  </svg>
);
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  layouts ??= { raw: layout('raw'), repeat: layout('repeat'), um: layout('um') };
  const { raw, repeat, um } = layouts as { raw: ReturnType<typeof layout>; repeat: ReturnType<typeof layout>; um: ReturnType<typeof layout> };
  const j1 = ramp(f, CUT1, CUT1 + 5), j2 = ramp(f, CUT2, CUT2 + 5);
  const text = raw.map((r, i) => ({ x: mix(mix(r.x, repeat[i]!.x, j1), um[i]!.x, j2), w: mix(mix(r.w, repeat[i]!.w, j1), um[i]!.w, j2), on: mix(mix(r.on, repeat[i]!.on, j1), um[i]!.on, j2) }));
  // the camera: hold on the two tries, jump with the cut, then along to the um
  const camera = mix(mix(raw[18]!.x - 90, repeat[26]!.x - 90, j1), repeat[36]!.x - 60, ramp(f, 116, 139, 0, 1, both)) + ramp(f, 0, 88, -40, 30, (n) => n) * (1 - j1);
  const z = ramp(f, WIDE, STRIP, 0, 1, both);
  const total = um[um.length - 1]!.x + um[um.length - 1]!.w, small = (seconds('um') * SCALE) / total;
  const s = Math.exp(Math.log(small) * z);
  const pivot = um[45]!.x, seen = pivot - camera;
  const blend = ramp(z, 0.55, 1, 0, 1, (n) => n * n);
  const headWord = ramp(f, 4, 84, 18, 33.6, (n) => n), wi = Math.floor(headWord), hw = text[wi]!;
  const headX = f < CUT1 ? hw.x + hw.w * (headWord - wi) - camera : 0;
  const fade = ramp(z, 0.05, 0.4, 1, 0, (n) => n);
  const p1 = ramp(f, PEN1, CUT1 - 4, 0, 1, both), p2 = ramp(f, PEN2, CUT2 - 3, 0, 1, both);
  const a1 = raw[18]!.x - camera - 8, b1 = raw[25]!.x + raw[25]!.w - camera + 6, a2 = repeat[40]!.x - camera - 4, b2 = repeat[40]!.x + repeat[40]!.w - camera + 4;
  const penY = CY - 2, one = f >= PEN1 - 10 && f < CUT1, two = f >= PEN2 - 9 && f < CUT2;
  const tip1 = mix(a1, b1, p1), tip2 = mix(a2, b2, p2);
  const waveY = mix(CY + 96, 650, z), waveH = mix(104, 230, blend);
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 90, top: 250, fontSize: 46, fontWeight: 500, letterSpacing: '-0.012em', color: SOFT, opacity: ramp(f, 6, 16) * ramp(f, CUT1 - 1, CUT1, 1, 0) }}>The usual way: scrub, guess, trim, repeat.</div>
      <svg width={1920} height={1080} style={{ position: 'absolute' }}>
        {words.map((w, i) => {
          const t = text[i]!; if (t.on < 0.02) return null;
          const tx = seen * (1 - z) + (LEFT + place('um', words[45]!.s)[0] * SCALE) * z + (t.x - pivot) * s;
          const [pa] = place('um', w.s), [pb] = place('um', w.e);
          const x = mix(tx, LEFT + pa * SCALE, blend), width = Math.max(0.5, mix((t.w - 2 * K * t.on) * s, (pb - pa) * SCALE, blend));
          if (x > 1960 || x + width < -40) return null;
          return <path key={i} d={heights[i]} fill={SOFT} transform={`translate(${x.toFixed(2)} ${waveY.toFixed(1)}) scale(${width.toFixed(2)} ${(waveH * t.on).toFixed(1)})`} />;
        })}
        {f < CUT1 && <line x1={headX} x2={headX} y1={CY - 70} y2={CY + 158} stroke={INK} strokeWidth={4} opacity={ramp(f, 2, 8) * ramp(f, 84, 90, 1, 0)} />}
      </svg>
      {fade > 0 && words.map((w, i) => {
        const t = text[i]!, x = seen * (1 - z) + (LEFT + place('um', words[45]!.s)[0] * SCALE) * z + (t.x - pivot) * s;
        if (t.on < 0.6 || x > 1940 || x < -500) return null;
        const struck = (i >= 18 && i <= 25 && f >= PEN1 && raw[i]!.x + raw[i]!.w - camera < tip1) || (i === 40 && p2 > 0.9);
        return <div key={i} style={{ position: 'absolute', left: x, top: CY - 40, width: t.w * s, height: 80, fontSize: F * s, lineHeight: '80px', fontWeight: 500, textAlign: 'center', whiteSpace: 'nowrap', color: struck ? FAINT : INK, opacity: fade }}>{w.t}</div>;
      })}
      <svg width={1920} height={1080} style={{ position: 'absolute' }}>
        {one && p1 > 0 && <path d={`M${a1} ${penY + 5}Q${mix(a1, tip1, 0.5)} ${penY - 7} ${tip1} ${penY}`} stroke={PEN} strokeWidth={8} strokeLinecap="round" fill="none" />}
        {two && p2 > 0 && <path d={`M${a2} ${penY + 3}L${tip2} ${penY - 2}`} stroke={PEN} strokeWidth={8} strokeLinecap="round" fill="none" />}
      </svg>
      {one && <Pen x={tip1} y={penY} o={ramp(f, PEN1 - 10, PEN1 - 3)} />}
      {two && <Pen x={tip2} y={penY} o={ramp(f, PEN2 - 9, PEN2 - 3)} />}
    </AbsoluteFill>
  );
};

/* ---------- the real screens ---------- */
type Shot = [frame: number, x: number, y: number, zoom: number];
/** Moves over a screen that is always at least as big as the frame, so no edge ever shows. */
const Camera: React.FC<{ w: number; h: number; shots: Shot[]; pointer?: { x: number; y: number; d: number } | null; children: React.ReactNode }> = ({ w, h, shots, pointer, children }) => {
  const f = useCurrentFrame();
  let [, x, y, z] = shots[0]!;
  for (let i = 1; i < shots.length; i++) { const k = ramp(f, shots[i - 1]![0], shots[i]![0], 0, 1, both); if (f >= shots[i - 1]![0]) { x = mix(shots[i - 1]![1], shots[i]![1], k); y = mix(shots[i - 1]![2], shots[i]![2], k); z = mix(shots[i - 1]![3], shots[i]![3], k); } }
  const base = Math.max(1920 / w, SCREEN / h), s = base * z;
  const left = Math.min(0, Math.max(1920 - w * s, 960 - x * s)), top = Math.min(0, Math.max(SCREEN - h * s, SCREEN / 2 - y * s));
  return (
    <AbsoluteFill style={{ height: SCREEN, overflow: 'hidden', background: PAPER }}>
      <div style={{ position: 'absolute', left, top, width: w * s, height: h * s }}>{children}</div>
      {pointer && (
        <svg width={44} height={52} viewBox="0 0 22 26" style={{ position: 'absolute', left: left + pointer.x * s - 4, top: top + pointer.y * s - 3, transform: `scale(${pointer.d ? 0.86 : 1})`, transformOrigin: '4px 3px' }}>
          <path d="M2 1.5V19.2L6.6 15L9.7 22.2L13 20.8L9.9 13.8H16Z" fill={INK} stroke="#fff" strokeWidth={1.6} strokeLinejoin="round" />
        </svg>
      )}
    </AbsoluteFill>
  );
};
const fill: React.CSSProperties = { width: '100%', height: '100%', display: 'block' };
const Clip: React.FC<{ name: string; w: number; h: number; shots: Shot[] }> = ({ name, w, h, shots }) => {
  const f = useCurrentFrame();
  return <Camera w={w} h={h} shots={shots} pointer={row(name, f)}><OffthreadVideo muted src={staticFile(`${name}.mp4`)} playbackRate={RATE[name]!} style={fill} /></Camera>;
};
interface Beat { src: string; to: number; x: number; y: number; travel?: number }
const Stills: React.FC<{ beats: Beat[]; from: [number, number]; shots: Shot[] }> = ({ beats, from, shots }) => {
  const f = useCurrentFrame();
  const n = Math.max(0, beats.findIndex((b) => f < b.to) < 0 ? beats.length - 1 : beats.findIndex((b) => f < b.to)), b = beats[n]!;
  const start = n ? beats[n - 1]!.to : 0, [px, py] = n ? [beats[n - 1]!.x, beats[n - 1]!.y] : from;
  const k = ramp(f, start + (n ? 0 : 6), start + (b.travel ?? 9), 0, 1, both);
  return <Camera w={1280} h={632} shots={shots} pointer={{ x: mix(px, b.x, k), y: mix(py, b.y, k), d: n < beats.length - 1 && f >= b.to - 3 ? 1 : 0 }}><Img src={staticFile(`shots/${b.src}.jpg`)} style={fill} /></Camera>;
};
const mid = (b: { x: number; y: number; width: number; height: number }) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const q = (i: number) => mid(takes.setup[i]!.bb);

const Screen: React.FC<{ name: string }> = ({ name }) => {
  switch (name) {
    case 'script': return <Clip name="script" w={1280} h={632} shots={[[0, 640, 316, 1], [14, 640, 316, 1], [44, 735, 400, 1.2], [84, 735, 400, 1.2], [112, 735, 260, 1.2], [128, 735, 260, 1.2], [150, 735, 400, 1.2], [198, 735, 400, 1.2], [226, 735, 240, 1.2], [300, 735, 240, 1.2]]} />;
    case 'twice': return <Clip name="twice" w={1280} h={632} shots={[[0, 735, 262, 1.2], [112, 735, 268, 1.2]]} />;
    case 'setup': return <Stills from={[760, 520]} shots={[[0, 640, 330, 1.3], [84, 660, 420, 1.36], [85, 640, 316, 1], [118, 640, 316, 1.03]]} beats={[{ src: 'setup-0', to: 28, travel: 21, ...q(0) }, { src: 'setup-1', to: 42, ...q(1) }, { src: 'setup-2', to: 56, ...q(2) }, { src: 'setup-3', to: 70, ...q(3) }, { src: 'setup-4', to: 85, ...q(4) }, { src: 'setup-6', to: 200, x: 560, y: 590, travel: 14 }]} />;
    case 'frame': return <Clip name="frame" w={1800} h={890} shots={[[0, 870, 330, 1.34], [30, 870, 330, 1.34], [76, 900, 445, 1], [108, 900, 445, 1.02]]} />;
    default: return <Clip name="result" w={1280} h={632} shots={[[0, 640, 316, 1], [16, 640, 316, 1], [40, 900, 330, 1.4], [90, 900, 330, 1.4], [110, 920, 330, 1.14], [158, 920, 330, 1.16]]} />;
  }
};
const Opened: React.FC<{ job: Job }> = ({ job }) => {
  const f = useCurrentFrame();
  const k = Math.min(ramp(f, 0, OPEN, 0, 1, both), ramp(f, job.frames - CLOSE, job.frames, 1, 0, both));
  const x = LEFT + job.head * SCALE, bottom = mix(442, SCREEN, k), l = mix(x + 4, 0, k), r = mix(x + 52, 1920, k), t = mix(440, 0, k);
  return <AbsoluteFill style={{ clipPath: `polygon(${l}px ${t}px, ${r}px ${t}px, ${r}px ${bottom}px, ${l}px ${bottom}px)` }}><Screen name={job.name} /></AbsoluteFill>;
};

/* ---------- what is left of it ---------- */
const End: React.FC = () => {
  const f = useCurrentFrame();
  const kept = LEFT + seconds('later') * SCALE, all = LEFT + DURATION * SCALE;
  const line = (a: number): React.CSSProperties => ({ opacity: ramp(f, a, a + 12), transform: `translateY(${ramp(f, a, a + 14, 10, 0)}px)` });
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: LEFT, top: 300, fontSize: 112, lineHeight: 1.1, fontWeight: 600, letterSpacing: '-0.035em', color: INK, ...line(16) }}>Transcript Cutter for Halfdesk</div>
      <svg width={1920} height={1080} style={{ position: 'absolute', opacity: ramp(f, 24, 34) }}><line x1={kept} x2={kept} y1={530} y2={806} stroke={PEN} strokeWidth={4} /><line x1={all} x2={all} y1={630} y2={670} stroke={FAINT} strokeWidth={3} /></svg>
      <div style={{ position: 'absolute', right: 1920 - kept + 18, top: 776, fontSize: 34, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: INK, ...line(26) }}>0:44.5 kept</div>
      <div style={{ position: 'absolute', right: 1920 - all, top: 684, fontSize: 34, fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: SOFT, ...line(30) }}>1:15.0 filmed</div>
      <div style={{ position: 'absolute', left: LEFT, top: 906, fontSize: 30, lineHeight: '46px', fontWeight: 450, color: SOFT, ...line(38) }}>Based on the method of ffmpeg-skill by Shogo Kajiyama, github.com/kajisho5<br />The footage is the suite’s own made-up sample.</div>
    </AbsoluteFill>
  );
};

export const Film: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: PAPER, fontFamily: `"${FONT}", sans-serif`, color: INK }}>
      {f < STRIP ? <Opening /> : <Strip />}
      {JOBS.map((job, i) => <Sequence key={job.name} from={starts[i]} durationInFrames={job.frames} layout="none"><Opened job={job} /></Sequence>)}
      <Sequence from={END} layout="none"><End /></Sequence>
    </AbsoluteFill>
  );
};
