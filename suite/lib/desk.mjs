// What every script here needs from the desk: the rows, the preferences, one way to finish, and ids that two runs at
// once can never both take (a folder or a file is claimed by creating it, and creating it twice fails).
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const at = (...parts) => join(root, ...parts);
export const rel = (path) => relative(root, path).split(sep).join('/');

let cache = null;
export function rows(collection) {
  if (!cache) cache = process.env.HALFDESK_RECORDS_IN ? JSON.parse(readFileSync(process.env.HALFDESK_RECORDS_IN, 'utf8')) : {};
  return cache[collection] ?? [];
}
export function change(line) {
  if (process.env.HALFDESK_RECORDS_OUT) appendFileSync(process.env.HALFDESK_RECORDS_OUT, `${JSON.stringify(line)}\n`);
}
/** Without an id the desk makes one. A value that isn't known is left out, never written as null. */
export function upsert(collection, id, fields) {
  const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined && v !== null && !(typeof v === 'number' && !Number.isFinite(v))));
  change({ collection, op: 'upsert', ...(id ? { id } : {}), fields: clean });
}
export const remove = (collection, id) => change({ collection, op: 'delete', id });

/** The answers from setup and Settings: the frontmatter of preferences.md, over the defaults in suite.yaml. */
export function preferences(text = existsSync(at('preferences.md')) ? readFileSync(at('preferences.md'), 'utf8') : '') {
  const out = { platform: 'reels', pacing: 'natural', captions: 'word by word', voice: 'light', language: 'en', transcriptModel: 'small' };
  const block = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  for (const line of block.split(/\r?\n/)) {
    const m = /^([A-Za-z_]\w*):\s*(.*?)\s*$/.exec(line);
    if (m && m[2] !== '') out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  // people pick "Reels" or "Word by word"; the cuts and the table say it in small letters
  for (const id of ['platform', 'pacing', 'captions', 'voice']) out[id] = out[id].toLowerCase();
  if (out.pacing === 'leave them') out.pacing = 'leave';
  return out;
}

/** A name as a folder name: letters, digits and dashes, 40 at most. */
export const slugOf = (name) =>
  String(name).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'clip';

/** Makes a new folder under `parent` for this name, adding -2, -3… when it's taken. Two runs never get the same one. */
export function claimFolder(parent, name) {
  mkdirSync(at(parent), { recursive: true });
  const base = slugOf(name);
  for (let n = 1; n < 10000; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    try { mkdirSync(at(parent, slug)); return slug; } catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  throw new Error('No free name left for this clip.');
}
/** Makes a new empty file from `make(1)`, `make(2)`… and returns the first number nobody has. */
export function claimFile(folder, make) {
  mkdirSync(at(folder), { recursive: true });
  for (let n = 1; n < 100000; n++) {
    try { closeSync(openSync(at(folder, make(n)), 'wx')); return n; } catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  throw new Error('No free version number left.');
}

/** Runs `body` while nobody else holds `path`: the others wait their turn. A lock left by a stopped run is taken over. */
export function locked(path, body) {
  const lock = `${path}.lock`;
  mkdirSync(dirname(lock), { recursive: true });
  for (let left = 400; ; left--) {
    try { mkdirSync(lock); break; } catch (error) { if (error.code !== 'EEXIST' && error.code !== 'EPERM') throw error; }
    try { if (Date.now() - statSync(lock).mtimeMs > 15e3) { rmSync(lock, { recursive: true, force: true }); continue; } } catch {}
    if (left <= 0) throw new Error('Something else is still changing this cut. Try again in a moment.');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
  try { return body(); } finally { rmSync(lock, { recursive: true, force: true }); }
}
export const readJson = (path, fallback = null) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; } };
/** Written beside and moved into place, so a page that is reading never sees half a file. */
export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const part = `${path}.${process.pid}.part`;
  writeFileSync(part, `${JSON.stringify(value)}\n`);
  renameSync(part, path);
}

/** A path from an input, kept inside the suite folder. */
export function inside(path) {
  const full = resolve(root, String(path));
  if (full !== root && !full.startsWith(root + sep)) throw new Error(`${path} is outside the suite folder. Import the file first.`);
  return full;
}

export function say(line) { console.log(line); }
/** Runs a script's body: its summary becomes RESULT, a problem becomes one plain sentence and exit code 1. */
export async function main(body) {
  try {
    const done = await body(process.argv.slice(2).map((v) => (v === undefined ? '' : v)));
    console.log(`RESULT: ${done}`);
  } catch (error) {
    console.error(error?.message ?? String(error));
    if (process.env.CLIP_DEBUG) console.error(error);
    process.exitCode = 1;
  }
}
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
