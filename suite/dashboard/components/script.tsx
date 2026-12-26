// The recording, set as a page. Every word stands on its own piece of the waveform, every pause is as wide as it is long,
// and striking a word takes it out of the video.
import { Button, Input, Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipTrigger } from '@halfdesk/dashboard';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { clock, compile, gapKey, PAUSE_SHOWN, restoreWords, strikeWords, type Gap, type Join, type Levels, type Sentence, type Strike, type Word } from '../lib/cut.mjs';
import { useDesk } from './desk';
import { usePlayer, type Piece } from './player';
import { outline } from './strip';

const PX = 38; // a second of pause, in pixels
const waves = new WeakMap<Word, { levels: Levels | undefined; d: string; w: number }>();
function wave(word: Word, levels: Levels | undefined) {
  const had = waves.get(word);
  if (had && had.levels === levels) return had;
  const w = word.t ? Math.max(12, Math.min(160, word.t.length * 8)) : 200;
  const made = { levels, w, d: outline(levels, word.s, word.e, w, 12, 2.5) };
  waves.set(word, made);
  return made;
}

/** A pause: as wide as what stays of it. Drag its edge, or use the arrows, to squeeze or open it. */
function Pause({ gap, onKeep, onLive }: { gap: Gap; onKeep: (keep: number) => void; onLive: (keep: number | null) => void }) {
  const [held, setHeld] = useState<number | null>(null);
  const start = useRef<{ x: number; keep: number } | null>(null);
  const keep = held ?? gap.keep;
  const width = Math.min(170, Math.max(5, keep * PX));
  const taken = gap.len - keep;
  const clamp = (n: number) => Math.min(gap.len, Math.max(0, Math.round(n * 20) / 20));
  const label = gap.len >= 0.6 ? (taken > 0.04 ? `${keep.toFixed(1)}` : `${gap.len.toFixed(1)}`) : '';
  const drop = () => { if (start.current && held !== null && Math.abs(held - start.current.keep) > 0.01) onKeep(held); start.current = null; setHeld(null); onLive(null); };
  return (
    <span data-cs="pause" data-held={held !== null} role="slider" tabIndex={-1} aria-label="Pause" aria-valuemin={0} aria-valuemax={Number(gap.len.toFixed(2))} aria-valuenow={Number(keep.toFixed(2))} aria-valuetext={`${keep.toFixed(1)} of ${gap.len.toFixed(1)} seconds kept`}
      title={`Pause of ${gap.len.toFixed(1)} s${taken > 0.04 ? `, ${keep.toFixed(1)} s kept` : ''}. Drag to change it, double-click to put it back.`} style={{ padding: '0 2px' }}
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, keep: gap.keep }; setHeld(gap.keep); }}
      onPointerMove={(e) => { if (start.current) { const next = clamp(start.current.keep + (e.clientX - start.current.x) / PX); setHeld(next); onLive(next); } }}
      onPointerUp={drop} onPointerCancel={drop}
      onDoubleClick={(e) => { e.stopPropagation(); onKeep(gap.len); }}
      onKeyDown={(e) => {
        const by = e.key === 'ArrowLeft' ? -0.1 : e.key === 'ArrowRight' ? 0.1 : 0;
        if (by) { e.preventDefault(); e.stopPropagation(); onKeep(clamp(gap.keep + by)); }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); onKeep(Math.min(gap.len, 0.05)); }
      }}>
      {label && <b>{label}</b>}
      <i style={{ width }} />
    </span>
  );
}

interface LineProps {
  s: Sentence; words: Word[]; under: Array<Strike | null>; levels: Levels | undefined; gaps: Map<number, Gap>; joins: Map<number, Join>; tight: Set<number>;
  sel: [number, number] | null; at: number; now: number; onlyCut: boolean; twin: 'first' | 'between' | 'second' | null; stamp: string;
  onKeep: (gap: Gap, keep: number) => void; onLive: (gap: Gap, keep: number | null) => void; onJoin: (join: Join) => void; onSentence: (s: Sentence, out: boolean) => void; onPlay: (s: Sentence) => void; onEdit: (i: number) => void;
}
const Line = memo(function Line({ s, words, under, levels, gaps, joins, tight, sel, at, now, onlyCut, twin, onKeep, onLive, onJoin, onSentence, onPlay, onEdit }: LineProps) {
  let gone = 0;
  for (let i = s.a; i <= s.b; i++) if (under[i]) gone++;
  const all = gone === s.b - s.a + 1;
  if (onlyCut && all) return null;
  const whys = [...new Set(under.slice(s.a, s.b + 1).flatMap((x) => (x?.why ? [x.why] : [])))];
  const items = [];
  for (let i = s.a; i <= s.b; i++) {
    const w = words[i]!;
    const join = joins.get(i);
    if (join?.kind === 'strike') items.push(
      <button key={`j${i}`} type="button" data-cs="seam" data-tight={tight.has(i)} tabIndex={-1} aria-label={`Hear the join at ${clock(join.at)} in the cut`} title={`${tight.has(i) ? 'Cut close to a word. ' : ''}Hear this join`} onPointerDown={(e) => e.stopPropagation()} onClick={() => onJoin(join)}><i /></button>,
    );
    if (!(onlyCut && under[i])) {
      const shape = wave(w, levels);
      const inside = sel !== null && i >= sel[0] && i <= sel[1];
      items.push(
        <span key={i} id={`w${i}`} data-cs="word" data-i={i} data-out={Boolean(under[i])} data-sel={inside} data-at={at === i} data-now={now === i} role="option" aria-selected={inside || at === i} aria-label={`${w.t || `Speech, ${(w.e - w.s).toFixed(1)} seconds`}${under[i] ? ', taken out' : ''}`} onDoubleClick={() => onEdit(i)} style={w.t ? undefined : { width: Math.max(28, Math.min(320, (w.e - w.s) * PX)) }}>
          <span>{w.t || clock(w.s)}</span>
          <svg viewBox={`0 0 ${shape.w} 12`} preserveAspectRatio="none" aria-hidden><path d={shape.d} fill="var(--fg-tertiary)" /></svg>
        </span>,
      );
    }
    const gap = gaps.get(i);
    if (gap && gap.after === i && gap.len >= PAUSE_SHOWN && !gap.strike) items.push(<Pause key={`g${i}`} gap={gap} onKeep={(k) => onKeep(gap, k)} onLive={(k) => onLive(gap, k)} />);
  }
  return (
    <div data-cs="line" role="group" aria-label={`Sentence ${s.n}${all ? ', taken out' : ''}`} style={{ display: 'grid', gridTemplateColumns: '14px 48px minmax(0,1fr) auto', columnGap: 6, padding: '3px 4px 5px 0' }}>
      <span style={{ position: 'relative' }}><svg width="14" aria-hidden style={{ position: 'absolute', left: 0, top: -3, height: 'calc(100% + 8px)' }}>
        {twin && <g stroke="var(--fg-secondary)" strokeWidth="1.5" fill="none">
          <line x1="4" x2="4" y1={twin === 'first' ? 19 : 0} y2={twin === 'second' ? 19 : '100%'} />
          {twin !== 'between' && <line x1="4" x2="12" y1="19" y2="19" />}
        </g>}
      </svg></span>
      <button type="button" tabIndex={-1} className="text-caption tabular-nums text-fg-tertiary text-left" style={{ background: 'none', border: 0, padding: '4px 0 0', height: 24, cursor: 'pointer' }} title="Play from here" onClick={() => onPlay(s)}>{clock(s.s, false)}</button>
      <div className="min-w-0">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', rowGap: 4 }}>{items}</div>
        {whys.length > 0 && !onlyCut && <div className="text-caption text-fg-tertiary mt-0.5" style={{ paddingLeft: 2 }}>{whys.join('. ')}</div>}
      </div>
      <div data-cs="tools" data-stay={all && !onlyCut} style={{ paddingTop: 1 }}>
        <Button variant="ghost" size="sm" tabIndex={-1} onPointerDown={(e) => e.stopPropagation()} onClick={() => onSentence(s, !all)}>{all ? 'Bring back' : 'Strike'}</Button>
      </div>
    </div>
  );
}, (a, b) => {
  // an hour of speech has a thousand lines: only the ones that changed are drawn again
  if (a.stamp !== b.stamp || a.words !== b.words || a.levels !== b.levels || a.s !== b.s || a.onlyCut !== b.onlyCut || a.twin !== b.twin || a.onKeep !== b.onKeep || a.onSentence !== b.onSentence || a.onEdit !== b.onEdit) return false;
  const touches = (p: LineProps) => `${p.at >= p.s.a && p.at <= p.s.b ? p.at : -1}|${p.now >= p.s.a && p.now <= p.s.b ? p.now : -1}|${p.sel && p.sel[1] >= p.s.a && p.sel[0] <= p.s.b ? p.sel.join() : ''}`;
  return touches(a) === touches(b);
});

function EditWord({ index, onDone }: { index: number; onDone: () => void }) {
  const { words, saveWords } = useDesk();
  const word = words[index];
  const [value, setValue] = useState(word?.t ?? '');
  const [error, setError] = useState<string | null>(null);
  if (!word) return null;
  const save = () => {
    const parts = value.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0 || value.trim() === word.t) return onDone();
    // several words typed over one share its time by their length, so captions still follow the voice
    const all = parts.reduce((n, p) => n + p.length + 1, 0);
    let t = word.s;
    const made = parts.map((p) => { const e = t + ((word.e - word.s) * (p.length + 1)) / all; const w = { t: p, s: Math.round(t * 1000) / 1000, e: Math.round(e * 1000) / 1000 }; t = e; return w; });
    saveWords([...words.slice(0, index), ...made, ...words.slice(index + 1)]).then(onDone, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label className="text-label" htmlFor="word">{word.t ? 'Correct the spelling' : 'What is said here'}</label>
      <Input id="word" value={value} autoFocus onChange={(e) => setValue(e.target.value)} />
      <p className="text-caption text-fg-secondary">This changes the caption, not the sound.</p>
      {error && <p className="text-caption" style={{ color: 'var(--status-failed)' }}>{error}</p>}
      <div className="flex gap-2"><Button type="submit" size="sm">Save</Button><Button size="sm" variant="ghost" onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

export function Script({ onlyCut }: { onlyCut: boolean }) {
  const desk = useDesk();
  const { words, list, under, compiled, cut, change, levels, twice, tight, clip, undo, redo } = desk;
  const player = usePlayer();
  const [at, setAt] = useState(0);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [now, setNow] = useState(-1);
  const [editing, setEditing] = useState<number | null>(null);
  const [bar, setBar] = useState<{ x: number; y: number } | null>(null);
  const [live, setLive] = useState<{ gap: Gap; keep: number } | null>(null);
  const dragging = useRef(false);
  const moved = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const sel = useMemo<[number, number] | null>(() => (anchor === null || (anchor === at && !moved.current) ? null : anchor < at ? [anchor, at] : [at, anchor]), [anchor, at]);
  useEffect(() => { setAt(0); setAnchor(null); setNow(-1); setEditing(null); }, [clip?.slug]);
  useEffect(() => player.onTime((t) => {
    let lo = 0, hi = words.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (words[m]!.e <= t) lo = m + 1; else hi = m; }
    setNow(words[lo] && words[lo]!.s <= t + 0.02 ? lo : -1);
  }), [player, words]);

  const gaps = useMemo(() => new Map(compiled.gaps.map((g) => [g.after, g] as const)), [compiled.gaps]);
  const joins = useMemo(() => new Map(compiled.joins.map((j) => [j.before, j] as const)), [compiled.joins]);
  const tightAt = useMemo(() => new Set(tight.map((j) => j.before)), [tight]);
  const twins = useMemo(() => { const m = new Map<number, 'first' | 'between' | 'second'>(); for (const r of twice) { m.set(r.first, 'first'); for (let k = r.first + 1; k < r.second; k++) m.set(k, 'between'); m.set(r.second, 'second'); } return m; }, [twice]);
  const stamps = useMemo(() => list.map((s) => { let t = ''; for (let i = s.a; i <= s.b; i++) { const g = gaps.get(i); t += `${under[i] ? `x${under[i]!.why ?? ''}` : '.'}${g ? g.keep.toFixed(2) : ''}${g?.strike ? 's' : ''}${joins.get(i)?.kind === 'strike' ? 'j' : ''}${tightAt.has(i) ? 't' : ''}`; } return t; }), [list, under, gaps, joins, tightAt]);

  // where the little bar goes: under the last chosen word, inside the page
  useEffect(() => {
    if (!sel || dragging.current) return setBar(null);
    const host = box.current, el = host?.querySelector(`#w${at}`);
    if (!host || !el) return setBar(null);
    const a = host.getBoundingClientRect(), b = el.getBoundingClientRect();
    setBar({ x: Math.min(a.width - 300, Math.max(66, b.left - a.left)), y: b.bottom - a.top + 4 });
  }, [sel, at, compiled]);

  const chosen: [number, number] = sel ?? [at, at];
  const allOut = useMemo(() => { for (let i = chosen[0]; i <= chosen[1]; i++) if (!under[i]) return false; return true; }, [chosen[0], chosen[1], under]); // eslint-disable-line
  const strike = useCallback((a: number, b: number, out: boolean) => { change(out ? strikeWords(words, cut, a, b) : restoreWords(words, cut, a, b)); setAnchor(null); }, [change, words, cut]);
  const onKeep = useCallback((gap: Gap, keep: number) => change({ ...cut, gaps: { ...cut.gaps, [gapKey(words[gap.after])]: Math.round(keep * 100) / 100 } }), [change, cut, words]);
  const onLive = useCallback((gap: Gap, keep: number | null) => setLive(keep === null ? null : { gap, keep }), []);
  const { play, playCut, seek } = player;
  const onJoin = useCallback((j: Join) => play([[Math.max(0, j.from - 1), j.from], [j.to, j.to + 1]], 'joins'), [play]);
  const onSentence = useCallback((s: Sentence, out: boolean) => strike(s.a, s.b, out), [strike]);
  const onPlay = useCallback((s: Sentence) => playCut(s.s - 0.05), [playCut]);
  const onEdit = useCallback((i: number) => { setAnchor(null); setEditing(i); }, []);

  const wordAt = (x: number, y: number) => { const el = document.elementFromPoint(x, y)?.closest('[data-cs=word]'); return el ? Number((el as HTMLElement).dataset.i) : -1; };
  const down = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    const i = wordAt(e.clientX, e.clientY);
    if (i < 0) { if (!(e.target as HTMLElement).closest('button')) setAnchor(null); return; }
    box.current?.focus({ preventScroll: true });
    moved.current = false;
    dragging.current = true;
    if (e.shiftKey) { setAnchor(anchor ?? at); moved.current = true; } else setAnchor(i);
    setAt(i);
  };
  const move = (e: ReactPointerEvent) => { if (!dragging.current) return; const i = wordAt(e.clientX, e.clientY); if (i >= 0 && i !== at) { moved.current = true; setAt(i); } };
  const up = () => {
    if (!dragging.current) return;
    dragging.current = false;
    if (!moved.current) { setAnchor(null); if (words[at]) seek(words[at]!.s); } else setAnchor((a) => a);
    // the bar is placed after the drag, so nothing jumps under the pointer
    const host = box.current, el = host?.querySelector(`#w${at}`);
    if (moved.current && host && el) { const a = host.getBoundingClientRect(), b = el.getBoundingClientRect(); setBar({ x: Math.min(a.width - 300, Math.max(66, b.left - a.left)), y: b.bottom - a.top + 4 }); }
  };
  const go = (i: number, extend: boolean) => {
    const next = Math.min(words.length - 1, Math.max(0, i));
    if (extend) { if (anchor === null) setAnchor(at); moved.current = true; } else setAnchor(null);
    setAt(next);
    box.current?.querySelector(`#w${next}`)?.scrollIntoView({ block: 'nearest' });
    if (!extend && words[next] && !player.playing) seek(words[next]!.s);
  };
  const key = (e: KeyboardEvent) => {
    if (e.target !== box.current) return;
    const line = list.findIndex((s) => at >= s.a && at <= s.b);
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod || e.altKey) return;
    const done = () => e.preventDefault();
    if (e.key === 'ArrowRight') { done(); go(at + 1, e.shiftKey); }
    else if (e.key === 'ArrowLeft') { done(); go(at - 1, e.shiftKey); }
    else if (e.key === 'ArrowDown') { done(); go(e.shiftKey ? (list[line + (at === list[line]?.b ? 1 : 0)]?.b ?? at) : (list[line + 1]?.a ?? at), e.shiftKey); }
    else if (e.key === 'ArrowUp') { done(); go(e.shiftKey ? (list[line - (at === list[line]?.a ? 1 : 0)]?.a ?? 0) : (at > (list[line]?.a ?? 0) ? list[line]!.a : (list[line - 1]?.a ?? 0)), e.shiftKey); }
    else if (e.key === 'Home') { done(); go(0, e.shiftKey); }
    else if (e.key === 'End') { done(); go(words.length - 1, e.shiftKey); }
    else if (e.key === 'Delete' || e.key === 'Backspace' || e.key === 'x') { done(); strike(chosen[0], chosen[1], !allOut); }
    else if (e.key === 's' && list[line]) { done(); const s = list[line]!; let out = true; for (let i = s.a; i <= s.b; i++) if (!under[i]) out = false; strike(s.a, s.b, !out); }
    else if (e.key === ' ') { done(); player.toggle(); }
    else if (e.key === 'Enter') { done(); setEditing(at); }
    else if (e.key === '[' || e.key === ']') { const gap = gaps.get(chosen[1]); if (gap && !gap.strike && gap.len > 0) { done(); onKeep(gap, Math.min(gap.len, Math.max(0, gap.keep + (e.key === '[' ? -0.1 : 0.1)))); } }
  };
  const seconds = words[chosen[1]] && words[chosen[0]] ? words[chosen[1]]!.e - words[chosen[0]]!.s : 0;
  const would = live ? compile(words, { ...cut, gaps: { ...cut.gaps, [gapKey(words[live.gap.after])]: live.keep } }, clip?.seconds ?? 0, compiled.fps).seconds : null;
  return (
    <div style={{ position: 'relative' }}>
      <div ref={box} data-cs="script" role="listbox" aria-multiselectable tabIndex={0} aria-label="The script. Arrow keys move, Shift chooses, Delete takes out or brings back, S does the whole sentence, Space plays." aria-activedescendant={`w${at}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={() => { if (dragging.current && moved.current) up(); }} onKeyDown={key} style={{ position: 'relative', paddingBottom: 48 }}>
        {list.map((s, k) => {
          const pair = twice.find((r) => r.first === k);
          return (
            <div key={`${s.a}`}>
              <Line s={s} words={words} under={under} levels={levels} gaps={gaps} joins={joins} tight={tightAt} sel={sel} at={at} now={player.playing || now >= 0 ? now : -1} onlyCut={onlyCut} twin={twins.get(k) ?? null} stamp={stamps[k] ?? ''} onKeep={onKeep} onLive={onLive} onJoin={onJoin} onSentence={onSentence} onPlay={onPlay} onEdit={onEdit} />
              {pair && (
                <div className="flex flex-wrap items-center gap-2" style={{ padding: '2px 0 6px 76px', position: 'relative' }} onPointerDown={(e) => e.stopPropagation()}>
                  <svg width="14" aria-hidden style={{ position: 'absolute', left: 0, top: 0, height: '100%' }}><line x1="4" x2="4" y1="0" y2="100%" stroke="var(--fg-secondary)" strokeWidth="1.5" /></svg>
                  <span className="text-caption text-fg-secondary">Said again at {clock(list[pair.second]!.s, false)}</span>
                  <Button size="sm" variant="ghost" onClick={() => { const a = list[pair.first]!, b = list[pair.second]!; const both: Piece[] = [[a.s - 0.1, a.e + 0.25], [b.s - 0.1, b.e + 0.2]]; play(both.map(([x, y]) => [Math.max(0, x), y]), 'piece'); }}>Hear both</Button>
                  <Button size="sm" onClick={() => { let next = cut; for (const n of pair.lose) next = strikeWords(words, next, list[n]!.a, list[n]!.b, 'you', 'Said again right after'); change(next); }}>Keep the later one</Button>
                  <Button size="sm" variant="ghost" onClick={() => { let next = cut; for (const n of [...pair.lose.slice(1), pair.second]) next = strikeWords(words, next, list[n]!.a, list[n]!.b, 'you', 'Said before'); change(next); }}>Keep the first</Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {live && would !== null && <div className="text-caption bg-bg border border-border rounded-sm px-2 py-1 tabular-nums" style={{ position: 'sticky', bottom: 12, width: 'fit-content', marginLeft: 'auto', boxShadow: 'var(--shadow-layer)' }}>{live.keep.toFixed(2)} s of pause. The cut runs {clock(would)}.</div>}
      {sel && bar && (
        <div className="flex items-center gap-1 bg-bg border border-border rounded-md p-1" role="toolbar" aria-label="Chosen words" style={{ position: 'absolute', left: bar.x, top: bar.y, zIndex: 10, boxShadow: 'var(--shadow-layer)' }}>
          <span className="text-caption text-fg-secondary px-2 tabular-nums whitespace-nowrap">{sel[1] - sel[0] + 1} {sel[1] === sel[0] ? 'word' : 'words'}, {seconds.toFixed(1)} s</span>
          <Tooltip><TooltipTrigger asChild><Button size="sm" onClick={() => { strike(sel[0], sel[1], !allOut); box.current?.focus({ preventScroll: true }); }}>{allOut ? 'Bring back' : 'Strike'}</Button></TooltipTrigger><TooltipContent>Delete</TooltipContent></Tooltip>
          <Button size="sm" variant="ghost" onClick={() => play([[words[sel[0]]!.s, words[sel[1]]!.e]], 'piece')}>Play</Button>
        </div>
      )}
      {editing !== null && (
        <Popover open onOpenChange={(o) => { if (!o) setEditing(null); }}>
          <PopoverTrigger asChild><span aria-hidden style={(() => { const host = box.current?.getBoundingClientRect(), el = box.current?.querySelector(`#w${editing}`)?.getBoundingClientRect(); return { position: 'absolute', left: host && el ? el.left - host.left : 0, top: host && el ? el.top - host.top : 0, width: el?.width ?? 1, height: el?.height ?? 1, pointerEvents: 'none' }; })()} /></PopoverTrigger>
          <PopoverContent align="start" className="p-4" style={{ width: 280 }} onCloseAutoFocus={(e) => { e.preventDefault(); box.current?.focus({ preventScroll: true }); }}><EditWord index={editing} onDone={() => setEditing(null)} /></PopoverContent>
        </Popover>
      )}
    </div>
  );
}
