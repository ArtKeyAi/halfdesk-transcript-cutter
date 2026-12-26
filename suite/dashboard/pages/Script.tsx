// The first page, and where the work is done: the script on the left is the timeline, the frame on the right plays it.
import { ActionButton, Badge, Button, EmptyState, ImportButton, Notice, Page, plural, runAction, Section, Segmented, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SetupChecklist, Skeleton, StatusDot, Switch, Table, UndoIcon, VideoIcon, WorkflowButton, PlayIcon, StopIcon } from '@halfdesk/dashboard';
import { useEffect, useRef, useState } from 'react';
import { clock, cutTitle, PLATFORMS, restoreWords, strikeWords, type Pacing, wordsOffer } from '../lib/cut.mjs';
import { text, useDesk } from '../components/desk';
import { AddFootage } from '../components/add';
import { CutButtons, Editing } from '../components/cuts';
import { Screen, usePlayer, type Piece } from '../components/player';
import { OneFile } from '../components/whole';
import { Script } from '../components/script';
import { Strip } from '../components/strip';

/** The running time, counting down to where it lands. */
function Running({ seconds }: { seconds: number }) {
  const [shown, setShown] = useState(seconds);
  const from = useRef(seconds);
  useEffect(() => {
    const start = from.current, t0 = performance.now();
    if (Math.abs(start - seconds) < 0.05 || matchMedia('(prefers-reduced-motion: reduce)').matches) { from.current = seconds; setShown(seconds); return; }
    let id = 0;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / 240), v = start + (seconds - start) * (1 - (1 - k) ** 3); from.current = v; setShown(v); if (k < 1) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [seconds]);
  return <span className="text-display tabular-nums" aria-live="polite" aria-label={`The cut runs ${clock(seconds)}`}>{clock(shown)}</span>;
}

export function ClipPicker() {
  const { clips, clip, cuts, cutName, open } = useDesk();
  if (!clip) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      <Select value={clip.slug} onValueChange={(v) => open(v)}>
        <SelectTrigger aria-label="Clip" style={{ width: 200 }}><SelectValue /></SelectTrigger>
        <SelectContent>{clips.map((c) => <SelectItem key={c.slug} value={c.slug}>{c.title.slice(0, 80)}</SelectItem>)}</SelectContent>
      </Select>
      {cuts.length > 1 && (
        <Select value={cutName} onValueChange={(v) => open(clip.slug, v)}>
          <SelectTrigger aria-label="Cut" style={{ width: 210 }}><SelectValue /></SelectTrigger>
          <SelectContent>{[...cuts].sort((a, b) => (text(a, 'name') === 'main' ? -1 : text(b, 'name') === 'main' ? 1 : text(a, 'name').localeCompare(text(b, 'name')))).map((c) => <SelectItem key={c.id} value={text(c, 'name')}>{cutTitle(c.fields).slice(0, 60)}</SelectItem>)}</SelectContent>
        </Select>
      )}
    </div>
  );
}

function useHeight() {
  const [h, setH] = useState(window.innerHeight);
  useEffect(() => { const on = () => setH(window.innerHeight); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  return h;
}
function Side({ width }: { width: number }) {
  const tall = useHeight();
  const desk = useDesk();
  const { clip, compiled, platform, platformKey, setPlatform, cut, change, words, twice, fillersLeft, tight, list, levels } = desk;
  const player = usePlayer();
  const [safe, setSafe] = useState(false);
  if (!clip) return null;
  const aspect = platform.w ? platform.w / platform.h : 16 / 9;
  // the choices under the picture stay in sight on a small laptop
  const h = Math.min(width / aspect, Math.max(210, Math.min(420, tall * 0.36))), w = Math.min(width, h * aspect);
  const joins = compiled.joins.flatMap<Piece>((j) => [[Math.max(0, j.from - 0.8), j.from], [j.to, j.to + 0.8]]);
  const over = platform.max !== null && compiled.seconds > platform.max;
  const pauses = compiled.gaps.filter((g) => !g.strike && g.len - g.keep > 0.03);
  const saved = pauses.reduce((n, g) => n + g.len - g.keep, 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-center rounded-md bg-bg-subtle p-2"><Screen width={Math.round(w)} height={Math.round(h)} safe={safe} /></div>
      {player.broken && <Notice>The preview can't play here. The cut still works, and so does the export.</Notice>}
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0"><Running seconds={compiled.seconds} /><div className="text-caption text-fg-secondary tabular-nums">from {clock(clip.seconds)}, {plural(compiled.joins.length, 'join', 'joins')}</div></div>
        <div className="flex gap-1">
          <Button variant="secondary" aria-label={player.playing ? 'Stop' : 'Play the cut'} onClick={player.toggle}>{player.playing ? <StopIcon /> : <PlayIcon />}{player.playing ? 'Stop' : 'Play'}</Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" disabled={joins.length === 0} onClick={() => player.play(joins, 'joins')}>Hear the joins</Button>
        <Button size="sm" variant="ghost" onClick={() => player.play([[0, clip.seconds]], 'original', player.time() >= clip.seconds - 0.2 ? 0 : player.time())}>Play the original</Button>
        {platform.w > 0 && platform.h > platform.w && <Button size="sm" variant="ghost" aria-pressed={safe} onClick={() => setSafe(!safe)}>{safe ? 'Hide app buttons' : 'Show app buttons'}</Button>}
      </div>
      {clip.width > 0 && (
        <div className="flex items-center gap-2">
          <Select value={platformKey} onValueChange={setPlatform}>
            <SelectTrigger aria-label="Platform" className="flex-1 min-w-0"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(PLATFORMS).filter(([, p]) => p.w > 0).map(([k, p]) => <SelectItem key={k} value={k} description={p.max && compiled.seconds > p.max ? `Over by ${clock(compiled.seconds - p.max)}` : `${p.aspect}, fits`}>{p.title}</SelectItem>)}</SelectContent>
          </Select>
          <span className="text-caption text-fg-secondary flex items-center gap-1 whitespace-nowrap">{over && <StatusDot tone="failed" />}{over ? `Over by ${clock(compiled.seconds - (platform.max ?? 0))}` : `Fits ${platform.aspect}`}</span>
        </div>
      )}
      <div className="border-t border-border flex flex-col gap-2" style={{ paddingTop: 12 }}>
        <Row label="Pauses" note={saved > 0.05 ? `${clock(saved)} shorter` : 'Left as they are'}>
          <Segmented<Pacing> aria-label="Pauses" value={cut.pacing} onValueChange={(pacing) => change({ ...cut, pacing })} options={[{ value: 'leave', label: 'As is' }, { value: 'natural', label: 'Natural' }, { value: 'snappy', label: 'Snappy' }]} />
        </Row>
        {words.some((x) => x.t) && (
          <Row label="Fillers" note={fillersLeft.length ? plural(fillersLeft.length, 'um or uh', 'ums and uhs') : 'None left'}>
            {fillersLeft.length > 0 && <Button size="sm" onClick={() => { let next = cut; for (const i of fillersLeft) next = strikeWords(words, next, i, i, 'you', 'Filler'); change(next); }}>Strike all</Button>}
          </Row>
        )}
        {twice.length > 0 && <Row label="Said twice" note={`Line ${list[twice[0]!.first]!.n} and line ${list[twice[0]!.second]!.n}`}><Button size="sm" onClick={() => { let next = cut; for (const r of twice) for (const n of r.lose) next = strikeWords(words, next, list[n]!.a, list[n]!.b, 'you', 'Said again right after'); change(next); }}>Keep the later</Button></Row>}
        {tight.length > 0 && <Row label="Close joins" note={`${tight.length} cut near a word`}><Button size="sm" onClick={() => player.play(tight.flatMap<Piece>((j) => [[Math.max(0, j.from - 0.9), j.from], [j.to, j.to + 0.9]]), 'joins')}>Hear them</Button></Row>}
        {cut.strikes.length > 0 && <Row label="Start over" note={plural(cut.strikes.length, 'strike', 'strikes')}><Button size="sm" variant="ghost" onClick={() => change({ ...restoreWords(words, cut, 0, words.length - 1), gaps: {} })}>Bring all back</Button></Row>}
        {!levels?.db.length && clip.width > 0 && <p className="text-caption text-fg-secondary">This footage has no sound, so it comes in two-second pieces.</p>}
      </div>
    </div>
  );
}
const Row = ({ label, note, children }: { label: string; note: string; children?: React.ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-2" style={{ minHeight: 28 }}><div className="min-w-0"><div className="text-label">{label}</div><div className="text-caption text-fg-secondary tabular-nums truncate">{note}</div></div>{children}</div>
);

function NoWords() {
  const { clip, source, words, levels, reread } = useDesk();
  const [note, setNote] = useState<string | null>(null);
  if (!clip || source || clip.width + words.length === 0) return null;
  if (!levels) return null;
  const offer = wordsOffer(clip.speech, levels.db.length);
  if (offer === 'silent') return <Notice>This one has no sound, so it comes in even pieces. Strike the ones you don't want.</Notice>;
  return (
    <Notice>
      <div className="flex flex-col gap-2">
        <span>{offer === 'speech' ? 'These are the stretches of speech. You can cut by them now, or put the words on them first.' : "No voice stands out from the room here, so it comes in even pieces. If someone is talking, put the words on it."}</span>
        <div className="flex flex-wrap items-start gap-2">
          <ActionButton name="transcribe" inputs={{ clip: clip.slug }} size="sm">Write down the words</ActionButton>
          <ImportButton accept={['srt', 'vtt', 'json']} multiple={false} title="Choose a transcript" size="sm" onImport={async (files) => { const f = files[0]; if (!f) return; const r = await runAction('attach-transcript', { clip: clip.slug, file: f.path }); reread(); setNote(r.kind === 'quick' ? (r.ok ? null : (r.error ?? 'That file could not be read.')) : null); }}>Use a transcript file</ImportButton>
          <ActionButton name="transcribe-cloud" inputs={{ clip: clip.slug }} size="sm" variant="ghost">Use ElevenLabs</ActionButton>
        </div>
        {note && <span style={{ color: 'var(--status-failed)' }}>{note}</span>}
      </div>
    </Notice>
  );
}

function List() {
  const { list, under, words, change, cut } = useDesk();
  const player = usePlayer();
  const rows = list.map((s) => { let n = 0; for (let i = s.a; i <= s.b; i++) if (under[i]) n++; const all = n === s.b - s.a + 1; return { ...s, state: all ? 'Out' : n ? 'Part' : 'In', all, why: [...new Set(under.slice(s.a, s.b + 1).flatMap((x) => (x?.why ? [x.why] : [])))].join('. '), length: s.e - s.s }; });
  return <Table rows={rows} rowKey={(r) => String(r.a)} caption="Every sentence, with its time and whether it is in the cut" limit={200} onRowClick={(r) => player.playCut(r.s)} columns={[
    { key: 'n', title: 'Line', numeric: true, width: '64px' },
    { key: 's', title: 'Starts', numeric: true, width: '84px', render: (r) => clock(r.s) },
    { key: 'length', title: 'Length', numeric: true, width: '84px', render: (r) => `${r.length.toFixed(1)} s` },
    { key: 'text', title: 'What is said', render: (r) => r.text || 'Speech' },
    { key: 'state', title: 'Cut', width: '72px' },
    { key: 'why', title: 'Why', render: (r) => r.why || '–' },
    { key: 'go', title: '', sortable: false, sticky: true, render: (r) => <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); change(r.all ? restoreWords(words, cut, r.a, r.b) : strikeWords(words, cut, r.a, r.b)); }}>{r.all ? 'Bring back' : 'Strike'}</Button> },
  ]} />;
}

type View = 'all' | 'cut' | 'list';
export function ScriptPage() {
  const desk = useDesk();
  const { clip, loading, error, missing, ready, compiled, cutName, platform, platformKey, canUndo, undo, problem, cut } = desk;
  const [view, setView] = useState<View>('all');
  const [frame, setFrame] = useState(1200);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = host.current; if (!el) return; const o = new ResizeObserver(([e]) => setFrame(e!.contentRect.width)); o.observe(el); return () => o.disconnect(); }, [clip !== null]);
  const side = frame > 980 ? 296 : 252;
  if (error) return <Page title="Script"><Notice tone="failed">{error}</Notice></Page>;
  if (loading) return <Page title="Script"><Skeleton className="w-full h-64" /></Page>;
  if (!clip) return (
    <Page title="Script" description="Your footage, set as a page you can read. Strike a sentence and it leaves the video.">
      <SetupChecklist />
      <EmptyState icon={VideoIcon} title="Bring in something you filmed" action={<div className="flex flex-wrap items-start justify-center gap-2"><AddFootage variant="primary" /><ActionButton name="add-sample">Open the sample</ActionButton></div>}>
        A talk, an interview, a screen recording, a voice memo. It's read into words and pauses here, and stays on this computer. The sample needs nothing installed.
      </EmptyState>
    </Page>
  );
  return (
    <Page title="Script" actions={missing ? undefined : <div className="flex flex-wrap items-start gap-2">
      <WorkflowButton workflow="rough-cut" inputs={{ clip: clip.slug, cut: cutName }}>Make a rough cut</WorkflowButton>
      <ActionButton name="export-clip" inputs={{ clip: clip.slug, cut: cutName, platforms: platformKey }} variant="primary">{`Export for ${platform.short}`}</ActionButton>
    </div>}>
      <div ref={host} className="flex flex-col gap-4">
        <SetupChecklist />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0"><ClipPicker /><CutButtons />{clip.sample && <Badge>Sample</Badge>}</div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="ghost" disabled={!canUndo} onClick={undo}><UndoIcon />Undo</Button>
            <Segmented<View> aria-label="View" value={view} onValueChange={setView} options={[{ value: 'all', label: 'Everything' }, { value: 'cut', label: 'Only the cut' }, { value: 'list', label: 'Table' }]} />
          </div>
        </div>
        <Editing />
        <OneFile page="script" />
        {problem && <Notice tone="failed">{problem}</Notice>}
        {missing ? <Notice tone="failed">The files of this clip aren't in the suite any more. Add the footage again on the Footage page.</Notice> : !ready ? <Skeleton className="w-full h-64" /> : (
          <>
            <Strip />
            <NoWords />
            <div style={{ display: 'grid', gridTemplateColumns: `minmax(0,1fr) ${side}px`, columnGap: frame > 980 ? 32 : 20, alignItems: 'start' }}>
              <div className="min-w-0">
                {compiled.seconds === 0 && <Notice>Everything is struck. Bring a sentence back to have a cut.</Notice>}
                {view === 'list' ? <List /> : <Script onlyCut={view === 'cut'} />}
                <Section><p className="text-caption text-fg-tertiary">Drag over words and press Delete. Drag a pause to squeeze it. Click a mark where two parts meet to hear the join. Double-click a word to correct it. Keys: arrows, Shift, Delete, S for the sentence, Space to play, brackets for the pause.</p></Section>
              </div>
              <div style={{ position: 'sticky', top: 0, maxHeight: '100vh', overflowY: 'auto', scrollbarWidth: 'none', paddingBottom: 16 }}><Side width={side - 16} /></div>
            </div>
          </>
        )}
      </div>
    </Page>
  );
}
