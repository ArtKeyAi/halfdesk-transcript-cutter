// Exports one cut and writes its row: used by the export action, the batch and the sample.
import { claimFile, at, rel, slugOf, upsert, writeJson } from './desk.mjs';
import { rmSync } from 'node:fs';
import { makeExport } from './export.mjs';
import { round1 } from './clip.mjs';
import { clock, fingerprint, partsOf, PLATFORMS } from '../dashboard/lib/cut.mjs';

export async function exportCut(clip, name, cut, platform, { say, sample, quick } = {}) {
  const key = String(platform).toLowerCase();
  if (!PLATFORMS[key]) throw new Error(`There's no platform called "${platform}". Use one of: ${Object.keys(PLATFORMS).join(', ')}.`);
  const folder = `exports/${clip.slug}`, stem = `${slugOf(name)}-${key}`;
  const version = claimFile(folder, (n) => `${stem}-v${n}.json`); // the claimed file becomes the check's record
  const out = at(folder, `${stem}-v${version}`);
  try {
    const made = await makeExport({ clip, cut, platform: key, out, say, quick });
    const rows = made.check.rows;
    const failed = rows.filter((r) => r.result === 'fail'), warned = rows.filter((r) => r.result === 'warn');
    const status = failed.length ? 'needs work' : warned.length ? 'worth a look' : 'ready';
    writeJson(`${out}.json`, { title: clip.row.title, platform: key, cut: name, version, fingerprint: fingerprint(made.compiled, cut), parts: partsOf(cut, made.compiled, PLATFORMS[key].w ? PLATFORMS[key] : null), check: rows, sound: made.sound ? { before: made.sound.before.lufs, left: made.sound.left, mode: made.sound.mode } : null, joins: made.compiled.joins.length, limitsAsOf: made.check.limitsAsOf });
    upsert('exports', null, {
      title: clip.row.title, clip: clip.slug, cut: name, platform: key, version, file: rel(made.file), status,
      seconds: Math.round(made.seconds * 100) / 100, megabytes: Math.round((made.bytes / 1048576) * 100) / 100, lufs: made.check.meter.lufs ?? undefined, peak: made.check.meter.tp ?? undefined,
      checks: `${rows.length - failed.length - warned.length} of ${rows.length}`, problem: [...failed, ...warned].map((r) => `${r.name}: ${r.value}, wanted ${r.want}`).join('. ') || undefined,
      fingerprint: fingerprint(made.compiled, cut), sample: sample === true,
    });
    upsert('clips', clip.slug, { status: 'exported' });
    return { ...made, status, rel: rel(made.file), version, line: `${PLATFORMS[key].short}: ${rel(made.file)}, ${clock(made.seconds)}, ${made.check.meter.lufs === null ? 'no measurable sound' : `${made.check.meter.lufs.toFixed(1)} LUFS`}, ${rows.length - failed.length - warned.length} of ${rows.length} checks pass${failed.length + warned.length ? ` (${[...failed, ...warned].map((r) => r.name.toLowerCase()).join(', ')})` : ''}` };
  } catch (error) { for (const ext of ['json', 'part.mp4', 'part.m4a', 'mp4', 'm4a', 'jpg', 'srt']) rmSync(`${out}.${ext}`, { force: true }); throw error; }
}
