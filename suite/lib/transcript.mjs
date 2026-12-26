// Transcripts: read from the files people have (SRT, VTT, or a speech engine's JSON with word times), or made on this
// computer by a Whisper that is already installed. Nothing is ever sent anywhere from here.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { ffmpeg, listDir } from './ff.mjs';
import { settleWords, speechSpans } from './sound.mjs';
import { at } from './desk.mjs';

const secondsOf = (t) => { const p = t.trim().replace(',', '.').split(':').map(Number); return p.reduce((a, b) => a * 60 + b, 0); };

/** Caption cues as words: each cue's time is shared out by length, so a long word gets more of it. */
export function parseCues(text) {
  const words = [];
  for (const block of text.replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n{2,}/)) {
    const m = /(\d+(?::\d+){1,2}[.,]\d+|\d+(?::\d+){1,2})\s*-->\s*(\d+(?::\d+){1,2}(?:[.,]\d+)?)[^\n]*\n([\s\S]+)/.exec(block);
    if (!m) continue;
    const s = secondsOf(m[1]), e = secondsOf(m[2]);
    const parts = m[3].replace(/<[^>]+>|\{\\[^}]*\}/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').split(/\s+/).filter(Boolean);
    if (!(e > s) || parts.length === 0) continue;
    const weight = parts.map((p) => p.length + 1.5), all = weight.reduce((a, b) => a + b, 0);
    let t = s;
    parts.forEach((p, i) => { const d = ((e - s) * weight[i]) / all; words.push({ t: p, s: t, e: t + d }); t += d; });
  }
  return words;
}

/** Word times from Whisper (openai, faster-whisper, whisper.cpp) or ElevenLabs JSON. */
export function parseWords(data) {
  const list = [];
  const take = (w) => {
    if (w.type && w.type !== 'word') return;
    const t = String(w.word ?? w.text ?? w.t ?? '').trim();
    const s = Number(w.start ?? w.s ?? (w.offsets ? w.offsets.from / 1000 : NaN)), e = Number(w.end ?? w.e ?? (w.offsets ? w.offsets.to / 1000 : NaN));
    if (!t || !Number.isFinite(s) || !Number.isFinite(e) || /^\[_.*\]$/.test(t)) return;
    // whisper.cpp gives pieces of words: a piece with no space before it belongs to the word before
    const raw = String(w.word ?? w.text ?? '');
    const last = list[list.length - 1];
    if (w.offsets && last && !/^\s/.test(raw)) { last.t += t; last.e = Math.max(last.e, e); return; }
    list.push({ t, s, e: Math.max(e, s + 0.01) });
  };
  if (Array.isArray(data)) data.forEach(take);
  else if (Array.isArray(data?.words)) data.words.forEach(take);
  else if (Array.isArray(data?.segments)) data.segments.forEach((x) => (x.words ?? []).forEach(take));
  else if (Array.isArray(data?.transcription)) data.transcription.forEach((x) => (x.tokens ?? []).forEach(take));
  return { words: list.sort((a, b) => a.s - b.s), language: data?.language ?? data?.language_code ?? data?.result?.language ?? null };
}

export function readTranscript(path) {
  const text = readFileSync(path, 'utf8');
  if (extname(path).toLowerCase() === '.json') {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error(`${basename(path)} isn't readable JSON.`); }
    const out = parseWords(data);
    if (out.words.length === 0) throw new Error(`${basename(path)} has no word times. Export it with word timestamps, or use an SRT or VTT file.`);
    return { ...out, source: 'a file' };
  }
  const words = parseCues(text);
  if (words.length === 0) throw new Error(`${basename(path)} has no timed lines. Use an SRT, VTT or word-timed JSON file.`);
  return { words, language: null, source: 'a file' };
}

/** With no transcript, each stretch of speech is a word without letters: it can still be struck, kept and squeezed. */
export function blankWords(levels, duration) {
  const spans = speechSpans(levels, { join: 0.35, least: 0.2 });
  const list = spans.length > 0 ? spans : [[0, duration]];
  const most = spans.length > 0 ? 8 : 2; // footage with nobody speaking comes in even two-second pieces
  return list.flatMap(([s, e]) => { const n = Math.max(1, Math.round((e - s) / most)); return Array.from({ length: n }, (_, i) => ({ t: '', s: round(s + ((e - s) * i) / n), e: round(s + ((e - s) * (i + 1)) / n) })); });
}
const round = (x) => Math.round(x * 1000) / 1000;

/** Puts a transcript on the clip: inside its length, in order, on the sound. */
export function fitWords(words, levels, duration) {
  const inside = words.map((w) => ({ t: w.t, s: Math.max(0, w.s), e: Math.min(duration, w.e) })).filter((w) => w.e > w.s);
  if (inside.length === 0) throw new Error("None of this transcript's times fall inside the clip. Is it for another recording?");
  return settleWords(inside, levels);
}

const works = (cmd, args) => { const r = spawnSync(cmd, args, { stdio: 'ignore', windowsHide: true, timeout: 60000 }); return !r.error && r.status === 0; };
const PYTHONS = process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python'];
/** What the first use of a model fetches from the internet, once. */
export const MODEL_SIZE = { base: '148 MB', small: '486 MB', medium: '1.5 GB' };
/** The Whisper on this computer, if there is one: faster-whisper, OpenAI's, or whisper.cpp with a model file. */
export function findWhisper() {
  if (process.env.CLIP_PYTHON) return { kind: 'faster-whisper', command: process.execPath, before: [process.env.CLIP_PYTHON] }; // a stand-in, for the tests
  for (const python of PYTHONS) if (works(python, ['-I', '-c', 'import faster_whisper'])) return { kind: 'faster-whisper', command: python };
  if (works('whisper', ['--help'])) return { kind: 'whisper', command: 'whisper' };
  for (const name of ['whisper-cli', 'whisper-cpp']) {
    if (!works(name, ['--help'])) continue;
    for (const dir of [join(homedir(), 'whisper.cpp/models'), join(homedir(), '.cache/whisper.cpp'), '/opt/homebrew/share/whisper-cpp', '/usr/local/share/whisper-cpp', '/usr/share/whisper.cpp-model']) {
      const model = listDir(dir).filter((f) => /^ggml-.*\.bin$/.test(f) && !/tiny|test|silero/.test(f)).sort()[0];
      if (model) return { kind: 'whisper.cpp', command: name, model: join(dir, model) };
    }
  }
  return null;
}
export const NO_WHISPER = 'No speech engine is installed here. Bring an SRT, VTT or word-timed JSON file, or install one once (pip install faster-whisper). You can already cut by the pauses without it.';

export async function transcribe(path, { language = 'en', model = 'small', say = () => {} } = {}) {
  const engine = findWhisper();
  if (!engine) throw new Error(NO_WHISPER);
  const dir = mkdtempSync(join(tmpdir(), 'clip-words-'));
  try {
    const wav = join(dir, 'sound.wav');
    await ffmpeg(['-i', path, '-vn', '-ac', '1', '-ar', '16000', '-af', 'aresample=async=1:first_pts=0', '-c:a', 'pcm_s16le', wav]);
    const lang = language === 'auto' ? null : language;
    const out = join(dir, 'sound.json');
    // Python on Windows writes its output in the system's old code page, and stops at the first letter that isn't in it
    const start = (args) => spawnSync(engine.command, [...(engine.before ?? []), ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26, env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' } });
    const script = ['-I', at('lib', 'words.py')];
    let args;
    if (engine.kind === 'faster-whisper') args = [...script, wav, out, model, lang ?? '', 'auto'];
    else if (engine.kind === 'whisper') args = [wav, '--model', model, '--word_timestamps', 'True', '--output_format', 'json', '--output_dir', dir, ...(lang ? ['--language', lang] : [])];
    else args = ['-m', engine.model, '-f', wav, '-ojf', '-of', join(dir, 'sound'), '-l', lang ?? 'auto'];
    if (engine.kind === 'faster-whisper' && start([...script, '--have', model]).status === 3) say(`Fetching Whisper's "${model}" model. This happens once and takes ${MODEL_SIZE[model] ?? 'some space'}.`);
    let run = start(args);
    // a graphics card without the libraries Whisper wants (cublas64_12.dll) is common on Windows: the processor always works
    if (engine.kind === 'faster-whisper' && (run.status !== 0 || !existsSync(out))) { say("That didn't work on the graphics card. Using the processor instead, which takes longer."); const again = start([...args.slice(0, -1), 'cpu']); if (again.status === 0) run = again; }
    if (run.status !== 0 || !existsSync(out)) throw new Error(`${engine.kind} couldn't transcribe this clip: ${(run.stderr || run.error?.message || '').trim().split('\n').pop()?.slice(0, 300)}`);
    const read = parseWords(JSON.parse(readFileSync(out, 'utf8')));
    if (read.words.length === 0) throw new Error(`${engine.kind} heard no words in this clip.`);
    return { ...read, language: read.language ?? lang, source: `${engine.kind} on this computer` };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
