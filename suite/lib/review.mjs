// A cut in words: what is in it, what was taken out, and what is worth a second listen. The chat reads this.
import { clock, compile, fillers, PLATFORMS, retakes, sentences, struck, tightJoins } from '../dashboard/lib/cut.mjs';

export function review(clip, cut, name) {
  const words = clip.words;
  const now = compile(words, cut, clip.seconds, 30);
  const under = struck(words, cut.strikes);
  const list = sentences(words);
  const twice = retakes(words, list, clip.doc.language ?? 'en').filter((r) => !gone(list[r.first]) && !gone(list[r.second]));
  function gone(s) { for (let i = s.a; i <= s.b; i++) if (!under[i]) return false; return true; }
  const lines = list.map((s) => {
    const out = [];
    for (let i = s.a; i <= s.b; i++) out.push(under[i] ? `~~${words[i].t || 'speech'}~~` : words[i].t || `(speech, ${(words[i].e - words[i].s).toFixed(1)} s)`);
    const state = gone(s) ? 'cut' : out.some((w) => w.startsWith('~~')) ? 'part' : 'in';
    const why = [...new Set(under.slice(s.a, s.b + 1).filter(Boolean).map((x) => x.why).filter(Boolean))].join('; ');
    return `${s.n}. [${state}] ${clock(s.s)} (${(s.e - s.s).toFixed(1)} s) ${out.join(' ').replaceAll('~~ ~~', ' ')}${why ? ` [why: ${why}]` : ''}`;
  });
  const left = fillers(words, clip.doc.language ?? 'en').filter((i) => !under[i]);
  const tight = tightJoins(now.joins, clip.levels);
  const fits = Object.entries(PLATFORMS).filter(([, p]) => p.max && (p.w ? clip.row.width > 0 : true)).map(([, p]) => `${p.short} ${now.seconds <= p.max ? 'fits' : `over by ${clock(now.seconds - p.max)}`}`);
  return { now, list, twice, left, tight, text: [
    `# ${clip.row.title}, cut "${name}"`,
    `Runs ${clock(now.seconds)}, from ${clock(clip.seconds)}. ${now.joins.length} joins. ${fits.join(', ')}.`,
    `Pauses: ${cut.pacing}. Frame: ${cut.frame.fit}${cut.frame.fit === 'crop' ? ` at ${Math.round(cut.frame.x * 100)}% from the left${cut.frame.y !== undefined ? ` and ${Math.round(cut.frame.y * 100)}% from the top` : ''}${cut.frame.zoom ? `, zoomed to ${Math.round(cut.frame.zoom * 100)}%` : ''}` : ''}. Captions: ${cut.captions}. Voice clean-up: ${cut.voice}.`,
    twice.length ? `Said twice: ${twice.map((r) => `${list[r.first].n} and ${list[r.second].n}`).join('; ')}.` : 'Nothing is said twice.',
    left.length ? `Fillers still in: ${left.length}.` : 'No fillers left.',
    tight.length ? `Joins cut close to a word: ${tight.map((j) => clock(j.at)).join(', ')} in the cut. Listen to those.` : 'No join cuts into a word.',
    '', '## Sentences', ...lines,
  ].join('\n') };
}
