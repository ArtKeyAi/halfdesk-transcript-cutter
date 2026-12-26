// Puts a transcript file on a clip: attach-transcript.mjs CLIP FILE. SRT, VTT, or JSON with word times.
import { basename } from 'node:path';
import { existsSync } from 'node:fs';
import { inside, main, plural } from '../lib/desk.mjs';
import { openClip, saveWords } from '../lib/clip.mjs';
import { fitWords, readTranscript } from '../lib/transcript.mjs';

await main(async ([slug, file]) => {
  const clip = openClip(slug);
  const path = inside(existsSync(inside(file)) ? file : `inbox/${file}`);
  if (!existsSync(path)) throw new Error(`${file} isn't in the suite. Import it first.`);
  const read = readTranscript(path);
  const words = fitWords(read.words, clip.levels, clip.seconds);
  const lines = saveWords(clip, words, { source: basename(path), language: read.language });
  return `${plural(words.length, 'word')} in ${plural(lines, 'sentence')} are now on "${clip.row.title}".`;
});
