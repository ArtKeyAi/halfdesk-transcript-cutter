// Before and after: check-sound.mjs CLIP CUT [PLATFORM]. Finishes the cut's sound without the picture, measures both, and
// leaves two small files the Sound page plays.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { at, main, preferences, slugOf, writeJson } from '../lib/desk.mjs';
import { openClip, openCut } from '../lib/clip.mjs';
import { ffmpeg, hasEncoder } from '../lib/ff.mjs';
import { aboveRoom, cutSound, finishSound, loudness, measureLevels } from '../lib/sound.mjs';
import { compile, fingerprint, PLATFORMS } from '../dashboard/lib/cut.mjs';

await main(async ([slug, name, wanted]) => {
  const clip = openClip(slug), id = slugOf(name || 'main');
  const cut = openCut(clip, id);
  const key = PLATFORMS[wanted] ? wanted : clip.row.width > 0 ? preferences().platform : 'podcast';
  if (!clip.levels.db.length) throw new Error(`"${clip.row.title}" has no sound.`);
  const compiled = compile(clip.words, cut, clip.seconds, 30);
  if (compiled.frames < 3) throw new Error('Nothing is left in this cut. Bring a sentence back first.');
  const dir = mkdtempSync(join(tmpdir(), 'clip-sound-'));
  try {
    const raw = await cutSound(clip.source, compiled, dir);
    const done = await finishSound(raw, dir, { voice: cut.voice, lufs: PLATFORMS[key].lufs });
    const ext = hasEncoder('libopus') ? 'webm' : 'm4a', codec = ext === 'webm' ? ['-c:a', 'libopus', '-b:a', '96k'] : ['-c:a', 'aac', '-b:a', '128k'];
    const [before, after, was, is] = await Promise.all([loudness(raw, { raw: true, curve: true }), loudness(done.path, { curve: true }), measureLevels(raw, { raw: true }), measureLevels(done.path)]);
    const room = { before: aboveRoom(was), after: aboveRoom(is) };
    await Promise.all([
      ffmpeg(['-f', 's16le', '-ar', '48000', '-ac', '2', '-i', raw, ...codec, at('clips', clip.slug, `before-${id}.${ext}`)]),
      ffmpeg(['-i', done.path, ...codec, at('clips', clip.slug, `after-${id}.${ext}`)]),
    ]);
    const every = Math.max(1, Math.ceil(before.curve.length / 400)); // the page draws 400 points at most
    writeJson(at('clips', clip.slug, `sound-${id}.json`), {
      platform: key, target: PLATFORMS[key].lufs, tolerance: PLATFORMS[key].tol, voice: cut.voice, left: done.left, mode: done.mode, fingerprint: fingerprint(compiled, { ...cut, captions: 'none', frame: null, punch: null }), seconds: compiled.seconds, ext,
      before: { lufs: before.lufs, peak: before.tp, range: before.range, room: room.before }, after: { lufs: after.lufs, peak: after.tp, range: after.range, room: room.after },
      curve: before.curve.filter((_, i) => i % every === 0).map(([t, v], i) => [t, v, after.curve[i * every]?.[1] ?? null]),
    });
    return done.left ? 'This is quiet room sound, so its level was left alone. Raising it would only raise the noise.' : `${before.lufs.toFixed(1)} LUFS before, ${after.lufs?.toFixed(1)} LUFS after, for ${PLATFORMS[key].title} at ${PLATFORMS[key].lufs}. Clean-up: ${cut.voice}${room.before !== null && room.after !== null ? `; the voice stood ${room.before} dB above the room, and now stands ${room.after}` : ''}.`;
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
