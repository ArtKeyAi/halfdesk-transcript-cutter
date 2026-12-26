// Gated (money): sends a clip's sound to ElevenLabs and puts the words on the clip: transcribe-cloud.mjs CLIP [LANGUAGE].
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main, plural, preferences, say } from '../lib/desk.mjs';
import { openClip, saveWords } from '../lib/clip.mjs';
import { scribe } from '../lib/cloud.mjs';
import { ffmpeg } from '../lib/ff.mjs';
import { fitWords } from '../lib/transcript.mjs';

await main(async ([slug, language]) => {
  const clip = openClip(slug);
  if (!clip.levels.db.length) throw new Error(`"${clip.row.title}" has no sound to write down.`);
  const dir = mkdtempSync(join(tmpdir(), 'clip-cloud-'));
  try {
    const sound = join(dir, 'sound.mp3');
    await ffmpeg(['-i', clip.source, '-vn', '-ac', '1', '-ar', '16000', '-af', 'aresample=async=1:first_pts=0', '-b:a', '64k', sound]);
    say('Sending the sound to ElevenLabs');
    const heard = await scribe(sound, { key: process.env.ELEVENLABS_API_KEY, language: language || preferences().language, base: process.env.CLIP_ELEVENLABS_URL || undefined });
    const lines = saveWords(clip, fitWords(heard.words, clip.levels, clip.seconds), heard);
    return `ElevenLabs wrote down ${plural(heard.words.length, 'word')} in ${plural(lines, 'sentence')}.`;
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
