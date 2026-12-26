// Reads a cut out: review-cut.mjs CLIP [CUT]. Every sentence with its number, what is struck, and what to listen to.
import { main, say } from '../lib/desk.mjs';
import { openClip, openCut } from '../lib/clip.mjs';
import { review } from '../lib/review.mjs';
import { clock } from '../dashboard/lib/cut.mjs';

await main(async ([slug, name]) => {
  const clip = openClip(slug);
  const cut = openCut(clip, name || 'main');
  const out = review(clip, cut, name || 'main');
  say(out.text);
  return `${clock(out.now.seconds)} of ${clock(clip.seconds)}, ${out.now.joins.length} joins, ${out.twice.length} said twice, ${out.left.length} fillers left.`;
});
