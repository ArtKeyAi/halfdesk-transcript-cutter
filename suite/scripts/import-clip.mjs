// Brings footage from inbox/ into the library: import-clip.mjs [FILE] [TITLE]. With no file, everything new in inbox/.
import { basename, extname } from 'node:path';
import { existsSync, statSync } from 'node:fs';
import { at, inside, main, plural, rows, say } from '../lib/desk.mjs';
import { importClip, MEDIA } from '../lib/clip.mjs';
import { listDir, needFfmpeg } from '../lib/ff.mjs';

await main(async ([file, title]) => {
  needFfmpeg();
  const known = new Set(rows('clips').map((c) => c.file));
  const media = (f) => MEDIA.includes(extname(f).slice(1).toLowerCase());
  const files = file ? [inside(existsSync(inside(file)) ? file : `inbox/${file}`)] : listDir(at('inbox')).filter((f) => media(f) && !known.has(f)).map((f) => at('inbox', f));
  if (file && !existsSync(files[0])) throw new Error(`${file} isn't in the suite. Use Import footage, or drop the file on the dashboard.`);
  if (file && !(statSync(files[0]).isFile() && media(files[0]))) throw new Error(`${basename(file)} isn't video or sound this suite reads (${MEDIA.join(', ')}).`);
  if (files.length === 0) return 'Nothing new in the inbox. Use Import footage, or drop files on the dashboard.';
  const done = [], failed = [];
  for (const path of files) {
    try { done.push(await importClip(path, { title: files.length === 1 ? title : undefined, say })); } catch (error) { failed.push(`${basename(path)}: ${error.message}`); say(failed.at(-1)); }
  }
  if (done.length === 0) throw new Error(failed.join(' '));
  return `${plural(done.length, 'clip')} added: ${done.map((d) => d.title).join(', ')}.${failed.length ? ` ${plural(failed.length, 'file')} couldn't be read: ${failed.join(' ')}` : ''}`;
});
