// Writes down what is said, on this computer: transcribe.mjs CLIP [LANGUAGE]. Uses the Whisper that is installed.
import { main, plural, preferences, say } from '../lib/desk.mjs';
import { openClip, saveWords } from '../lib/clip.mjs';
import { fitWords, transcribe } from '../lib/transcript.mjs';

await main(async ([slug, language]) => {
  const clip = openClip(slug);
  if (!clip.levels.db.length) throw new Error(`"${clip.row.title}" has no sound to write down.`);
  const prefs = preferences();
  say('Listening to the clip');
  const heard = await transcribe(clip.source, { language: language || prefs.language, model: prefs.transcriptModel, say });
  const lines = saveWords(clip, fitWords(heard.words, clip.levels, clip.seconds), { source: heard.source, language: heard.language });
  return `Wrote down ${plural(heard.words.length, 'word')} in ${plural(lines, 'sentence')}, with ${heard.source}.`;
});
