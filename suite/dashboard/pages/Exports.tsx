// Every finished file: what it is, what was measured in it, and whether the cut has moved on since.
import { DownloadIcon, EmptyState, ExportButton, fileUrl, formatAgo, Notice, Page, revealFile, Button, SearchInput, Segmented, Sheet, Skeleton, Table, Toolbar, useCollection, useJsonFile, usePages, WorkflowButton, type RecordRow } from '@halfdesk/dashboard';
import { useState } from 'react';
import { clock, cutTitle, PLATFORMS } from '../lib/cut.mjs';
import { State } from '../components/bits';
import { num, text } from '../components/desk';

interface Check { name: string; result: 'pass' | 'warn' | 'fail'; value: string; want: string }
const file = (r: RecordRow) => { const f = text(r, 'file'); return /^exports\/[a-z0-9-]+\/[a-z0-9-]+\.(mp4|m4a)$/.test(f) ? f : null; };
const fig = (n: number | null, d: number, unit: string) => (n === null ? '–' : `${n.toFixed(d)} ${unit}`);
/** The name of the cut a file was made from, as it is called now. */
const cutNamer = (cuts: RecordRow[]) => (r: RecordRow) => cutTitle(cuts.find((c) => c.id === `${text(r, 'clip')}/${text(r, 'cut') || 'main'}`)?.fields ?? { name: text(r, 'cut') });

function Detail({ row, all, cutName }: { row: RecordRow; all: RecordRow[]; cutName: (r: RecordRow) => string }) {
  const path = file(row);
  const doc = useJsonFile<{ check: Check[]; limitsAsOf?: string; parts?: { script: string; frame: string | null; sound: string } }>(path ? path.replace(/\.\w+$/, '.json') : null).data;
  const p = PLATFORMS[text(row, 'platform')];
  const sound = path?.endsWith('.m4a');
  const tall = p ? p.h > p.w : false;
  const others = all.filter((r) => r.id !== row.id && text(r, 'clip') === text(row, 'clip'));
  return (
    <div className="flex flex-col gap-6">
      {path ? (sound ? <audio controls src={fileUrl(path)} style={{ width: '100%' }} /> : (
        <div className="flex flex-wrap gap-4 items-start">
          <video controls preload="metadata" src={fileUrl(path)} style={{ width: tall ? 220 : '100%', maxHeight: 400, borderRadius: 6, background: '#000' }} />
          {tall && <img src={fileUrl(path.replace(/\.\w+$/, '.jpg'))} alt="Six moments of the finished file" style={{ flex: 1, minWidth: 0, width: 200, borderRadius: 6 }} />}
        </div>)) : <Notice tone="failed">This export's file isn't in the suite.</Notice>}
      {text(row, 'problem') && <Notice tone={text(row, 'status') === 'needs work' ? 'failed' : 'neutral'}>{text(row, 'problem')}</Notice>}
      {doc?.parts && <dl style={{ display: 'grid', gridTemplateColumns: '90px minmax(0,1fr)', rowGap: 8 }}>{([['Script', doc.parts.script], ['Frame', doc.parts.frame], ['Sound', doc.parts.sound]] as Array<[string, string | null]>).filter(([, v]) => v).map(([k, v]) => [<dt key={`${k}t`} className="text-body text-fg-secondary">{k}</dt>, <dd key={`${k}d`} className="text-body">{v}</dd>])}</dl>}
      {doc?.check ? <Table caption="What was checked in the file" rows={doc.check} rowKey={(c) => c.name} columns={[{ key: 'name', title: 'Check', sortable: false }, { key: 'value', title: 'In the file', sortable: false }, { key: 'want', title: 'Wanted', sortable: false }, { key: 'result', title: 'Result', sortable: false, width: '96px', render: (c) => <State value={c.result} /> }]} /> : null}
      {doc?.limitsAsOf && <p className="text-caption text-fg-secondary">Length and size limits are as of {doc.limitsAsOf}. Platforms change them, so check before a very long upload.</p>}
      {others.length > 0 && <Table caption="Other files from this clip" rows={others} rowKey={(r) => r.id} columns={[{ key: 'p', title: 'Also made', value: (r) => text(r, 'platform'), render: (r) => `${PLATFORMS[text(r, 'platform')]?.short ?? text(r, 'platform')}, ${cutName(r)}, version ${num(r, 'version') ?? 1}` }, { key: 's', title: 'Runs', numeric: true, value: (r) => num(r, 'seconds'), render: (r) => clock(num(r, 'seconds') ?? 0) }, { key: 'l', title: 'Loudness', numeric: true, value: (r) => num(r, 'lufs'), render: (r) => fig(num(r, 'lufs'), 1, 'LUFS') }, { key: 'm', title: 'Size', numeric: true, value: (r) => num(r, 'megabytes'), render: (r) => fig(num(r, 'megabytes'), 1, 'MB') }]} />}
    </div>
  );
}

export function Exports() {
  const rows = useCollection('exports', { limit: 1000 });
  const cutName = cutNamer(useCollection('cuts', { limit: 1000 }).data ?? []);
  const { go } = usePages();
  const [q, setQ] = useState('');
  const [show, setShow] = useState<'all' | 'ready' | 'look'>('all');
  const [picked, setPicked] = useState<RecordRow | null>(null);
  const [open, setOpen] = useState(false);
  const all = rows.data ?? [];
  const shown = all.filter((r) => (show === 'all' || (show === 'ready') === (text(r, 'status') === 'ready')) && `${text(r, 'title')} ${text(r, 'platform')} ${text(r, 'cut')}`.toLowerCase().includes(q.toLowerCase()));
  const now = picked ? (all.find((r) => r.id === picked.id) ?? picked) : null;
  const path = now ? file(now) : null;
  return (
    <Page title="Exports" description="Finished files, each one read back and measured against what its platform asks for. A new export never replaces an old one." actions={<WorkflowButton workflow="deliver">Check and export a clip</WorkflowButton>}>
      {rows.error && <Notice tone="failed">{rows.error}</Notice>}
      {rows.loading && !rows.data ? <Skeleton className="w-full h-64" /> : all.length === 0 ? <EmptyState icon={DownloadIcon} title="No finished files yet" action={<Button onClick={() => go('script')}>Go to the script</Button>}>Cut something on the Script page, then export it for a platform. The file lands here with its checks, ready to save where you like.</EmptyState> : (
        <>
          <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search exports" /><Segmented aria-label="Status" value={show} onValueChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'ready', label: 'Ready' }, { value: 'look', label: 'To look at' }]} /></Toolbar>
          <Table rows={shown} rowKey={(r) => r.id} limit={100} caption="Exports" empty="Nothing matches." onRowClick={(r) => { setPicked(r); setOpen(true); }} selectedKey={open ? (now?.id ?? null) : null} columns={[
            { key: 'title', title: 'Clip', value: (r) => text(r, 'title'), render: (r) => <span>{text(r, 'title') || 'Untitled'}<span className="block text-caption text-fg-secondary">{cutName(r)}, version {num(r, 'version') ?? 1}</span></span> },
            { key: 'platform', title: 'For', width: '110px', value: (r) => text(r, 'platform'), render: (r) => PLATFORMS[text(r, 'platform')]?.short ?? (text(r, 'platform') || '–') },
            { key: 'status', title: 'Status', width: '130px', value: (r) => text(r, 'status'), render: (r) => <State value={text(r, 'status')} /> },
            { key: 'seconds', title: 'Runs', numeric: true, value: (r) => num(r, 'seconds'), render: (r) => clock(num(r, 'seconds') ?? 0) },
            { key: 'lufs', title: 'Loudness', numeric: true, value: (r) => num(r, 'lufs'), render: (r) => fig(num(r, 'lufs'), 1, 'LUFS') },
            { key: 'megabytes', title: 'Size', numeric: true, value: (r) => num(r, 'megabytes'), render: (r) => fig(num(r, 'megabytes'), 1, 'MB') },
            { key: 'checks', title: 'Checks', value: (r) => text(r, 'checks'), render: (r) => text(r, 'checks') || '–' },
            { key: 'made', title: 'Made', value: (r) => r.updatedAt, render: (r) => formatAgo(r.updatedAt) },
          ]} />
        </>
      )}
      <Sheet open={open && now !== null} onOpenChange={setOpen} size="lg" title={now ? `${text(now, 'title')} for ${PLATFORMS[text(now, 'platform')]?.short ?? text(now, 'platform')}` : ''} description={now ? `${cutName(now)}, version ${num(now, 'version') ?? 1}` : ''} actions={now && path ? <div className="flex flex-wrap items-start gap-2"><ExportButton name={path.split('/').pop() ?? 'video.mp4'} from={path} variant="primary">Save a copy</ExportButton><ExportButton name={(path.split('/').pop() ?? 'video').replace(/\.\w+$/, '.srt')} from={path.replace(/\.\w+$/, '.srt')}>Save the captions</ExportButton><Button variant="ghost" onClick={() => void revealFile({ path })}>Show in folder</Button></div> : undefined}>
        {now && <Detail row={now} all={all} cutName={cutName} />}
      </Sheet>
    </Page>
  );
}
