// The same job on many clips: a recipe says how, the batch says which.
import { ActionButton, Badge, Button, deleteRecord, EmptyState, Input, LayersIcon, Notice, Page, plural, ProposeScheduleButton, Section, Segmented, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Sheet, Switch, Table, upsertRecord, useCollection, type RecordRow } from '@halfdesk/dashboard';
import { useState } from 'react';
import { PLATFORMS } from '../lib/cut.mjs';
import { Step } from '../components/add';
import { State } from '../components/bits';
import { text, useDesk } from '../components/desk';

const STARTERS = [
  { name: 'Talking head to vertical', platforms: 'reels, shorts, tiktok', retakes: true, fillers: true, pacing: 'snappy', fit: 'crop', captions: 'word by word', voice: 'medium', punch: true },
  { name: 'Full length for YouTube', platforms: 'youtube', retakes: true, fillers: true, pacing: 'natural', fit: 'blur', captions: 'none', voice: 'light', punch: false },
  { name: 'Sound only', platforms: 'podcast', retakes: true, fillers: true, pacing: 'natural', fit: 'crop', captions: 'none', voice: 'medium', punch: false },
];
type Draft = { id: string | null; name: string; platforms: string; retakes: boolean; fillers: boolean; pacing: string; fit: string; captions: string; voice: string; punch: boolean };
const draftOf = (r?: RecordRow): Draft => ({ id: r?.id ?? null, name: r ? text(r, 'name') : '', platforms: r ? text(r, 'platforms') : 'reels', retakes: r?.fields.retakes !== false, fillers: r?.fields.fillers !== false, pacing: (r && text(r, 'pacing')) || 'natural', fit: (r && text(r, 'fit')) || 'crop', captions: (r && text(r, 'captions')) || 'word by word', voice: (r && text(r, 'voice')) || 'light', punch: r?.fields.punch === true });
const places = (t: string) => t.split(/[,\s]+/).filter(Boolean);
const says = (r: RecordRow) => { const d = draftOf(r); return [[d.retakes && 'repeats', d.fillers && 'ums'].filter(Boolean).join(' and ') + (d.retakes || d.fillers ? ' out' : ''), d.pacing === 'leave' ? 'pauses as they are' : `${d.pacing} pauses`, d.captions === 'none' ? 'no captions' : `${d.captions} captions`, d.voice === 'off' ? 'sound level only' : `${d.voice} voice clean-up`].filter(Boolean).join(', '); };
const problemOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function Recipes() {
  const { clips } = useDesk();
  const recipes = useCollection('recipes', { limit: 200 });
  const batch = useCollection('batch', { limit: 1000 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [sheet, setSheet] = useState(false);
  const [recipe, setRecipe] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const list = recipes.data ?? [], jobs = batch.data ?? [];
  const waiting = jobs.filter((j) => text(j, 'status') === 'waiting').length;
  const active = list.find((r) => r.id === recipe) ?? list[0];
  const titleOf = (slug: string) => clips.find((c) => c.slug === slug)?.title ?? slug;
  const edit = (d: Draft) => { setDraft(d); setSheet(true); setError(null); };
  const attempt = (work: Promise<unknown>) => work.then(() => setError(null), (e: unknown) => setError(problemOf(e)));
  const add = () => attempt(Promise.all(chosen.map((clip) => upsertRecord({ collection: 'batch', fields: { clip, recipe: active ? text(active, 'name') : '', cut: 'main', status: 'waiting' } }))).then(() => setChosen([])));
  const save = async () => { if (!draft) return; const { id, ...fields } = draft; if (!fields.name.trim() || places(fields.platforms).length === 0) return setError('Give the recipe a name and at least one platform.'); await attempt(upsertRecord({ collection: 'recipes', ...(id ? { id } : {}), fields }).then(() => setSheet(false))); };
  return (
    <Page title="Recipes" description="Work out how you like one clip done, then have it done to all of them." actions={<Button onClick={() => edit(draftOf())}>New recipe</Button>}>
      {error && !sheet && <Notice tone="failed">{error}</Notice>}
      {list.length === 0 && !recipes.loading ? (
        <EmptyState icon={LayersIcon} title="No recipes yet" action={<Button variant="primary" onClick={() => void attempt(Promise.all(STARTERS.map((fields) => upsertRecord({ collection: 'recipes', fields }))))}>Add three to start from</Button>}>A recipe says what goes, how pauses feel, the frame, the captions, the sound and where it all goes. You can change every part.</EmptyState>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
          {list.slice(0, 60).map((r) => (
            <button key={r.id} type="button" onClick={() => edit(draftOf(r))} className="text-left border border-border rounded-md p-4 flex flex-col gap-2 min-w-0" style={{ background: 'var(--bg)', cursor: 'pointer' }}>
              <span className="text-label line-clamp-2" title={text(r, 'name')}>{text(r, 'name')}</span>
              <span className="text-caption text-fg-secondary line-clamp-3">{says(r).replace(/^./, (c) => c.toUpperCase())}.</span>
              <span className="flex flex-wrap gap-1 mt-1">{places(text(r, 'platforms')).slice(0, 8).map((p, i) => <Badge key={i}>{PLATFORMS[p]?.short ?? p.slice(0, 20)}</Badge>)}</span>
            </button>
          ))}
        </div>
      )}
      <Section title="Do many clips at once" description="Each clip gets the recipe, and one file for every platform in it.">
        {clips.length === 0 ? <p className="text-body text-fg-secondary">Add footage first, then choose the clips here.</p> : list.length > 0 && (
          <div className="flex flex-col gap-6 border border-border rounded-md p-4">
            <Step n={1} text="Choose the clips."><div className="flex flex-wrap gap-2" role="group" aria-label="Clips to add">{clips.slice(0, 60).map((c) => <Button key={c.row.id} size="sm" variant={chosen.includes(c.slug) ? 'primary' : 'secondary'} aria-pressed={chosen.includes(c.slug)} onClick={() => setChosen((x) => (x.includes(c.slug) ? x.filter((s) => s !== c.slug) : [...x, c.slug]))}><span className="truncate max-w-48" title={c.title}>{c.title}</span></Button>)}</div></Step>
            <Step n={2} text="Choose the recipe, and add them to the list.">
              <div className="flex flex-wrap items-center gap-2 w-full">
                <Select value={active?.id ?? ''} onValueChange={setRecipe}><SelectTrigger aria-label="Recipe" className="min-w-0" style={{ width: 260 }}><SelectValue placeholder="Recipe" /></SelectTrigger><SelectContent>{list.map((r) => <SelectItem key={r.id} value={r.id}>{text(r, 'name').slice(0, 60)}</SelectItem>)}</SelectContent></Select>
                <Button disabled={chosen.length === 0 || !active} onClick={() => void add()}>{chosen.length ? `Add ${plural(chosen.length, 'clip', 'clips')}` : 'Choose clips first'}</Button>
              </div>
            </Step>
            <Step n={3} text={waiting ? `Start. ${plural(waiting, 'clip is', 'clips are')} waiting in the list below.` : 'Start, once there are clips in the list below.'}><div className="flex flex-wrap items-start gap-2"><ActionButton name="run-batch" variant="primary">Run the list</ActionButton><ProposeScheduleButton action="run-batch" cron="17 2 * * *" title="Run the batch at night">Run it every night</ProposeScheduleButton></div></Step>
          </div>
        )}
        <div style={{ marginTop: 20 }}><Table rows={jobs} loading={batch.loading && !batch.data} rowKey={(j) => j.id} limit={50} caption="The list" empty="The list is empty. Choose clips and a recipe to fill it." columns={[
          { key: 'clip', title: 'Clip', value: (j) => titleOf(text(j, 'clip')), render: (j) => titleOf(text(j, 'clip')) },
          { key: 'recipe', title: 'Recipe', value: (j) => text(j, 'recipe'), render: (j) => text(j, 'recipe') },
          { key: 'status', title: 'Status', width: '110px', value: (j) => text(j, 'status'), render: (j) => <State value={text(j, 'status')} /> },
          { key: 'result', title: 'What came of it', value: (j) => text(j, 'result'), render: (j) => text(j, 'result') || '–' },
          { key: 'x', title: '', sortable: false, sticky: true, render: (j) => <Button size="sm" variant="ghost" onClick={() => void attempt(deleteRecord({ collection: 'batch', id: j.id }))}>Remove</Button> },
        ]} /></div>
      </Section>
      <Sheet open={sheet && draft !== null} onOpenChange={setSheet} title={draft?.id ? 'Change the recipe' : 'New recipe'} actions={<div className="flex gap-2"><Button variant="primary" onClick={() => void save()}>Save</Button>{draft?.id && <Button variant="ghost" onClick={() => void attempt(deleteRecord({ collection: 'recipes', id: draft.id! }).then(() => setSheet(false)))}>Delete the recipe</Button>}</div>}>
        {draft && (
          <div className="flex flex-col gap-5">
            {error && <Notice tone="failed">{error}</Notice>}
            <Part label="Name"><Input aria-label="Name" value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Part>
            <Part label="Where it goes"><div className="flex flex-wrap gap-1">{Object.entries(PLATFORMS).map(([k, p]) => { const on = places(draft.platforms).includes(k); return <Button key={k} size="sm" variant={on ? 'primary' : 'secondary'} aria-pressed={on} onClick={() => setDraft({ ...draft, platforms: (on ? places(draft.platforms).filter((x) => x !== k) : [...places(draft.platforms), k]).join(', ') })}>{p.short}</Button>; })}</div></Part>
            <Flip label="Drop the earlier of two takes" value={draft.retakes} onChange={(retakes) => setDraft({ ...draft, retakes })} />
            <Flip label="Drop ums and uhs" value={draft.fillers} onChange={(fillers) => setDraft({ ...draft, fillers })} />
            <Part label="Pauses"><Segmented aria-label="Pauses" value={draft.pacing} onValueChange={(pacing) => setDraft({ ...draft, pacing })} options={[{ value: 'leave', label: 'As is' }, { value: 'natural', label: 'Natural' }, { value: 'snappy', label: 'Snappy' }]} /></Part>
            <Part label="When the shape doesn't match"><Segmented aria-label="Frame" value={draft.fit} onValueChange={(fit) => setDraft({ ...draft, fit })} options={[{ value: 'crop', label: 'Crop' }, { value: 'blur', label: 'Blurred sides' }, { value: 'pad', label: 'Black bars' }]} /></Part>
            <Part label="Captions"><Segmented aria-label="Captions" value={draft.captions} onValueChange={(captions) => setDraft({ ...draft, captions })} options={[{ value: 'word by word', label: 'Word by word' }, { value: 'clean', label: 'Clean' }, { value: 'none', label: 'None' }]} /></Part>
            <Part label="Voice clean-up"><Segmented aria-label="Voice clean-up" value={draft.voice} onValueChange={(voice) => setDraft({ ...draft, voice })} options={[{ value: 'off', label: 'Off' }, { value: 'light', label: 'Light' }, { value: 'medium', label: 'Medium' }, { value: 'strong', label: 'Strong' }]} /></Part>
            <Flip label="Zoom in at every other cut" value={draft.punch} onChange={(punch) => setDraft({ ...draft, punch })} />
          </div>
        )}
      </Sheet>
    </Page>
  );
}
const Part = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex flex-col gap-2 items-start"><span className="text-label">{label}</span>{children}</div>;
const Flip = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) => <div className="flex items-center justify-between gap-3"><span className="text-label">{label}</span><Switch checked={value} onCheckedChange={onChange} aria-label={label} /></div>;
