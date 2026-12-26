// Works through the batch: run-batch.mjs. Each waiting row is one clip, one recipe, any number of platforms.
import { closeSync, mkdirSync, openSync, rmSync, statSync } from 'node:fs';
import { at, main, plural, rows, say, upsert } from '../lib/desk.mjs';
import { changeCut, openClip } from '../lib/clip.mjs';
import { exportCut } from '../lib/make.mjs';
import { applyRecipe, platformsOf } from '../lib/recipe.mjs';

await main(async () => {
  const waiting = rows('batch').filter((b) => b.status === 'waiting' || b.status === 'failed');
  if (waiting.length === 0) return 'Nothing is waiting in the batch. Add clips to it first.';
  mkdirSync(at('exports', '.taken'), { recursive: true });
  let done = 0, files = 0, taken = 0;
  const problems = [];
  for (const job of waiting) {
    // two batches at once share the work: each row is claimed by one of them
    const lock = at('exports', '.taken', `${String(job.id).replace(/[^\w-]/g, '_')}.lock`);
    try { if (Date.now() - statSync(lock).mtimeMs > 6 * 3600e3) rmSync(lock, { force: true }); } catch {} // left by a batch that was stopped
    try { closeSync(openSync(lock, 'wx')); } catch { taken++; continue; }
    try {
      const clip = openClip(job.clip);
      const recipe = rows('recipes').find((r) => r.id === job.recipe || r.name === job.recipe);
      if (!recipe) throw new Error(`The recipe "${job.recipe}" is gone.`);
      const name = job.cut || 'main';
      const applied = changeCut(clip, name, (cut) => applyRecipe(clip, cut, recipe));
      const wanted = platformsOf(job.platforms || recipe.platforms).filter((p) => clip.row.width > 0 || p === 'podcast');
      if (wanted.length === 0) throw new Error(`"${recipe.name}" has no platform this clip can go to.`);
      const made = [];
      for (const p of wanted) { const one = await exportCut(clip, name, applied.cut, p, { say }); made.push(one); say(one.line); }
      files += made.length; done++;
      upsert('batch', job.id, { status: 'done', result: made.map((m) => m.line).join('. ').slice(0, 900) });
    } catch (error) { problems.push(`${job.clip}: ${error.message}`); upsert('batch', job.id, { status: 'failed', result: error.message.slice(0, 900) }); say(problems.at(-1)); } finally { rmSync(lock, { force: true }); }
  }
  if (done === 0 && problems.length) throw new Error(problems.join(' '));
  return `${plural(done, 'clip')} done, ${plural(files, 'file')} made.${problems.length ? ` ${plural(problems.length, 'clip')} failed: ${problems.join(' ')}` : ''}${taken ? ` ${taken} were already being worked on.` : ''}`;
});
