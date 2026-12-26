// Bringing footage in: the app's own file picker, then the import action for each file.
import { ImportButton, importDropped, Notice, Popover, PopoverContent, PopoverTrigger, Button, revealFile, runAction, writeFile } from '@halfdesk/dashboard';
import { useEffect, useState, type ReactNode } from 'react';
import { MEDIA, partFiles } from '../lib/cut.mjs';

export function AddFootage({ variant = 'secondary' }: { variant?: 'primary' | 'secondary' }) {
  return (
    <ImportButton accept={MEDIA} title="Choose footage" variant={variant} onImport={async (files) => { for (const f of files) await runAction('import-clip', { file: f.path }); }}>Add footage</ImportButton>
  );
}
/** One numbered step: what to do, and the control that does it. */
export function Step({ n, text, children }: { n: number; text: string; children?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 min-w-0">
      <span aria-hidden className="text-label tabular-nums" style={{ flex: 'none', width: 24, height: 24, borderRadius: 12, display: 'grid', placeItems: 'center', background: 'var(--bg-emphasis)' }}>{n}</span>
      <div className="flex flex-col gap-2 min-w-0 flex-1 items-start" style={{ paddingTop: 2 }}><span className="text-body">{text}</span>{children}</div>
    </div>
  );
}
/** The picker stops at 200 MB, and footage often doesn't: big files go in the folder by hand. */
export function BigFiles() {
  const [error, setError] = useState<string | null>(null);
  const open = async () => { try { await writeFile({ path: 'inbox/put-footage-here.txt', text: 'Copy footage of any size into this folder, then press "Add what is in the folder" in Transcript Cutter.\n' }); await revealFile({ path: 'inbox/put-footage-here.txt' }); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } };
  return (
    <Popover>
      <PopoverTrigger asChild><Button variant="ghost">Bigger than 200 MB?</Button></PopoverTrigger>
      <PopoverContent align="end" className="p-4" style={{ width: 340 }}>
        <div className="flex flex-col gap-4">
          <p className="text-body text-fg-secondary">Big files take two steps. Nothing is stored twice.</p>
          <Step n={1} text="Copy your files into the inbox folder."><Button size="sm" onClick={() => void open()}>Open the folder</Button></Step>
          <Step n={2} text="Come back here and add them."><Button size="sm" variant="primary" onClick={() => void runAction('import-clip', {}).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))}>Add what is in the folder</Button></Step>
          {error && <p className="text-caption" style={{ color: 'var(--status-failed)' }}>{error}</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
/**
 * Footage dropped anywhere on the desk is imported at once. Without this the app only copies a drop into inbox/, and the
 * clip never shows up. A drop zone of its own (Add footage, Choose a transcript) still takes its drops first.
 */
export function DropFootage() {
  const [over, setOver] = useState(false);
  const [said, setSaid] = useState<{ bad: boolean; text: string } | null>(null);
  useEffect(() => {
    let timer = 0;
    const files = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
    const leave = () => { window.clearTimeout(timer); setOver(false); };
    const take = async (list: File[]) => {
      try {
        setSaid(null);
        const { footage, rest } = partFiles((await importDropped(list)).map((f) => f.path));
        if (rest.length) setSaid({ bad: false, text: `${rest.map((p) => p.replace(/^inbox\//, '')).join(', ')} is in the inbox, but it isn't footage. For a transcript, open its clip on the Script page and choose the file there.` });
        for (const file of footage) await runAction('import-clip', { file });
      } catch (e) { setSaid({ bad: true, text: e instanceof Error ? e.message : String(e) }); }
    };
    // On the document, so this runs after a drop zone on the page and before the app's own.
    const onOver = (e: DragEvent) => {
      if (!files(e)) return;
      if (e.defaultPrevented) return leave();
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      setOver(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(leave, 400);
    };
    const onDrop = (e: DragEvent) => {
      leave();
      if (e.defaultPrevented || !files(e)) return;
      e.preventDefault();
      const list = Array.from(e.dataTransfer?.files ?? []);
      if (list.length) void take(list);
    };
    document.addEventListener('dragover', onOver);
    document.addEventListener('drop', onDrop);
    return () => { leave(); document.removeEventListener('dragover', onOver); document.removeEventListener('drop', onDrop); };
  }, []);
  return (
    <>
      {over && <div aria-hidden className="fixed inset-2 z-50 flex items-center justify-center rounded-md border border-dashed border-border-strong" style={{ pointerEvents: 'none', background: 'color-mix(in srgb, var(--bg) 80%, transparent)' }}><span className="rounded-md border border-border bg-bg px-3 py-2 text-body">Drop to add footage</span></div>}
      {said && <div role="status" className="fixed z-50" style={{ top: 16, left: '50%', transform: 'translateX(-50%)', width: 'min(520px, calc(100vw - 32px))', background: 'var(--bg)' }}><Notice tone={said.bad ? 'failed' : undefined}><span className="flex items-start justify-between gap-3"><span className="min-w-0" style={{ overflowWrap: 'anywhere' }}>{said.text}</span><Button size="sm" variant="ghost" onClick={() => setSaid(null)}>Close</Button></span></Notice></div>}
    </>
  );
}
