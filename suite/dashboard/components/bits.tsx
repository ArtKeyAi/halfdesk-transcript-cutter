import { fileUrl, GateCard, Section, StatusDot, useApprovals, type GateKind } from '@halfdesk/dashboard';
import { useState, type CSSProperties } from 'react';
import { isSlug, type Clip } from './desk';

/** One of the 24 pictures taken across a clip, filling its box. */
export function Still({ clip, tile, style }: { clip: Clip; tile: number; style?: CSSProperties }) {
  const k = Math.min(23, Math.max(0, tile));
  if (clip.width === 0 || !isSlug(clip.slug)) return <div style={{ width: '100%', height: '100%', background: 'var(--bg-emphasis)', ...style }} />;
  return <div role="presentation" style={{ width: '100%', height: '100%', backgroundColor: 'var(--bg-emphasis)', backgroundImage: `url("${fileUrl(`clips/${clip.slug}/tiles.jpg`)}")`, backgroundSize: '600% 400%', backgroundPosition: `${((k % 6) / 5) * 100}% ${(Math.floor(k / 6) / 3) * 100}%`, ...style }} />;
}
/** A clip as a picture you run the pointer along: the whole clip passes by. */
export function Film({ clip, height = 150 }: { clip: Clip; height?: number }) {
  const [tile, setTile] = useState(2);
  const [on, setOn] = useState(false);
  const aspect = clip.width > 0 && clip.height > 0 ? clip.width / clip.height : 16 / 9;
  return (
    <div data-cs="film" style={{ position: 'relative', height, background: 'var(--bg-muted)', borderRadius: 6, overflow: 'hidden', display: 'flex', justifyContent: 'center' }} onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setTile(Math.floor(((e.clientX - b.left) / b.width) * 24)); setOn(true); }} onPointerLeave={() => { setTile(2); setOn(false); }}>
      {clip.width > 0 ? <div style={aspect > 1.3 ? { width: '100%', aspectRatio: String(aspect), flex: 'none', alignSelf: 'center' } : { height: '100%', aspectRatio: String(aspect), flex: 'none' }}><Still clip={clip} tile={tile} /></div> : <span className="text-caption text-fg-secondary" style={{ alignSelf: 'center' }}>Sound only</span>}
      {on && clip.width > 0 && <i style={{ position: 'absolute', left: `${((tile + 0.5) / 24) * 100}%`, bottom: 0, width: 2, height: 10, background: '#fff', boxShadow: '0 0 0 1px rgba(0,0,0,.4)' }} />}
    </div>
  );
}
export function Waiting({ kinds, title }: { kinds: GateKind[]; title: string }) {
  const gates = (useApprovals().data ?? []).flatMap((a) => (a.type === 'gate' && kinds.includes(a.gate.spec.kind) ? [a] : []));
  if (gates.length === 0) return null;
  return <Section title={title} count={gates.length}><div className="flex flex-col gap-3">{gates.map((a) => <GateCard key={a.key} run={a.run} gate={a.gate} stepTitle={a.stepTitle} />)}</div></Section>;
}
export function State({ value }: { value: string }) {
  const tone = value === 'ready' || value === 'done' || value === 'pass' ? 'running' : value === 'worth a look' || value === 'warn' ? 'waiting' : value === 'needs work' || value === 'failed' || value === 'fail' ? 'failed' : null;
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap">{tone && <StatusDot tone={tone} />}{value === 'warn' ? 'Look' : value ? value[0]!.toUpperCase() + value.slice(1) : '–'}</span>;
}
