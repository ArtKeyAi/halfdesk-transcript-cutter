// Takes the sample out again: remove-sample.mjs. Only rows marked as the sample, and only folders with a name this suite makes.
import { rmSync } from 'node:fs';
import { at, main, plural, remove, rows, slugOf } from '../lib/desk.mjs';

await main(async () => {
  const gone = rows('clips').filter((c) => c.sample === true).map((c) => c.slug ?? c.id).filter((s) => slugOf(s) === s);
  if (gone.length === 0) return 'The sample is not here. Nothing was removed.';
  for (const s of gone) { rmSync(at('clips', s), { recursive: true, force: true }); rmSync(at('exports', s), { recursive: true, force: true }); remove('clips', s); }
  for (const name of ['cuts', 'exports', 'batch']) for (const r of rows(name)) if (gone.includes(r.clip)) remove(name, r.id);
  return `Removed ${plural(gone.length, 'sample clip')} and what was made from them. Your recipes stay.`;
});
