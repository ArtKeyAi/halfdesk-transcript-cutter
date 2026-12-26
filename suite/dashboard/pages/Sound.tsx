// Before and after: the same cut, untouched and finished, on one line chart and under one play button.
import { ActionButton, AudioIcon, Button, EmptyState, fileUrl, LineChart, Notice, Page, PlayIcon, Section, runAction, Segmented, Skeleton, Spinner, StopIcon, Table, useJsonFile, useRuns } from '@halfdesk/dashboard';
import { useEffect, useRef, useState } from 'react';
import { clock, compile, fingerprint, PLATFORMS, type Voice } from '../lib/cut.mjs';
import { useDesk, useEnded } from '../components/desk';
import { OneFile } from '../components/whole';
import { ClipPicker } from './Script';

interface Measured { lufs: number | null; peak: number | null; range: number | null; room?: number | null }
interface Report { platform: string; target: number; tolerance: number; voice: Voice; left: boolean; fingerprint: string; seconds: number; ext: string; before: Measured; after: Measured; curve: Array<[number, number, number | null]> }
const fig = (n: number | null | undefined, unit: string) => (typeof n === 'number' && Number.isFinite(n) ? `${(Math.round(n * 10) / 10 || 0).toFixed(1)} ${unit}` : 'Not measured');

/** What each level does, in the words of someone who only wants it to sound better. */
const LEVELS: Array<{ value: Voice; label: string; says: string }> = [
  { value: 'off', label: 'Off', says: 'The voice is left as it was recorded. Only the loudness is set for the platform.' },
  { value: 'light', label: 'Light', says: 'Takes out rumble and evens the voice. For a good microphone in a quiet room.' },
  { value: 'medium', label: 'Medium', says: 'Also turns the room down behind the voice: hiss, fans, traffic. For most phone recordings.' },
  { value: 'strong', label: 'Strong', says: 'Turns the room down the most. For a crowd or a noisy street. Listen that the voice still sounds natural.' },
];

export function Sound() {
  const { clip, cut, apply, words, cutName, loading, missing, ready, platformKey, levels } = useDesk();
  const report = useJsonFile<Report>(clip && ready ? `clips/${clip.slug}/sound-${cutName}.json` : null);
  const ended = useEnded(), look = useRef(report.refresh);
  look.current = report.refresh;
  useEffect(() => { if (ended) look.current(); }, [ended]);
  // choosing a level is all it takes: the cut is saved, then its sound is made with it
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const going = (useRuns({ limit: 10 }).data ?? []).some((run) => run.kind === 'action' && run.action?.name === 'check-sound' && (run.status === 'running' || run.status === 'waiting'));
  const working = asked || going;
  const make = async (voice: Voice) => {
    if (!clip) return;
    setAsked(true); setError(null);
    try { await apply({ ...cut, voice }); await runAction('check-sound', { clip: clip.slug, cut: cutName, platform: platformKey }); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { window.setTimeout(() => setAsked(false), 800); }
  };
  const a = useRef<HTMLAudioElement>(null), b = useRef<HTMLAudioElement>(null);
  const [which, setWhich] = useState<'before' | 'after'>('after');
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const r = report.data && Array.isArray(report.data.curve) ? report.data : null;
  useEffect(() => { setPlaying(false); setAt(0); }, [clip?.slug, cutName, r?.fingerprint]);
  // both run together and one is silent, so changing over is instant
  useEffect(() => { if (a.current) a.current.muted = which !== 'before'; if (b.current) b.current.muted = which !== 'after'; }, [which, r]);
  const toggle = () => { const x = a.current, y = b.current; if (!x || !y) return; if (playing) { x.pause(); y.pause(); setPlaying(false); } else { if (y.ended) { x.currentTime = 0; y.currentTime = 0; } x.currentTime = y.currentTime; void Promise.all([x.play(), y.play()]).then(() => setPlaying(true), () => setPlaying(false)); } };
  if (loading) return <Page title="Sound"><Skeleton className="w-full h-64" /></Page>;
  if (!clip) return <Page title="Sound" description="Hear a cut before and after its sound is fixed."><EmptyState icon={AudioIcon} title="Nothing to listen to yet" action={<ActionButton name="add-sample">Open the sample</ActionButton>}>Add footage first. Voices are then evened out and brought to the loudness each platform plays at.</EmptyState></Page>;
  const silent = levels !== undefined && levels.db.length === 0;
  const fresh = r && ready && r.fingerprint === fingerprint(compile(words, cut, clip.seconds, 30), { ...cut, captions: 'none', frame: null as never, punch: null as never });
  const target = PLATFORMS[r?.platform ?? platformKey]!;
  return (
    <Page title="Sound" description="Clean up the voice, hear it before and after, then export. The loudness is set for the platform by itself." actions={<div className="flex flex-wrap items-start gap-2">{ready && <ActionButton name="export-clip" inputs={{ clip: clip.slug, cut: cutName, platforms: clip.width > 0 ? platformKey : 'podcast' }} variant="primary">{`Export for ${clip.width > 0 ? PLATFORMS[platformKey]!.short : 'a podcast'}`}</ActionButton>}</div>}>
      <div className="flex flex-wrap items-center justify-between gap-3"><ClipPicker /></div>
      <OneFile page="sound" />
      {ready && !silent && !missing && (
        <div className="flex flex-col gap-3 border border-border rounded-md p-4 items-start">
          <span className="text-label">Clean up the voice</span>
          <Segmented<Voice> aria-label="Clean up the voice" value={cut.voice} onValueChange={(voice) => void make(voice)} options={LEVELS.map(({ value, label }) => ({ value, label }))} />
          <p className="text-body text-fg-secondary">{LEVELS.find((l) => l.value === cut.voice)?.says}</p>
          <div role="status" className="flex flex-wrap items-center gap-2 text-body">{working ? <><Spinner className="size-4" /><span>Cleaning the sound. You can listen in a moment.</span></> : fresh ? <span>Done. Press Play below, and switch between Before and After. Every export of this cut uses it.</span> : <><Button variant="primary" size="sm" onClick={() => void make(cut.voice)}>{r ? 'Clean it again' : 'Clean the sound'}</Button><span className="text-fg-secondary">{r ? 'This cut has changed since its sound was made.' : 'Or pick a level: it starts by itself.'}</span></>}</div>
          {error && <Notice tone="failed">{error}</Notice>}
        </div>
      )}
      {missing ? <Notice tone="failed">This clip's files aren't in the suite any more.</Notice> : silent ? <EmptyState icon={AudioIcon} title="No sound in this footage">There is nothing to fix here. It exports as a silent video.</EmptyState> : !r ? (
        report.loading && !report.error ? <Skeleton className="w-full h-64" /> : <EmptyState icon={AudioIcon} title="Hear it before and after">Clean the sound above. Then play it here, and switch between before and after while it plays. Your footage isn't changed.</EmptyState>
      ) : (
        <>
          {r.left && <Notice>This is quiet room sound, so its level was left alone. Raising it to a voice's loudness would only raise the noise.</Notice>}
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={toggle}>{playing ? <StopIcon /> : <PlayIcon />}{playing ? 'Stop' : 'Play'}</Button>
            <Segmented aria-label="Which one you hear" value={which} onValueChange={setWhich} options={[{ value: 'before', label: 'Before' }, { value: 'after', label: 'After' }]} />
            <input type="range" aria-label="Place in the cut" min={0} max={Math.max(1, Math.round(r.seconds * 10))} value={Math.round(at * 10)} onChange={(e) => { const t = Number(e.target.value) / 10; setAt(t); if (a.current) a.current.currentTime = t; if (b.current) b.current.currentTime = t; }} style={{ flex: 1, minWidth: 160, accentColor: 'var(--fg)' }} />
            <span className="text-caption text-fg-secondary tabular-nums">{clock(at)} of {clock(r.seconds)}</span>
            <audio ref={a} src={`${fileUrl(`clips/${clip.slug}/before-${cutName}.${r.ext === 'm4a' ? 'm4a' : 'webm'}`)}?v=${r.fingerprint}`} preload="auto" />
            <audio ref={b} src={`${fileUrl(`clips/${clip.slug}/after-${cutName}.${r.ext === 'm4a' ? 'm4a' : 'webm'}`)}?v=${r.fingerprint}`} preload="auto" onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} onEnded={() => setPlaying(false)} />
          </div>
          <LineChart data={r.curve.map(([t, before, after]) => ({ t, before: Math.max(-60, before), after: after === null ? null : Math.max(-60, after), target: r.target }))} x="t" series={[{ key: 'after', label: 'After' }, { key: 'before', label: 'Before' }, { key: 'target', label: `${target.short} target` }]} height={260} format={(v) => `${Math.round(v)}`} formatX={(v) => clock(Number(v), false)} label="Loudness over the cut in LUFS, before and after" empty="Nothing was loud enough to measure." />
          <Section title="What was measured" description={`For ${target.title}: ${r.target} LUFS, within ${r.tolerance}, and peaks under -1 dBTP.`}>
            <Table caption="Measured before and after" rowKey={(x) => x.what} rows={[
              { what: 'Loudness over the whole cut', before: fig(r.before.lufs, 'LUFS'), after: fig(r.after.lufs, 'LUFS') },
              ...(typeof r.before.room === 'number' && typeof r.after.room === 'number' ? [{ what: 'Voice above the room noise', before: fig(r.before.room, 'dB'), after: fig(r.after.room, 'dB') }] : []),
              { what: 'Highest peak', before: fig(r.before.peak, 'dBTP'), after: fig(r.after.peak, 'dBTP') },
              { what: 'Between quiet and loud parts', before: fig(r.before.range, 'LU'), after: fig(r.after.range, 'LU') },
            ]} columns={[{ key: 'what', title: 'Measure', sortable: false }, { key: 'before', title: 'Before', numeric: true, sortable: false, width: '150px' }, { key: 'after', title: 'After', numeric: true, sortable: false, width: '150px' }]} />
          </Section>
        </>
      )}
    </Page>
  );
}
