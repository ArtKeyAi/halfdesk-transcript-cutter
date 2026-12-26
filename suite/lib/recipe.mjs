// A recipe is a way of working that can be repeated: what goes, how pauses are treated, the frame, the captions, the
// sound, and where it goes. `tidy` is its first half; the batch does the rest.
import { fillers, retakes, sentences, strikeWords, struck } from '../dashboard/lib/cut.mjs';

export function tidy(clip, cut, { fillers: dropFillers = true, retakes: dropTakes = true, pacing = 'natural' } = {}) {
  const words = clip.words, language = clip.doc?.language ?? 'en';
  let next = { ...cut, pacing: ['natural', 'snappy', 'leave'].includes(pacing) ? pacing : cut.pacing };
  let f = 0, t = 0;
  if (dropTakes) {
    const list = sentences(words);
    for (const r of retakes(words, list, language)) {
      const under = struck(words, next.strikes);
      const whole = (s) => { for (let i = s.a; i <= s.b; i++) if (!under[i]) return false; return true; };
      if (whole(list[r.first]) || whole(list[r.second])) continue; // one take is already out: that choice was made
      for (const k of r.lose) next = strikeWords(words, next, list[k].a, list[k].b, 'agent', 'Said again right after');
      t++;
    }
  }
  if (dropFillers) {
    const under = struck(words, next.strikes);
    for (const i of fillers(words, language)) if (!under[i]) { next = strikeWords(words, next, i, i, 'agent', 'Filler'); f++; }
  }
  return { cut: next, fillers: f, takes: t };
}
/** A recipe row over a cut. An empty field leaves the cut as it is. */
export function applyRecipe(clip, cut, recipe) {
  const out = tidy(clip, cut, { fillers: recipe.fillers !== false, retakes: recipe.retakes !== false, pacing: recipe.pacing });
  return { ...out, cut: { ...out.cut, frame: { ...cut.frame, fit: recipe.fit || cut.frame.fit }, captions: recipe.captions || cut.captions, voice: recipe.voice || cut.voice, punch: recipe.punch === true } };
}
export const platformsOf = (text) => String(text ?? '').split(/[,\s]+/).map((p) => p.trim().toLowerCase()).filter(Boolean);
