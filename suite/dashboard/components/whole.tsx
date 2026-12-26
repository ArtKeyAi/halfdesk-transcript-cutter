// One cut, three pages, one file: what the script, the frame and the sound each put into the export, on all three pages.
import { formatAgo, StatusDot, useCollection, usePages } from '@halfdesk/dashboard';
import type { ReactNode } from 'react';
import { clock, fingerprint, partsOf } from '../lib/cut.mjs';
import { text, useDesk } from './desk';

export function OneFile({ page }: { page: 'script' | 'frame' | 'sound' }) {
  const { clip, cut, words, cutName, compiled, platform, platformKey, ready, missing } = useDesk();
  const { go } = usePages();
  const last = useCollection('exports', { where: { clip: clip?.slug ?? '-', cut: cutName, platform: platformKey }, limit: 1 }).data?.[0];
  if (!clip || !ready || missing) return null;
  const parts = partsOf(cut, compiled, clip.width > 0 ? platform : null);
  const wordless = cut.captions !== 'none' && !words.some((w) => w.t); // captions were asked for, and there is nothing to write in them yet
  const moved = last && text(last, 'fingerprint') && text(last, 'fingerprint') !== fingerprint(compiled, cut);
  const cell = (id: 'script' | 'frame' | 'sound', title: string, says: string) => (
    <button key={id} type="button" aria-current={page === id ? 'page' : undefined} onClick={() => go(id)} className="text-left rounded-md px-3 py-2 min-w-0 flex-1" style={{ minWidth: 150, border: 0, cursor: 'pointer', background: page === id ? 'var(--bg-emphasis)' : 'none' }}>
      <span className="block text-label">{title}</span><span className="block text-caption text-fg-secondary">{says}</span>
    </button>
  );
  const sign = (s: ReactNode) => <span aria-hidden className="text-body text-fg-tertiary" style={{ alignSelf: 'center' }}>{s}</span>;
  return (
    <div role="group" aria-label="What goes into the file" className="flex flex-wrap items-stretch gap-2 border border-border rounded-md p-2">
      {cell('script', 'Script', parts.script)}{sign('+')}
      {parts.frame && <>{cell('frame', 'Frame', wordless ? parts.frame.replace('no captions', 'captions need the words first') : parts.frame)}{sign('+')}</>}
      {cell('sound', 'Sound', parts.sound)}{sign('=')}
      <button type="button" onClick={() => go('exports')} className="text-left rounded-md px-3 py-2 min-w-0 flex-1" style={{ minWidth: 170, border: 0, cursor: 'pointer', background: 'none' }}>
        <span className="block text-label">One file for {platform.short}, {clock(compiled.seconds)}</span>
        <span className="flex items-center gap-1 text-caption text-fg-secondary">{moved && <StatusDot tone="waiting" />}{!last ? 'Not exported yet' : moved ? 'Changed since you exported it' : `Exported ${formatAgo(last.updatedAt)}`}</span>
      </button>
    </div>
  );
}
