// The cut as a strip at a fixed scale: the whole width is the recording, so taking something out makes it shorter.
import { useEffect, useMemo, useRef, useState } from 'react';
import { clock, mapper, unmapper, type Levels } from '../lib/cut.mjs';
import { useDesk } from './desk';
import { usePlayer } from './player';

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width];
}
/** A level as a height from 0 to 1: the room is a hair line, speech fills it. */
export const loud = (levels: Levels | undefined, from: number, to: number) => {
  if (!levels?.db.length) return 0.18;
  let m = -90;
  for (let i = Math.max(0, Math.floor(from / levels.step)), end = Math.min(levels.db.length, Math.max(i + 1, Math.ceil(to / levels.step))); i < end; i++) if (levels.db[i]! > m) m = levels.db[i]!;
  const top = levels.loud ?? -12;
  return Math.min(1, Math.max(0.04, 10 ** ((m - top - 2) / 24)));
};
/** A mirrored outline of the sound between two times, in a box of `w` by `h`. */
export function outline(levels: Levels | undefined, s: number, e: number, w: number, h: number, step: number) {
  const n = Math.max(2, Math.round(w / step));
  const top: string[] = [], under: string[] = [];
  for (let i = 0; i <= n; i++) {
    const a = s + ((e - s) * Math.max(0, i - 0.5)) / n, b = s + ((e - s) * Math.min(n, i + 0.5)) / n;
    const y = (loud(levels, a, b) * h) / 2, x = ((i * w) / n).toFixed(1);
    top.push(`${x},${(h / 2 - y).toFixed(1)}`);
    under.unshift(`${x},${(h / 2 + y).toFixed(1)}`);
  }
  return `M${top.join('L')}L${under.join('L')}Z`;
}

const HEIGHT = 56;
export function Strip() {
  const { clip, compiled, levels, platform } = useDesk();
  const player = usePlayer();
  const [ref, width] = useWidth<HTMLDivElement>();
  const head = useRef<SVGLineElement>(null);
  const [at, setAt] = useState(0);
  const source = Math.max(0.1, clip?.seconds ?? 0.1);
  const scale = width / source;
  const pieces = useMemo(() => (width === 0 ? [] : compiled.ranges.map((r) => ({ key: `${r.s.toFixed(2)}`, x: r.at * scale, w: Math.max(0.5, (r.e - r.s) * scale), d: outline(levels, r.s, r.e, Math.max(0.5, (r.e - r.s) * scale), HEIGHT - 8, 2) }))), [compiled.ranges, levels, scale, width]);
  const map = useMemo(() => mapper(compiled.ranges), [compiled.ranges]);
  const back = useMemo(() => unmapper(compiled.ranges), [compiled.ranges]);
  useEffect(() => {
    let shown = -1;
    const move = (t: number) => {
      const c = map(t);
      head.current?.setAttribute('transform', `translate(${(c * scale).toFixed(1)} 0)`);
      const whole = Math.floor(c * 2) / 2;
      if (whole !== shown) { shown = whole; setAt(c); }
    };
    move(player.time());
    return player.onTime(move);
  }, [map, scale, player]);
  const seek = (x: number) => { const box = ref.current?.getBoundingClientRect(); if (box) player.seek(back(Math.min(compiled.seconds - 0.05, Math.max(0, (x - box.left) / scale)))); };
  const end = compiled.seconds * scale;
  const limit = platform.max && platform.max < source ? platform.max * scale : null;
  const out = source - compiled.seconds;
  return (
    <div ref={ref} className="w-full">
      {width > 0 && (
        <svg data-cs="strip" width={width} height={HEIGHT} role="slider" tabIndex={0} aria-label="Place in the cut" aria-valuemin={0} aria-valuemax={Math.round(compiled.seconds)} aria-valuenow={Math.min(Math.round(compiled.seconds), Math.round(at))} aria-valuetext={`${clock(at)} of ${clock(compiled.seconds)}`} style={{ display: 'block' }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e.clientX); }}
          onPointerMove={(e) => { if (e.buttons & 1) seek(e.clientX); }}
          onKeyDown={(e) => {
            const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (by) { e.preventDefault(); player.seek(back(Math.min(compiled.seconds - 0.05, Math.max(0, map(player.time()) + by * (e.shiftKey ? 5 : 1))))); }
            if (e.key === ' ') { e.preventDefault(); player.toggle(); }
          }}>
          <line x1={end} x2={width} y1={HEIGHT / 2} y2={HEIGHT / 2} stroke="var(--border-strong)" strokeDasharray="2 4" />
          {pieces.map((p) => (
            <g key={p.key} data-cs="piece" style={{ transform: `translate(${p.x.toFixed(1)}px, 4px)` }}>
              <path d={p.d} fill="var(--fg-secondary)" />
              {p.x > 0.5 && p.w > 3 && <line x1={0} x2={0} y1={-4} y2={HEIGHT - 4} stroke="var(--bg)" strokeWidth={1.5} />}
            </g>
          ))}
          {limit !== null && (
            <g>
              <line x1={limit} x2={limit} y1={0} y2={HEIGHT} stroke={compiled.seconds > (platform.max ?? 0) ? 'var(--status-failed)' : 'var(--fg-tertiary)'} strokeDasharray="3 3" />
              <text x={limit > width - 130 ? limit - 5 : limit + 5} y={11} textAnchor={limit > width - 130 ? 'end' : 'start'} fontSize={11} fill="var(--fg)" stroke="var(--bg)" strokeWidth={4} style={{ paintOrder: 'stroke' }}>{platform.short} limit, {clock(platform.max ?? 0, false)}</text>
            </g>
          )}
          {out > 0.05 && width - end > 96 && <text x={width} y={HEIGHT / 2 - 8} textAnchor="end" fontSize={12} fill="var(--fg-secondary)" style={{ fontVariantNumeric: 'tabular-nums' }}>{clock(out)} taken out</text>}
          <line ref={head} x1={0} x2={0} y1={0} y2={HEIGHT} stroke="var(--fg)" strokeWidth={2} />
        </svg>
      )}
    </div>
  );
}
