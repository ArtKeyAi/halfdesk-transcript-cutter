// The cuts of a clip: making another one under a name of your own, opening it at once, renaming it, and saying which one
// the changes go to.
import { Button, Input, Popover, PopoverContent, PopoverTrigger, runAction, upsertRecord } from '@halfdesk/dashboard';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cutTitle } from '../lib/cut.mjs';
import { text, useDesk } from './desk';

const problemOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A name in a small form: what it's for, the field, and two buttons. */
function NameForm({ label, note, start, button, busy, error, onSave, onCancel }: { label: string; note: string; start: string; button: string; busy: boolean; error: string | null; onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(start);
  const send = (e: FormEvent) => { e.preventDefault(); if (name.trim()) onSave(name.trim()); };
  return (
    <form className="flex flex-col gap-3" onSubmit={send}>
      <label className="text-label" htmlFor="cut-name">{label}</label>
      <Input id="cut-name" value={name} maxLength={60} placeholder="Such as Teaser or 30 seconds" autoFocus onChange={(e) => setName(e.target.value)} />
      <p className="text-caption text-fg-secondary">{note}</p>
      {error && <p className="text-caption" style={{ color: 'var(--status-failed)' }}>{error}</p>}
      <div className="flex gap-2"><Button type="submit" size="sm" variant="primary" disabled={busy || !name.trim()}>{busy ? 'One moment' : button}</Button><Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button></div>
    </form>
  );
}

export function CutButtons() {
  const { clip, cuts, cut, cutName, open, apply, ready } = useDesk();
  const [making, setMaking] = useState(false);
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // the new cut opens by itself as soon as its row is here
  const had = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!had.current || !clip) return;
    const made = cuts.map((c) => text(c, 'name')).find((n) => !had.current!.has(n));
    if (made) { had.current = null; setBusy(false); setMaking(false); open(clip.slug, made); }
  }, [cuts, clip, open]);
  if (!clip || !ready) return null;
  const now = cutTitle(cuts.find((c) => text(c, 'name') === cutName)?.fields ?? { name: cutName });
  const make = async (name: string) => {
    setBusy(true); setError(null); had.current = new Set(cuts.map((c) => text(c, 'name')));
    try {
      await apply(cut); // the copy starts from what is on screen, not from a moment ago
      const r = await runAction('new-cut', { clip: clip.slug, from: cutName, name });
      if (r.kind === 'quick' && !r.ok) throw new Error(r.error ?? "The new cut couldn't be made.");
    } catch (e) { had.current = null; setBusy(false); setError(problemOf(e)); }
  };
  const rename = (title: string) => { setBusy(true); setError(null); upsertRecord({ collection: 'cuts', id: `${clip.slug}/${cutName}`, fields: { cut: `${clip.slug}/${cutName}`, clip: clip.slug, name: cutName, title } }).then(() => setNaming(false), (e: unknown) => setError(problemOf(e))).finally(() => setBusy(false)); };
  return (
    <>
      <Popover open={making} onOpenChange={(o) => { setMaking(o); setError(null); }}>
        <PopoverTrigger asChild><Button size="sm" variant="ghost">New cut</Button></PopoverTrigger>
        <PopoverContent align="start" className="p-4" style={{ width: 320 }}>
          <NameForm label="Name the new cut" start="" button="Make it" busy={busy} error={error} onSave={(n) => void make(n)} onCancel={() => setMaking(false)} note={`It starts as a copy of "${now}" and opens right away. From then on your changes go to the new cut, and "${now}" stays as it is.`} />
        </PopoverContent>
      </Popover>
      {cuts.length > 1 && (
        <Popover open={naming} onOpenChange={(o) => { setNaming(o); setError(null); }}>
          <PopoverTrigger asChild><Button size="sm" variant="ghost">Rename</Button></PopoverTrigger>
          <PopoverContent align="start" className="p-4" style={{ width: 320 }}>
            <NameForm key={cutName} label="Name of this cut" start={now} button="Save" busy={busy} error={error} onSave={rename} onCancel={() => setNaming(false)} note="Only the name changes. Files you already exported keep theirs." />
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}

/** Which cut the changes go to. Shown once there is more than one, because that is when it can be the wrong one. */
export function Editing() {
  const { cuts, cutName } = useDesk();
  if (cuts.length < 2) return null;
  return <p className="text-caption text-fg-secondary" role="status">You are editing <strong className="text-fg">{cutTitle(cuts.find((c) => text(c, 'name') === cutName)?.fields ?? { name: cutName })}</strong>. Changes save by themselves, to this cut only. To change another cut, pick it in the list above.</p>;
}
