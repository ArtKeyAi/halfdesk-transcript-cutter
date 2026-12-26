// Another cut of the same clip: new-cut.mjs CLIP FROM NAME. Starts as a copy, so a short version can leave the long one alone.
import { at, claimFile, main, slugOf } from '../lib/desk.mjs';
import { openClip, openCut, saveCut } from '../lib/clip.mjs';
import { clock } from '../dashboard/lib/cut.mjs';

await main(async ([slug, from, name]) => {
  const clip = openClip(slug), cut = openCut(clip, from || 'main');
  const title = String(name || 'short').trim().slice(0, 60);
  const base = /[a-z0-9]/.test(slugOf(title)) && slugOf(title) !== 'clip' ? slugOf(title) : 'cut'; // a name in another alphabet still gets a file
  const n = claimFile(`clips/${clip.slug}/cuts`, (k) => `${k === 1 ? base : `${base}-${k}`}.json`);
  const id = n === 1 ? base : `${base}-${n}`;
  const seconds = saveCut(clip, id, cut, { title: n === 1 ? title : `${title} ${n}`, note: `Started from ${from || 'main'}` });
  return `Made the cut "${id}", ${clock(seconds)}. It starts as a copy of "${from || 'main'}".`;
});
