// What this computer can do: check-desk.mjs. FFmpeg, its parts, and whether a speech engine is here.
import { spawnSync } from 'node:child_process';
import { INSTALL, hasEncoder, hasFilter, tool } from '../lib/ff.mjs';
import { main, say } from '../lib/desk.mjs';
import { findWhisper } from '../lib/transcript.mjs';

await main(async () => {
  if (!tool('ffmpeg') || !tool('ffprobe')) throw new Error(`FFmpeg isn't installed. Install it once: ${INSTALL}. The sample and the cutting page work without it; importing and exporting don't.`);
  const version = /version (\S+)/.exec(spawnSync(tool('ffmpeg'), ['-version'], { encoding: 'utf8' }).stdout)?.[1] ?? 'unknown';
  const missing = [...['ass', 'loudnorm', 'ebur128', 'afftdn', 'deesser'].filter((f) => !hasFilter(f)), ...['libx264', 'aac'].filter((e) => !hasEncoder(e))];
  const whisper = findWhisper();
  say(`FFmpeg ${version}. Missing parts: ${missing.join(', ') || 'none'}. Speech engine: ${whisper?.kind ?? 'none'}.`);
  return `${missing.length ? `FFmpeg ${version} is here but lacks ${missing.join(', ')}.` : `FFmpeg ${version} has everything this needs.`} ${whisper ? `${whisper.kind} can write transcripts here.` : 'No speech engine: bring a transcript file, or run pip install faster-whisper.'}`;
});
