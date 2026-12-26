// The player: it plays a list of pieces of the recording, one after another, so a cut can be heard without making it.
import { fileUrl } from '@halfdesk/dashboard';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { breakLines, captionStyle, cues, mapper, type Cut, type Framing, type Landed, type Platform } from '../lib/cut.mjs';
import { useDesk, type Clip } from './desk';

export type Piece = [number, number];
export type Mode = 'cut' | 'original' | 'joins' | 'piece';
interface Player {
  video: RefObject<HTMLVideoElement | null>;
  playing: boolean;
  mode: Mode;
  broken: boolean;
  setBroken: (b: boolean) => void;
  play: (pieces: Piece[], mode: Mode, from?: number) => void;
  playCut: (from?: number) => void;
  toggle: () => void;
  stop: () => void;
  seek: (source: number) => void;
  /** Called on every frame with the source time, without rendering React. */
  onTime: (fn: (t: number) => void) => () => void;
  time: () => number;
}
const Context = createContext<Player | null>(null);
export function usePlayer(): Player {
  const p = useContext(Context);
  if (!p) throw new Error('usePlayer outside PlayerProvider');
  return p;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { compiled, clip } = useDesk();
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<Mode>('cut');
  const [broken, setBroken] = useState(false);
  const pieces = useRef<Piece[]>([]);
  const at = useRef(0);
  const raf = useRef(0);
  const last = useRef(0);
  const jumped = useRef(0);
  const listeners = useRef(new Set<(t: number) => void>());
  const live = useRef(compiled);
  live.current = compiled;
  const tell = useCallback((t: number) => { last.current = t; for (const fn of listeners.current) fn(t); }, []);
  const stop = useCallback(() => { cancelAnimationFrame(raf.current); video.current?.pause(); setPlaying(false); }, []);
  const jump = useCallback((t: number) => { const v = video.current; if (v) { v.currentTime = t; jumped.current = performance.now(); } }, []);
  const seek = useCallback((t: number) => { jump(Math.max(0, t)); tell(Math.max(0, t)); if (pieces.current.length) { const k = pieces.current.findIndex(([, e]) => e > t); if (k >= 0) at.current = k; } }, [jump, tell]);
  const play = useCallback((list: Piece[], next: Mode, from?: number) => {
    const v = video.current;
    const good = list.filter(([s, e]) => e > s);
    if (!v || good.length === 0) return;
    pieces.current = good;
    let k = from === undefined ? 0 : good.findIndex(([, e]) => e > from + 0.03);
    if (k < 0) k = 0;
    at.current = k;
    const start = from !== undefined && from >= good[k]![0] && from < good[k]![1] ? from : good[k]![0];
    if (Math.abs(v.currentTime - start) > 0.02) jump(start);
    setMode(next);
    setPlaying(true);
    void v.play().catch(() => setPlaying(false));
    cancelAnimationFrame(raf.current);
    const tick = () => {
      const now = v.currentTime, piece = pieces.current[at.current];
      if (!piece) return stop();
      // while a jump is still landing the clock can read the old place: leave it a moment
      if (!v.seeking && performance.now() - jumped.current > 30) {
        if (now >= piece[1] - 0.012 || v.ended) {
          at.current += 1;
          const following = pieces.current[at.current];
          if (!following) { tell(piece[1]); return stop(); }
          jump(following[0]);
        } else tell(Math.max(piece[0], now));
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [jump, stop, tell]);
  const playCut = useCallback((from?: number) => {
    const ranges = live.current.ranges, end = ranges[ranges.length - 1]?.e ?? 0;
    const start = from ?? last.current;
    play(ranges.map((r) => [r.s, r.e]), 'cut', start >= end - 0.1 ? 0 : start);
  }, [play]);
  const toggle = useCallback(() => { if (playing) stop(); else playCut(); }, [playing, playCut, stop]);
  // a strike made while the cut plays is heard at once: the list is replaced under the playhead
  useEffect(() => {
    if (!playing || mode !== 'cut') return;
    pieces.current = compiled.ranges.map((r) => [r.s, r.e]);
    const t = last.current, k = pieces.current.findIndex(([, e]) => e > t);
    if (k < 0) return stop();
    at.current = k;
    if (t < pieces.current[k]![0]) jump(pieces.current[k]![0]);
  }, [compiled, playing, mode, jump, stop]);
  useEffect(() => { stop(); last.current = 0; setBroken(false); }, [clip?.slug, stop]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const value = useMemo<Player>(() => ({ video, playing, mode, broken, setBroken, play, playCut, toggle, stop, seek, onTime: (fn) => { listeners.current.add(fn); return () => { listeners.current.delete(fn); }; }, time: () => last.current }), [playing, mode, broken, play, playCut, toggle, stop, seek]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Where the footage sits in a platform's frame, as CSS: the same arithmetic as the export's crop. */
export function placement(clip: Pick<Clip, 'width' | 'height'>, aspect: number, frame: Framing): CSSProperties {
  const source = clip.width > 0 && clip.height > 0 ? clip.width / clip.height : 16 / 9;
  if (frame.fit !== 'crop') return { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' };
  const zoom = frame.zoom ?? 1, w = Math.max(1, source / aspect) * zoom, h = Math.max(1, aspect / source) * zoom;
  return { position: 'absolute', width: `${w * 100}%`, height: `${h * 100}%`, maxWidth: 'none', maxHeight: 'none', left: `${-(w - 1) * frame.x * 100}%`, top: `${-(h - 1) * (frame.y ?? 0.5) * 100}%`, objectFit: 'fill' };
}

/** The caption as the export draws it: same size, same lines, same place in the frame. */
export function CaptionLine({ words, platform, style, width, now }: { words: Landed[]; platform: Platform; style: Cut['captions']; width: number; now: number }) {
  if (style === 'none' || words.length === 0 || platform.w === 0) return null;
  const look = captionStyle(platform), k = width / platform.w;
  const lines = breakLines(words, look.chars);
  const longest = Math.max(...lines.map((l) => l.reduce((n, w) => n + w.t.length + 1, -1)));
  const size = Math.max(16, longest > look.chars ? (look.size * look.chars) / longest : look.size) * k;
  return (
    <div aria-hidden style={{ position: 'absolute', left: look.left * k, right: look.right * k, bottom: look.bottom * k, textAlign: 'center', fontFamily: 'Arial, "Liberation Sans", sans-serif', fontWeight: 700, fontSize: size * 0.9, lineHeight: 1.16, color: '#fff', WebkitTextStroke: `${Math.max(1, size * 0.11)}px #141414`, paintOrder: 'stroke fill', pointerEvents: 'none' }}>
      {lines.map((line, i) => <div key={i} style={{ whiteSpace: 'nowrap' }}>{line.map((w) => <span key={w.i} style={{ opacity: style === 'clean' || w.s <= now + 0.02 ? 1 : 0.55 }}>{w.t} </span>)}</div>)}
    </div>
  );
}

/** What the app itself draws over the video: nothing readable belongs there. */
export function SafeZone({ platform }: { platform: Platform }) {
  const { top, bottom, left, right } = platform.safe;
  const box = (style: CSSProperties, key: string) => <div key={key} style={{ position: 'absolute', background: 'rgba(0,0,0,.42)', ...style }} />;
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {box({ top: 0, left: 0, right: 0, height: `${top * 100}%` }, 't')}
      {box({ bottom: 0, left: 0, right: 0, height: `${bottom * 100}%` }, 'b')}
      {box({ top: `${top * 100}%`, bottom: `${bottom * 100}%`, left: 0, width: `${left * 100}%` }, 'l')}
      {box({ top: `${top * 100}%`, bottom: `${bottom * 100}%`, right: 0, width: `${right * 100}%` }, 'r')}
      <div style={{ position: 'absolute', top: `${top * 100}%`, bottom: `${bottom * 100}%`, left: `${left * 100}%`, right: `${right * 100}%`, border: '1px dashed rgba(255,255,255,.8)' }} />
    </div>
  );
}

/** The one video on the page, framed for the platform, with its captions. */
export function Screen({ width, height, safe }: { width: number; height: number; safe: boolean }) {
  const { clip, cut, platform, compiled } = useDesk();
  const player = usePlayer();
  const { onTime } = player;
  const aspect = platform.w ? platform.w / platform.h : 16 / 9;
  const all = useMemo(() => cues(compiled, { chars: captionStyle(platform).chars }), [compiled, platform]);
  const map = useMemo(() => mapper(compiled.ranges), [compiled]);
  const [shown, setShown] = useState({ cue: -1, word: -1, near: false });
  useEffect(() => {
    const at = (source: number) => {
      const t = map(source);
      const cue = all.findIndex((c) => t >= c.s - 0.001 && t < c.e);
      const word = cue < 0 ? -1 : all[cue]!.words.filter((w) => w.s <= t + 0.02).length;
      const near = cut.punch && compiled.ranges.findIndex((r) => source < r.e) % 2 === 1;
      setShown((s) => (s.cue === cue && s.word === word && s.near === near ? s : { cue, word, near }));
    };
    at(player.time());
    return onTime(at);
  }, [all, map, onTime, cut.punch, compiled.ranges, player]);
  const cue = all[shown.cue];
  const now = cue ? (cue.words[Math.max(0, shown.word - 1)]?.s ?? 0) : 0;
  if (!clip) return null;
  const place = placement(clip, aspect, cut.frame);
  const base = `clips/${clip.slug}`;
  return (
    <div style={{ position: 'relative', width, height, overflow: 'hidden', background: '#000', borderRadius: 6 }}>
      {cut.frame.fit === 'blur' && clip.width > 0 && <img src={fileUrl(`${base}/poster.jpg`)} alt="" style={{ position: 'absolute', inset: '-8%', width: '116%', height: '116%', maxWidth: 'none', objectFit: 'cover', filter: 'blur(14px) brightness(.8)' }} />}
      <div style={{ position: 'absolute', inset: 0, transform: shown.near ? 'scale(1.12)' : 'none', transformOrigin: '50% 35%' }}>
        <video key={clip.slug} ref={player.video} poster={clip.width > 0 ? fileUrl(`${base}/poster.jpg`) : undefined} preload="auto" playsInline aria-label={`${clip.title}, playing the cut`} style={place} onLoadedData={() => player.setBroken(false)}>
          <source src={fileUrl(`${base}/preview.mp4`)} type="video/mp4" onError={() => player.setBroken(true)} />
        </video>
      </div>
      {clip.width === 0 && <div className="text-caption" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#d4d4d4' }}>Sound only</div>}
      {cue && player.mode !== 'original' && <CaptionLine words={cue.words} platform={platform} style={cut.captions} width={width} now={now} />}
      {safe && platform.w > 0 && <SafeZone platform={platform} />}
    </div>
  );
}
