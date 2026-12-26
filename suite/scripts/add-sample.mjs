// Puts the sample on the desk: add-sample.mjs. Copies finished files from sample/, so it needs nothing installed.
import { cpSync, existsSync } from 'node:fs';
import { at, claimFolder, main, readJson, rows, upsert } from '../lib/desk.mjs';

await main(async () => {
  if (rows('clips').some((c) => c.sample === true)) return 'The sample is already here. Open Small plane on the Script page.';
  const sample = readJson(at('sample', 'rows.json'));
  if (!sample) throw new Error("The sample's files are missing from this suite. Install it again.");
  // a clip of your own may already have the name: the sample then takes the next one
  const name = {};
  for (const c of sample.clips) {
    name[c.slug] = claimFolder('clips', c.slug);
    cpSync(at('sample', 'clips', c.slug), at('clips', name[c.slug]), { recursive: true });
    if (existsSync(at('sample', 'exports', c.slug))) cpSync(at('sample', 'exports', c.slug), at('exports', name[c.slug]), { recursive: true });
  }
  for (const c of sample.clips) upsert('clips', name[c.slug], { ...c, id: undefined, slug: name[c.slug], sample: true });
  for (const c of sample.cuts) upsert('cuts', `${name[c.clip]}/${c.name}`, { ...c, id: undefined, clip: name[c.clip], cut: `${name[c.clip]}/${c.name}` });
  for (const e of sample.exports) upsert('exports', null, { ...e, id: undefined, clip: name[e.clip], file: e.file.replace(`exports/${e.clip}/`, `exports/${name[e.clip]}/`), sample: true });
  if (rows('recipes').length === 0) for (const r of sample.recipes) upsert('recipes', null, { ...r, id: undefined });
  for (const b of sample.batch) upsert('batch', null, { ...b, id: undefined, clip: name[b.clip], sample: true });
  return 'Added three workshop clips. Open Small plane on the Script page and strike a sentence.';
});
