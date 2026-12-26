// Takes sentences out of a cut or brings them back: strike.mjs CLIP CUT SENTENCES cut|restore [WHY]. SENTENCES as "3, 5-7".
// What the person brought back stays: an agent's strike skips it, and the answer says so.
import { main, plural } from '../lib/desk.mjs';
import { changeCut, openClip } from '../lib/clip.mjs';
import { clock, numbers, restoreWords, sentences, strikeWords, struck } from '../dashboard/lib/cut.mjs';

await main(async ([slug, name, which, mode, why]) => {
  const clip = openClip(slug);
  const list = sentences(clip.words);
  const wanted = numbers(which, list.length);
  if (wanted.length === 0) throw new Error('Say which sentences, such as 3, 5-7. Read the cut to see their numbers.');
  const { cut, seconds } = changeCut(clip, name, (now) => ({
    cut: wanted.reduce((c, n) => { const s = list[n - 1]; return mode === 'restore' ? restoreWords(clip.words, c, s.a, s.b, 'agent') : strikeWords(clip.words, c, s.a, s.b, 'agent', why || undefined); }, now),
  }));
  const under = struck(clip.words, cut.strikes);
  const held = mode === 'restore' ? [] : wanted.filter((n) => { const s = list[n - 1]; for (let i = s.a; i <= s.b; i++) if (!under[i]) return true; return false; });
  const n = wanted.length - held.length;
  return `${plural(n, 'sentence')} ${mode === 'restore' ? 'brought back' : 'taken out'}. The cut runs ${clock(seconds)}.${held.length ? ` Left in, because you brought them back yourself: ${held.join(', ')}.` : ''}`;
});
