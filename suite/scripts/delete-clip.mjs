// Gated (delete): removes a clip, its cuts and its files: delete-clip.mjs CLIP. Exports stay unless EXPORTS is true.
import { rmSync } from 'node:fs';
import { at, main, plural, remove, rows, slugOf } from '../lib/desk.mjs';

await main(async ([slug, exports]) => {
  const row = rows('clips').find((r) => r.id === slug || r.slug === slug);
  if (!row) throw new Error(`There's no clip called "${slug}".`);
  const id = row.slug ?? row.id;
  if (slugOf(id) !== id) throw new Error("This clip's name isn't one this suite makes, so its files are left alone.");
  rmSync(at('clips', id), { recursive: true, force: true });
  for (const c of rows('cuts')) if (c.clip === id) remove('cuts', c.id);
  for (const b of rows('batch')) if (b.clip === id && b.status !== 'done') remove('batch', b.id);
  let n = 0;
  if (exports === 'true') { for (const e of rows('exports')) if (e.clip === id) { remove('exports', e.id); n++; } rmSync(at('exports', id), { recursive: true, force: true }); }
  remove('clips', row.id);
  return `Deleted "${row.title}"${n ? ` and ${plural(n, 'export')}` : ', and kept its exports'}. The file you imported it from is untouched.`;
});
