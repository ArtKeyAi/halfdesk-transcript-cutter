// For another editor: handoff.mjs CLIP [CUT]. An EDL against the original file, the captions as SRT, and the script as text.
import { writeFileSync } from 'node:fs';
import { at, claimFile, main, slugOf } from '../lib/desk.mjs';
import { openClip, openCut } from '../lib/clip.mjs';
import { edlFile, srtFile } from '../lib/export.mjs';
import { compile, sentences, struck } from '../dashboard/lib/cut.mjs';

await main(async ([slug, name]) => {
  const clip = openClip(slug), id = slugOf(name || 'main'), cut = openCut(clip, id);
  const now = compile(clip.words, cut, clip.seconds, clip.fps);
  const folder = `exports/${clip.slug}`;
  const n = claimFile(folder, (k) => `${id}-handoff-v${k}.edl`);
  const stem = at(folder, `${id}-handoff-v${n}`);
  writeFileSync(`${stem}.edl`, edlFile(now, clip.row.title, clip.row.file || 'source'));
  writeFileSync(`${stem}.srt`, srtFile(now));
  const under = struck(clip.words, cut.strikes);
  const text = sentences(clip.words).map((s) => clip.words.slice(s.a, s.b + 1).filter((_, i) => !under[s.a + i]).map((w) => w.t).join(' ').trim()).filter(Boolean).join('\n');
  writeFileSync(`${stem}.md`, `---\ntitle: ${JSON.stringify(clip.row.title)}\ncut: ${id}\nseconds: ${now.seconds.toFixed(2)}\n---\n\n${text.replaceAll('\n', '\n\n') || 'This clip has no transcript.'}\n`);
  return `${folder}/${id}-handoff-v${n}: an EDL for Premiere, Resolve or Avid (${now.ranges.length} events), the captions as SRT, and the script.`;
});
