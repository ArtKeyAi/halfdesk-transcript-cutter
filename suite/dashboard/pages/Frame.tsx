// One picture, every screen it goes to: drag the window once and each platform's frame follows.
import { Notice, Page, Section, Segmented, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton, Switch, EmptyState, VideoIcon, ActionButton, Button } from '@halfdesk/dashboard';
import { useMemo, useRef, useState } from 'react';
import { captionStyle, clock, cues, frameOf, keptBox, PLATFORMS, unmapper, ZOOM_MAX, type Captions, type Fit, type Framing } from '../lib/cut.mjs';
import { Still } from '../components/bits';
import { useDesk } from '../components/desk';
import { CaptionLine, placement, SafeZone } from '../components/player';
import { useWidth } from '../components/strip';
import { OneFile } from '../components/whole';
import { ClipPicker } from './Script';

/** What each way of filling the screen does with the picture. */
const FILLS: Record<Fit, string> = {
  crop: 'Drag the window on the picture to choose what stays. Zoom in to go closer.',
  blur: 'The whole picture stays, with a blurred copy of it filling the rest. Nothing is cropped.',
  pad: 'The whole picture stays, with black filling the rest. Nothing is cropped.',
};
export function Frame() {
  const { clip, cut, change, words, platformKey, platform, setPlatform, compiled, loading, missing, ready, cutName } = useDesk();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState(0.35);
  const [live, setLive] = useState<Partial<Framing> | null>(null);
  const [zones, setZones] = useState(true);
  const hold = useRef<{ x: number; y: number; from: { x: number; y: number } } | null>(null);
  const back = useMemo(() => unmapper(compiled.ranges), [compiled.ranges]);
  const picker = <ClipPicker />;
  if (loading) return <Page title="Frame"><Skeleton className="w-full h-64" /></Page>;
  if (!clip || missing || clip.width === 0) return (
    <Page title="Frame" description="Drag the picture once, and see what every platform keeps of it.">
      {clip && picker}
      {clip ? <Notice>{missing ? "This clip's files aren't in the suite any more." : 'This one is sound only, so there is nothing to frame. Pick another clip.'}</Notice> : <EmptyState icon={VideoIcon} title="Nothing to frame yet" action={<ActionButton name="add-sample">Open the sample</ActionButton>}>Add footage on the Footage page. Then choose here what a tall or square screen shows of it.</EmptyState>}
    </Page>
  );
  const t = at * Math.max(0, compiled.seconds - 0.05), source = back(t);
  const tile = Math.min(23, Math.floor((source / Math.max(0.1, clip.seconds)) * 24));
  const frame: Framing = live ? frameOf({ ...cut.frame, ...live }) : cut.frame;
  const zoom = frame.zoom ?? 1;
  const aspect = clip.width / clip.height;
  const wide = Math.min(width, 720, (aspect < 1 ? 560 : 400) * aspect), high = wide / aspect;
  const box = keptBox(clip.width, clip.height, platform.w || 16, platform.h || 9, frame);
  const k = wide / clip.width;
  const across = clip.width - box.w, down = clip.height - box.h;
  const crops = cut.frame.fit === 'crop' && (across > 2 || down > 2);
  const fits = Math.abs(clip.width / clip.height - platform.w / platform.h) < 0.01;
  const share01 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;
  const set = (next: Partial<Framing>) => change({ ...cut, frame: frameOf({ ...cut.frame, ...next }) });
  const keepZoom = () => { if (live?.zoom !== undefined) { set({ zoom: live.zoom }); setLive(null); } }; // one step to undo, not one for every bit of the slide
  const move = (x: number, y: number) => set({ x: share01(x), y: share01(y) });
  const shown = Object.entries(PLATFORMS).filter(([, p]) => p.w > 0);
  const share = Math.round((box.w * box.h * 100) / (clip.width * clip.height));
  return (
    <Page title="Frame" description="Choose what the screen shows of your picture, and how the captions look." actions={<ActionButton name="export-clip" inputs={{ clip: clip.slug, cut: cutName, platforms: platformKey }} variant="primary">{`Export for ${platform.short}`}</ActionButton>}>
      <div className="flex flex-wrap items-center justify-between gap-2">{picker}<label className="flex items-center gap-2 text-label">Show what each app covers<Switch checked={zones} onCheckedChange={setZones} aria-label="Show what each app covers" /></label></div>
      <OneFile page="frame" />
      <div ref={ref} className="flex flex-col gap-6">
        {!ready || width === 0 ? <Skeleton className="w-full h-64" /> : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'flex-start' }}>
              <div style={{ width: wide }}>
                <div style={{ position: 'relative', width: wide, height: high, borderRadius: 6, overflow: 'hidden' }}>
                  <Still clip={clip} tile={tile} />
                  {crops && (
                    <div data-cs="drag" role="slider" tabIndex={0} aria-label={`The ${platform.aspect} window`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(frame.x * 100)} aria-valuetext={`${Math.round(frame.x * 100)}% from the left, ${Math.round((frame.y ?? 0.5) * 100)}% from the top`}
                      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId); hold.current = { x: e.clientX, y: e.clientY, from: { x: cut.frame.x, y: cut.frame.y ?? 0.5 } }; }}
                      onPointerMove={(e) => { const h = hold.current; if (h) setLive({ x: across > 2 ? share01(h.from.x + (e.clientX - h.x) / (across * k)) : h.from.x, y: down > 2 ? share01(h.from.y + (e.clientY - h.y) / (down * k)) : h.from.y }); }}
                      onPointerUp={() => { if (hold.current && live) move(live.x ?? cut.frame.x, live.y ?? cut.frame.y ?? 0.5); hold.current = null; setLive(null); }} onPointerCancel={() => { hold.current = null; setLive(null); }}
                      onKeyDown={(e) => { const by = e.shiftKey ? 0.1 : 0.02, x = e.key === 'ArrowLeft' ? -by : e.key === 'ArrowRight' ? by : 0, y = e.key === 'ArrowUp' ? -by : e.key === 'ArrowDown' ? by : 0; if (x || y) { e.preventDefault(); move(cut.frame.x + x, (cut.frame.y ?? 0.5) + y); } }}
                      style={{ position: 'absolute', left: box.x * k, top: box.y * k, width: box.w * k, height: box.h * k, boxShadow: '0 0 0 2000px rgba(0,0,0,.55), inset 0 0 0 2px #fff' }}>
                      <span style={{ position: 'absolute', left: '33.3%', right: '33.3%', top: 0, bottom: 0, borderLeft: '1px solid rgba(255,255,255,.35)', borderRight: '1px solid rgba(255,255,255,.35)' }} />
                    </div>
                  )}
                  {cut.frame.fit !== 'crop' && !fits && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 16, display: 'flex', justifyContent: 'center' }}><Button onClick={() => set({ fit: 'crop' })}>Crop it: choose what stays</Button></div>}
                </div>
                <input type="range" aria-label="Moment in the cut" min={0} max={1000} value={Math.round(at * 1000)} onChange={(e) => setAt(Number(e.target.value) / 1000)} style={{ width: '100%', accentColor: 'var(--fg)', marginTop: 10 }} />
                <div className="text-caption text-fg-secondary tabular-nums flex justify-between"><span>{clock(t)} in the cut</span><span>{crops ? `${platform.short} keeps ${share}% of the picture` : cut.frame.fit === 'crop' ? `${platform.short} keeps all of it` : `${platform.short} keeps all of it, with ${cut.frame.fit === 'blur' ? 'blurred sides' : 'black bars'}`}</span></div>
              </div>
              <div className="flex flex-col gap-5 flex-1" style={{ minWidth: 260 }}>
                <Choice label="Where it goes"><Select value={platformKey} onValueChange={setPlatform}><SelectTrigger aria-label="Where it goes" style={{ width: 220 }}><SelectValue /></SelectTrigger><SelectContent>{shown.map(([key, p]) => <SelectItem key={key} value={key} description={p.aspect}>{p.title}</SelectItem>)}</SelectContent></Select></Choice>
                <Choice label="How it fills the screen" note={cut.frame.fit === 'crop' && fits && zoom <= 1.005 ? `This footage already has the shape of ${platform.short}. Zoom in to crop it closer.` : FILLS[cut.frame.fit]}><Segmented<Fit> aria-label="How it fills the screen" value={cut.frame.fit} onValueChange={(fit) => set({ fit })} options={[{ value: 'crop', label: 'Crop' }, { value: 'blur', label: 'Blurred sides' }, { value: 'pad', label: 'Black bars' }]} /></Choice>
                {cut.frame.fit === 'crop' && (
                  <Choice label={`Zoom, ${Math.round(zoom * 100)}%`} note={box.w < platform.w * 0.45 ? 'This much of the footage has to be enlarged a lot, so it may look soft.' : undefined}>
                    <div className="flex items-center gap-3 w-full"><input type="range" aria-label="Zoom" min={100} max={ZOOM_MAX * 100} step={1} value={Math.round(zoom * 100)} onChange={(e) => setLive({ zoom: Number(e.target.value) / 100 })} onPointerUp={keepZoom} onKeyUp={keepZoom} onBlur={keepZoom} style={{ width: 180, accentColor: 'var(--fg)' }} /><Button size="sm" variant="ghost" disabled={zoom <= 1.0005 && Math.abs(cut.frame.x - 0.5) < 0.0005 && cut.frame.y === undefined} onClick={() => set({ x: 0.5, y: 0.5, zoom: 1 })}>Reset</Button></div>
                  </Choice>
                )}
                <Choice label="Captions" note={cut.captions !== 'none' && !words.some((w) => w.t) ? "This clip has no words yet. Press Write down the words on the Script page, and the captions appear." : undefined}><Segmented<Captions> aria-label="Captions" value={cut.captions} onValueChange={(captions) => change({ ...cut, captions })} options={[{ value: 'word by word', label: 'Word by word' }, { value: 'clean', label: 'Clean' }, { value: 'none', label: 'None' }]} /></Choice>
                <Choice label="Zoom in at every other cut" note="A little closer each time, so one camera looks like two."><Switch checked={cut.punch} onCheckedChange={(punch) => change({ ...cut, punch })} aria-label="Zoom in at every other cut" /></Choice>
              </div>
            </div>
            <Section title="On each screen" description="Choose one to frame for it.">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-end' }}>
                {shown.map(([key, p]) => {
                  const h = p.h > p.w ? 250 : p.h === p.w ? 170 : 120, w = Math.round((h * p.w) / p.h);
                  const cue = cues(compiled, { chars: captionStyle(p).chars }).find((c) => t >= c.s && t < c.e);
                  return (
                    <button key={key} type="button" aria-pressed={key === platformKey} onClick={() => setPlatform(key)} className="text-left" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}>
                      <span style={{ display: 'block', position: 'relative', width: w, height: h, overflow: 'hidden', borderRadius: 6, background: '#000', boxShadow: key === platformKey ? '0 0 0 2px var(--bg), 0 0 0 4px var(--fg)' : '0 0 0 1px var(--border)' }}>
                        {cut.frame.fit === 'blur' && <span style={{ position: 'absolute', inset: '-10%', filter: 'blur(8px) brightness(.8)' }}><Still clip={clip} tile={tile} /></span>}
                        <Placed aspect={p.w / p.h} frame={frame}><Still clip={clip} tile={tile} /></Placed>
                        {cue && <CaptionLine words={cue.words} platform={p} style={cut.captions} width={w} now={t} />}
                        {zones && <SafeZone platform={p} />}
                      </span>
                      <span className="block text-label mt-2">{p.short}</span><span className="block text-caption text-fg-secondary">{p.aspect}{p.max && compiled.seconds > p.max ? `, over by ${clock(compiled.seconds - p.max)}` : ''}</span>
                    </button>
                  );
                })}
              </div>
            </Section>
          </>
        )}
      </div>
    </Page>
  );
}
function Placed({ aspect, frame, children }: { aspect: number; frame: Framing; children: React.ReactNode }) {
  const { clip } = useDesk();
  if (!clip) return null;
  const source = clip.width / clip.height;
  if (frame.fit === 'crop') return <span style={{ ...placement(clip, aspect, frame), display: 'block' }}>{children}</span>;
  const w = source > aspect ? 100 : (source / aspect) * 100, h = source > aspect ? (aspect / source) * 100 : 100;
  return <span style={{ position: 'absolute', display: 'block', width: `${w}%`, height: `${h}%`, left: `${(100 - w) / 2}%`, top: `${(100 - h) / 2}%` }}>{children}</span>;
}
const Choice = ({ label, note, children }: { label: string; note?: string; children: React.ReactNode }) => <div className="flex flex-col gap-2 items-start"><span className="text-label">{label}</span>{children}{note && <span className="text-caption text-fg-secondary">{note}</span>}</div>;
