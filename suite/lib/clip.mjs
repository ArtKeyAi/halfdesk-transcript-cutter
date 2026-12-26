// A clip's folder and everything in it: source.*, preview.mp4, poster.jpg, tiles.jpg, levels.json, words.json,
// cuts/<name>.json. `importClip` makes it; `openClip` and `openCut` read it.
import { copyFileSync, existsSync, linkSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { claimFile, claimFolder, at, locked, preferences, readJson, rel, rows, slugOf, upsert, writeJson } from './desk.mjs';
import { ffmpeg, listDir, probe } from './ff.mjs';
import { loudness, measureLevels } from './sound.mjs';
import { blankWords } from './transcript.mjs';
import { compile, MEDIA, newCut, readCut, sentences } from '../dashboard/lib/cut.mjs';

export { MEDIA };
export const TILES = 24;

export function openClip(slug) {
  const row = rows('clips').find((r) => r.id === slug || r.slug === slug);
  if (!row) throw new Error(slug ? `There's no clip called "${slug}". The clips are: ${rows('clips').map((r) => r.id).join(', ') || 'none yet'}.` : 'Say which clip.');
  const id = row.slug ?? row.id;
  const folder = at('clips', id);
  const source = listDir(folder).find((f) => f.startsWith('source.'));
  if (!source) throw new Error(`The files of "${row.title ?? id}" are missing from clips/${id}. Import the footage again.`);
  const levels = readJson(at('clips', id, 'levels.json'), { step: 0.01, threshold: -45, floor: -90, speech: false, db: [] });
  const doc = readJson(at('clips', id, 'words.json'), { words: [], source: null, language: null });
  return { slug: id, row, folder, source: at('clips', id, source), levels, doc, words: doc.words ?? [], seconds: Number(row.seconds) || 0, fps: Number(row.fps) || 30 };
}
export const cutPath = (slug, name) => at('clips', slug, 'cuts', `${slugOf(name || 'main')}.json`);
export function openCut(clip, name = 'main') {
  const path = cutPath(clip.slug, name);
  if (!existsSync(path)) throw new Error(`"${clip.row.title}" has no cut called "${name}". It has: ${listDir(at('clips', clip.slug, 'cuts')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).join(', ')}.`);
  return readCut(readJson(path));
}
/** Saves a cut and its row, with the running time worked out the way the page and the export work it out. */
export function saveCut(clip, name, cut, extra = {}) {
  const id = slugOf(name || 'main');
  writeJson(cutPath(clip.slug, id), cut);
  const seconds = compile(clip.words, cut, clip.seconds, 30).seconds;
  upsert('cuts', `${clip.slug}/${id}`, { cut: `${clip.slug}/${id}`, clip: clip.slug, name: id, seconds: round1(seconds), ...extra });
  return seconds;
}
/**
 * Reads a cut, changes it and saves it as one step, so runs at the same moment build on each other instead of overwriting.
 * `change` gets the cut and returns `{ cut, ... }`; what it returns comes back with the new running time.
 */
export function changeCut(clip, name, change) {
  const id = slugOf(name || 'main');
  return locked(cutPath(clip.slug, id), () => {
    const out = change(openCut(clip, id));
    return { ...out, seconds: saveCut(clip, id, out.cut) };
  });
}
export const round1 = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : undefined);

export const titleOf = (file) => { const t = basename(file, extname(file)).replace(/ \(\d+\)$/, '').replace(/[-_.\s]+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : 'Untitled clip'; };

/** Pictures and the light preview the page plays: small, with a key frame every half second so it can jump anywhere. */
export async function makePreview(clip, info) {
  const f = (name) => at('clips', clip.slug, name);
  const jobs = [];
  if (info.video) {
    const step = Math.max(0.05, info.seconds / TILES);
    jobs.push(ffmpeg(['-i', clip.source, '-an', '-vf', `fps=1/${step.toFixed(4)}:start_time=0:round=up,scale=480:480:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,tpad=stop_mode=clone:stop=${TILES},tile=6x4`, '-frames:v', '1', '-q:v', '5', f('tiles.jpg')]));
    jobs.push(ffmpeg(['-ss', String(Math.min(info.seconds * 0.1, 5).toFixed(2)), '-i', clip.source, '-frames:v', '1', '-vf', 'scale=960:960:force_original_aspect_ratio=decrease', '-q:v', '4', f('poster.jpg')]));
  }
  const picture = info.video
    ? ['-map', '0:v:0', '-vf', 'fps=30:start_time=0,scale=640:640:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-g', '15']
    : ['-vn'];
  const sound = info.audio ? ['-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ac', '2', '-ar', '48000', '-c:a', 'aac', '-b:a', '96k'] : ['-an'];
  jobs.push(ffmpeg(['-i', clip.source, ...picture, ...sound, '-movflags', '+faststart', f('preview.mp4')]));
  await Promise.all(jobs);
}

/** Brings one file into the library: its own folder, its pictures, its sound measured, and a first cut to work on. */
export async function importClip(path, { title, sample = false, slug: wanted, say = () => {} } = {}) {
  const info = probe(path);
  if (!info.video && !info.audio) throw new Error(`${basename(path)} has no picture and no sound.`);
  if (!(info.seconds > 0.2)) throw new Error(`${basename(path)} is empty or its length can't be read.`);
  const name = title || titleOf(path);
  const slug = claimFolder('clips', wanted ?? name);
  try {
    const clip = { slug, source: at('clips', slug, `source${extname(path).toLowerCase()}`) };
    // the same file under two names where the disk can do that, so long footage isn't stored twice
    try { linkSync(path, clip.source); } catch { copyFileSync(path, clip.source); }
    say(`Looking at ${name}`);
    const [levels, meter] = info.audio ? await Promise.all([measureLevels(clip.source), loudness(clip.source)]) : [{ step: 0.01, threshold: -45, floor: -90, loud: -90, speech: false, db: [] }, { lufs: null, tp: null }];
    writeJson(at('clips', slug, 'levels.json'), levels);
    await makePreview(clip, info);
    const words = blankWords(levels, info.seconds);
    writeJson(at('clips', slug, 'words.json'), { language: null, source: null, words });
    const prefs = preferences();
    const row = {
      slug, title: name, status: 'ready to cut', seconds: Math.round(info.seconds * 1000) / 1000, width: info.video?.w ?? 0, height: info.video?.h ?? 0,
      fps: Math.round((info.video?.fps ?? 30) * 1000) / 1000, speech: levels.speech, transcript: 'none', words: 0, lufs: meter.lufs ?? undefined, peak: meter.tp ?? undefined,
      megabytes: round1(statSync(clip.source).size / 1048576), sample, file: basename(path),
      notes: [info.video?.vfr ? 'Variable frame rate: exports are made steady.' : '', info.video?.hdr ? 'HDR: exports are converted to standard colour.' : '', !info.audio ? 'No sound.' : ''].filter(Boolean).join(' ') || undefined,
    };
    upsert('clips', slug, row);
    const open = { slug, row, words, seconds: info.seconds };
    mkdirSync(at('clips', slug, 'cuts'), { recursive: true });
    claimFile(`clips/${slug}/cuts`, () => 'main.json');
    saveCut(open, 'main', newCut({ pacing: prefs.pacing, captions: prefs.captions, voice: prefs.voice }), { note: 'First cut' });
    return { slug, title: name, info, levels };
  } catch (error) { rmSync(at('clips', slug), { recursive: true, force: true }); throw error; }
}

/** Puts words on a clip. What was struck stays struck: strikes are spans of time, not word numbers. */
export function saveWords(clip, words, { source, language }) {
  writeJson(at('clips', clip.slug, 'words.json'), { language: language ?? null, source, words });
  const open = { ...clip, words };
  upsert('clips', clip.slug, { transcript: source, words: words.length, ...(words.some((w) => w.t) ? { speech: true } : {}), status: clip.row.status === 'exported' ? 'exported' : 'ready to cut' });
  for (const file of listDir(at('clips', clip.slug, 'cuts'))) if (file.endsWith('.json')) saveCut(open, file.slice(0, -5), readCut(readJson(at('clips', clip.slug, 'cuts', file))));
  return sentences(words).length;
}
export { rel };
