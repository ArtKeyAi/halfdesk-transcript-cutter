// Makes a cut into files: export-clip.mjs CLIP CUT PLATFORMS. PLATFORMS as "reels, youtube"; empty uses the main platform.
import { main, preferences, say } from '../lib/desk.mjs';
import { openClip, openCut } from '../lib/clip.mjs';
import { exportCut } from '../lib/make.mjs';
import { platformsOf } from '../lib/recipe.mjs';

await main(async ([slug, name, platforms]) => {
  const clip = openClip(slug);
  const cut = openCut(clip, name || 'main');
  const wanted = platformsOf(platforms || (clip.row.width > 0 ? preferences().platform : 'podcast'));
  const lines = [];
  for (const p of wanted) { const made = await exportCut(clip, name || 'main', cut, p, { say }); lines.push(made.line); say(made.line); }
  return lines.join('. ');
});
