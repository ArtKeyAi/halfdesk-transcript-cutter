import React from 'react';
import { AbsoluteFill, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { FAINT, FONT, INK, PAPER, PEN } from './kit';
import takes from './takes.json';

/* The moving picture for the README and the marketplace: the recordings of the film, seen by a camera that stays still,
   so it is sharp and small. 1280x800. Its first frame is what a link preview shows. */
const W = 1280, H = 800, BAR = 84;
interface Part { name: 'script' | 'frame' | 'result'; w: number; h: number; from: number; rate: number; frames: number; x: number; y: number; zoom: number; step: number; says: string }
const script = { name: 'script', w: 1280, h: 632, x: 1280, y: 316, zoom: 1, step: 0 } as const;
const result = { name: 'result', w: 1280, h: 632, x: 910, zoom: 1.2, step: 2, says: 'Every finished file is measured' } as const;
const PARTS: Part[] = [
  { ...script, from: 44, rate: 1.6, frames: 124, says: 'Strike a line, and the video gets shorter' },
  { ...script, from: 268, rate: 1, frames: 96, says: 'Play the cut before you export' },
  { name: 'frame', w: 1800, h: 890, x: 760, y: 445, zoom: 1, step: 1, from: 12, rate: 1, frames: 100, says: 'Frame it once for every platform' },
  { ...result, y: 316, from: 84, rate: 1, frames: 56 },
  { ...result, y: 400, from: 184, rate: 0.35, frames: 84 },
];
export const LOOP = PARTS.reduce((n, p) => n + p.frames, 0);
const STEPS = ['Script', 'Frame', 'Export'];

const View: React.FC<{ p: Part }> = ({ p }) => {
  const f = useCurrentFrame(), t = (takes as unknown as Record<string, Array<{ x: number; y: number; d: number }>>)[p.name]!;
  const at = t[Math.min(t.length - 1, Math.round(p.from + f * p.rate))]!;
  const s = Math.max(W / p.w, (H - BAR) / p.h) * p.zoom, left = Math.min(0, Math.max(W - p.w * s, W / 2 - p.x * s)), top = Math.min(0, Math.max(H - BAR - p.h * s, (H - BAR) / 2 - p.y * s));
  return (
    <>
      <AbsoluteFill style={{ height: H - BAR, overflow: 'hidden' }}>
        <OffthreadVideo muted src={staticFile(`${p.name}.mp4`)} startFrom={p.from} playbackRate={p.rate} style={{ position: 'absolute', left, top, width: p.w * s, height: p.h * s }} />
        <svg width={30} height={36} viewBox="0 0 22 26" style={{ position: 'absolute', left: left + at.x * s - 3, top: top + at.y * s - 2, transform: `scale(${at.d ? 0.86 : 1})`, transformOrigin: '3px 2px' }}><path d="M2 1.5V19.2L6.6 15L9.7 22.2L13 20.8L9.9 13.8H16Z" fill={INK} stroke="#fff" strokeWidth={1.6} strokeLinejoin="round" /></svg>
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: BAR, borderTop: '1px solid #e5e5e5', background: PAPER, display: 'flex', alignItems: 'center', padding: '0 32px', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.018em' }}>{p.says}</span>
        <span style={{ display: 'flex', gap: 22, fontSize: 21, fontWeight: 550 }}>{STEPS.map((n, i) => <span key={n} style={{ color: i === p.step ? INK : FAINT, paddingBottom: 3, borderBottom: `3px solid ${i === p.step ? PEN : 'transparent'}` }}>{n}</span>)}</span>
      </div>
    </>
  );
};
export const Loop: React.FC = () => {
  let from = 0;
  return (
    <AbsoluteFill style={{ background: PAPER, fontFamily: `"${FONT}", sans-serif`, color: INK }}>
      {PARTS.map((p, i) => { const start = from; from += p.frames; return <Sequence key={i} from={start} durationInFrames={p.frames} layout="none"><View p={p} /></Sequence>; })}
    </AbsoluteFill>
  );
};
