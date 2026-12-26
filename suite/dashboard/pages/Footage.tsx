// Everything that came in, as pictures you can run through, each with what became of it.
import { ActionButton, Badge, Button, EmptyState, formatBytes, formatNumber, Notice, Page, SearchInput, Segmented, Sheet, Skeleton, Table, Toolbar, useApprovals, useCollection, usePages, VideoIcon, WorkflowButton, plural } from '@halfdesk/dashboard';
import { useEffect, useState } from 'react';
import { clock, cutTitle } from '../lib/cut.mjs';
import { AddFootage, BigFiles } from '../components/add';
import { Film, Waiting } from '../components/bits';
import { num, text, useDesk, type Clip } from '../components/desk';

const shape = (c: Clip) => (c.width === 0 ? 'Sound only' : `${Math.round(c.width)}×${Math.round(c.height)}`);
const level = (c: Clip) => { const n = num(c.row, 'lufs'); return n === null ? 'Not measured' : `${n.toFixed(1)} LUFS`; };
/** Where a clip stands, in one line under its picture. */
const standing = (c: Clip) => (c.status === 'exported' ? 'Exported' : c.speech && (!c.transcript || c.transcript === 'none') ? 'Next: write down the words' : 'Ready to cut');
export function Footage() {
  const { clips, loading, error, open } = useDesk();
  const cuts = useCollection('cuts', { limit: 1000 }).data ?? [];
  const { go } = usePages();
  const [q, setQ] = useState('');
  const [show, setShow] = useState<'all' | 'ready to cut' | 'exported'>('all');
  const [view, setView] = useState<'pictures' | 'table'>('pictures');
  const [picked, setPicked] = useState<Clip | null>(null);
  const [sheet, setSheet] = useState(false);
  // a decision waits on the page itself, so the sheet over it closes
  const gates = (useApprovals().data ?? []).filter((a) => a.type === 'gate').length;
  useEffect(() => { if (gates > 0) setSheet(false); }, [gates]);
  const shown = clips.filter((c) => (show === 'all' || c.status === show) && `${c.title} ${text(c.row, 'file')} ${c.notes}`.toLowerCase().includes(q.toLowerCase()));
  const now = picked ? (clips.find((c) => c.slug === picked.slug) ?? picked) : null;
  const best = (c: Clip) => cuts.filter((x) => text(x, 'clip') === c.slug);
  const look = (c: Clip) => { setPicked(c); setSheet(true); };
  const total = clips.reduce((n, c) => n + c.seconds, 0);
  return (
    <Page title="Footage" description={clips.length ? `${plural(clips.length, 'clip', 'clips')}, ${clock(total, false)} in all. Click a clip to cut it.` : 'What you filmed or recorded. Everything stays on this computer.'} actions={<div className="flex flex-wrap items-start gap-2"><BigFiles /><AddFootage variant="primary" /></div>}>
      {error && <Notice tone="failed">{error}</Notice>}
      <Waiting kinds={['delete', 'money']} title="Waiting for you" />
      {loading ? <Skeleton className="w-full h-64" /> : clips.length === 0 ? (
        <EmptyState icon={VideoIcon} title="No footage yet" action={<ActionButton name="add-sample">Open the sample</ActionButton>}>Add a video or a sound file, or drop one anywhere on this page. Each one gets its pictures, its sound measured, and a first cut to work on.</EmptyState>
      ) : (
        <>
          <Toolbar end={<Segmented aria-label="Show as" value={view} onValueChange={setView} options={[{ value: 'pictures', label: 'Pictures' }, { value: 'table', label: 'Table' }]} />}>
            <SearchInput value={q} onChange={setQ} placeholder="Search footage" />
            <Segmented aria-label="Status" value={show} onValueChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'ready to cut', label: 'To cut' }, { value: 'exported', label: 'Exported' }]} />
          </Toolbar>
          {shown.length === 0 ? <p className="text-body text-fg-secondary">Nothing matches. Clear the search or show all.</p> : view === 'table' ? (
            <Table rows={shown} rowKey={(c) => c.row.id} onRowClick={look} limit={100} caption="Footage" columns={[
              { key: 'title', title: 'Clip' }, { key: 'seconds', title: 'Length', numeric: true, render: (c) => clock(c.seconds) }, { key: 'shape', title: 'Picture', value: (c) => c.width, render: shape },
              { key: 'lufs', title: 'Loudness', numeric: true, value: (c) => num(c.row, 'lufs'), render: level }, { key: 'words', title: 'Words', numeric: true, value: (c) => num(c.row, 'words'), render: (c) => formatNumber(num(c.row, 'words') ?? 0) }, { key: 'status', title: 'Status', render: (c) => (c.status === 'exported' ? 'Exported' : 'To cut') },
            ]} />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 24 }}>
              {shown.slice(0, 200).map((c) => {
                const own = best(c), main = own.find((x) => text(x, 'name') === 'main');
                return (
                  <div key={c.row.id} className="flex flex-col min-w-0">
                    <button type="button" aria-label={`Open ${c.title}`} onClick={() => { open(c.slug); go('script'); }} className="text-left rounded-md min-w-0" style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', background: 'none', border: 0, padding: 0, cursor: 'pointer' }}>
                      <Film clip={c} />
                      <span className="flex items-start justify-between gap-2 mt-3"><span className="text-label line-clamp-2 min-w-0" title={c.title}>{c.title}</span>{c.sample && <Badge>Sample</Badge>}</span>
                      <span className="block text-caption text-fg-secondary tabular-nums truncate mt-1">{main && num(main, 'seconds') !== null && Math.abs((num(main, 'seconds') ?? 0) - c.seconds) > 0.2 ? `${clock(c.seconds)}, cut to ${clock(num(main, 'seconds') ?? 0)}` : clock(c.seconds)}{own.length > 1 ? `, ${own.length} cuts` : ''}</span>
                    </button>
                    <div className="flex items-center justify-between gap-2 mt-1"><span className="text-caption text-fg-secondary truncate">{standing(c)}</span><Button size="sm" variant="ghost" aria-label={`Details of ${c.title}`} onClick={() => look(c)}>Details</Button></div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
      <Sheet open={sheet && now !== null} onOpenChange={setSheet} title={now?.title ?? ''} description={now ? `Imported from ${text(now.row, 'file') || 'a file'}` : ''} size="lg" actions={now && <div className="flex flex-wrap items-start gap-2"><Button variant="primary" onClick={() => { open(now.slug); setSheet(false); go('script'); }}>Open the script</Button><WorkflowButton workflow="short-version" inputs={{ clip: now.slug }}>Make a short version</WorkflowButton><ActionButton name="handoff" inputs={{ clip: now.slug, cut: 'main' }}>Send to Premiere or Resolve</ActionButton></div>}>
        {now && (
          <div className="flex flex-col gap-6">
            <Film clip={now} height={260} />
            <dl style={{ display: 'grid', gridTemplateColumns: '140px minmax(0,1fr)', rowGap: 8 }}>
              {([['Length', clock(now.seconds)], ['Picture', now.width ? `${shape(now)}, ${Math.round(now.fps * 100) / 100} frames a second` : 'None'], ['Loudness', level(now)], ['True peak', num(now.row, 'peak') === null ? 'Not measured' : `${num(now.row, 'peak')!.toFixed(1)} dBTP`], ['Transcript', now.transcript && now.transcript !== 'none' ? `${plural(num(now.row, 'words') ?? 0, 'word', 'words')} from ${now.transcript}` : now.speech ? 'None yet. Cut by the pauses, or add one on the Script page.' : num(now.row, 'lufs') === null ? 'None: there is no sound' : 'None yet. No voice stands out from the room. If someone is talking, add one on the Script page.'], ['Size', formatBytes((num(now.row, 'megabytes') ?? 0) * 1048576)], ...(now.notes ? [['Notes', now.notes] as [string, string]] : [])] as Array<[string, string]>).map(([k, v]) => [<dt key={`${k}t`} className="text-body text-fg-secondary">{k}</dt>, <dd key={`${k}d`} className="text-body tabular-nums min-w-0" style={{ overflowWrap: 'break-word' }}>{v}</dd>])}
            </dl>
            <Table rows={best(now)} rowKey={(r) => r.id} caption="Cuts of this clip" empty="No cuts yet." onRowClick={(r) => { open(now.slug, text(r, 'name')); setSheet(false); go('script'); }} columns={[{ key: 'name', title: 'Cut', value: (r) => text(r, 'name'), render: (r) => cutTitle(r.fields) }, { key: 'seconds', title: 'Runs', numeric: true, value: (r) => num(r, 'seconds'), render: (r) => clock(num(r, 'seconds') ?? 0) }, { key: 'note', title: 'Note', value: (r) => text(r, 'note'), render: (r) => text(r, 'note') || '–' }]} />
            <div className="flex flex-wrap items-start gap-2 border-t border-border" style={{ paddingTop: 16 }}><WorkflowButton workflow="fix-words" inputs={{ clip: now.slug }} variant="ghost">Check the spelling</WorkflowButton><ActionButton name="delete-clip" inputs={{ clip: now.slug, exports: false }} variant="ghost">Delete this clip</ActionButton></div>
          </div>
        )}
      </Sheet>
    </Page>
  );
}
