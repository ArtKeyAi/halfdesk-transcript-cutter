// The mechanical first pass: tidy.mjs CLIP CUT FILLERS RETAKES [PACING]. Fillers and earlier takes go, pauses are tightened.
import { main, plural } from '../lib/desk.mjs';
import { changeCut, openClip } from '../lib/clip.mjs';
import { tidy } from '../lib/recipe.mjs';
import { clock } from '../dashboard/lib/cut.mjs';

await main(async ([slug, name, fillers, retakes, pacing]) => {
  const clip = openClip(slug);
  const out = changeCut(clip, name, (cut) => tidy(clip, cut, { fillers: fillers !== 'false', retakes: retakes !== 'false', pacing: pacing || cut.pacing }));
  return `${plural(out.fillers, 'filler')} and ${plural(out.takes, 'earlier take')} out, pauses ${out.cut.pacing}. The cut runs ${clock(out.seconds)}, from ${clock(clip.seconds)}.`;
});
