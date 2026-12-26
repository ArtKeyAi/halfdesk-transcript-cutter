// The cut itself, worked out in one place. The dashboard shows what this file says and the scripts render what it says,
// so the running time on the page is the running time of the file. No imports: it runs in the frame and in Node.
//
// A clip is a list of words with their times. A cut is what was taken out of it: `strikes` (spans of source time, each
// with who struck it and why), how pauses are treated, and the framing, captions and sound the export uses.
//
// The pause numbers (a gap of 0.6 s or more counts as a pause, 0.2 s stays on each side of the speech), the filler
// words and the platform table are ffmpeg-skill's (MIT, Shogo Kajiyama; see CREDITS.md).

/** How a pause is treated: at `limit` seconds or longer it is shortened to `keep` seconds. */
export const PACING = {
  natural: { limit: 0.6, keep: 0.4 },
  snappy: { limit: 0.35, keep: 0.2 },
  leave: { limit: Infinity, keep: 0.4 },
};
export const PAUSE_SHOWN = 0.25; // a gap shorter than this reads as an ordinary space
export const SENTENCE_GAP = 1.2; // a pause this long ends a sentence even without a full stop
export const HOT_MARGIN_DB = 10; // a join this close to the speech threshold is called tight

/** Destinations: frame, frame rate, limits, loudness, the part of the frame the app covers, and caption size. */
const FEED = { top: 0.05, bottom: 0.05, left: 0.05, right: 0.05 };
export const PLATFORMS = {
  shorts: { title: 'YouTube Shorts', short: 'Shorts', w: 1080, h: 1920, aspect: '9:16', fps: 30, max: 180, lufs: -14, tol: 2, safe: { top: 0.15, bottom: 0.22, left: 0.05, right: 0.15 }, crf: 20, bytes: 256 * 1024 ** 3 },
  reels: { title: 'Instagram Reels', short: 'Reels', w: 1080, h: 1920, aspect: '9:16', fps: 30, max: 90, lufs: -14, tol: 2, safe: { top: 0.13, bottom: 0.22, left: 0.06, right: 0.17 }, crf: 20, bytes: 4 * 1024 ** 3 },
  tiktok: { title: 'TikTok', short: 'TikTok', w: 1080, h: 1920, aspect: '9:16', fps: 30, max: 600, lufs: -14, tol: 2, safe: { top: 0.125, bottom: 0.22, left: 0.06, right: 0.17 }, crf: 20, bytes: 4 * 1024 ** 3 },
  youtube: { title: 'YouTube', short: 'YouTube', w: 1920, h: 1080, aspect: '16:9', fps: null, max: 43200, lufs: -14, tol: 2, safe: FEED, crf: 18, bytes: 256 * 1024 ** 3 },
  linkedin: { title: 'LinkedIn', short: 'LinkedIn', w: 1080, h: 1080, aspect: '1:1', fps: 30, max: 600, lufs: -14, tol: 3, safe: FEED, crf: 20, bytes: 5 * 1024 ** 3 },
  x: { title: 'X', short: 'X', w: 1280, h: 720, aspect: '16:9', fps: 30, max: 140, lufs: -14, tol: 3, safe: FEED, crf: 22, bytes: 512 * 1024 ** 2 },
  podcast: { title: 'Podcast (sound only)', short: 'Podcast', w: 0, h: 0, aspect: 'sound', fps: null, max: null, lufs: -16, tol: 1, safe: FEED, crf: 0, bytes: null },
};
export const LIMITS_AS_OF = '2026-10-30';

export const ZOOM_MAX = 3;
/** How a cut sits in the frame. The middle and no zoom are left out, so a cut from before they existed is still the same cut. */
export const frameOf = ({ fit, x, y = 0.5, zoom = 1 }) => ({ fit, x, ...(Math.abs(y - 0.5) > 0.0005 ? { y } : {}), ...(zoom > 1.0005 ? { zoom } : {}) });
/** What a cut is called on screen: the name the person gave it, or its file name read as words. */
export const cutTitle = (cut) => String(cut?.title ?? '').trim() || (!cut?.name || cut.name === 'main' ? 'Main cut' : String(cut.name).replaceAll('-', ' '));
/** The endings this suite reads as footage: the import, the file picker and a drop all use this list. */
export const MEDIA = ['mp4', 'mov', 'm4v', 'mkv', 'webm', 'avi', 'mts', 'm2ts', 'mpg', 'mpeg', 'wmv', 'wav', 'mp3', 'm4a', 'aac', 'flac', 'ogg', 'opus'];
/**
 * What the Script page offers a clip with no transcript. The level alone can't tell a voice from a noisy room (a press
 * interview reads as "no speech"), so words are offered for anything with sound.
 */
export const wordsOffer = (speech, points) => (points === 0 ? 'silent' : speech ? 'speech' : 'unsure');
/** Files that landed in inbox/, parted into footage to import and the rest, which stays there. */
export function partFiles(paths) {
  const media = (p) => MEDIA.includes(/\.([^./\\]+)$/.exec(p)?.[1]?.toLowerCase() ?? '');
  return { footage: paths.filter(media), rest: paths.filter((p) => !media(p)) };
}

export const newCut = (settings = {}) => ({
  v: 1,
  strikes: [],
  kept: [],
  gaps: {},
  pacing: settings.pacing ?? 'natural',
  frame: { fit: 'crop', x: 0.5 },
  punch: false,
  captions: settings.captions ?? 'word by word',
  voice: settings.voice ?? 'light',
});

/** A cut read from disk, with every part that must be there. Never throws: a broken part falls back. */
export function readCut(raw) {
  const base = newCut();
  if (!raw || typeof raw !== 'object') return base;
  const num = (v, d, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const strikes = (Array.isArray(raw.strikes) ? raw.strikes : [])
    .filter((s) => s && Number.isFinite(s.s) && Number.isFinite(s.e) && s.e > s.s)
    .map((s) => ({ s: s.s, e: s.e, by: s.by === 'agent' ? 'agent' : 'you', ...(s.why ? { why: String(s.why).slice(0, 200) } : {}) }));
  const kept = (Array.isArray(raw.kept) ? raw.kept : []).filter((s) => s && Number.isFinite(s.s) && Number.isFinite(s.e) && s.e > s.s).map((s) => ({ s: s.s, e: s.e }));
  const gaps = {};
  for (const [k, v] of Object.entries(raw.gaps && typeof raw.gaps === 'object' ? raw.gaps : {})) if (Number.isFinite(Number(k)) && typeof v === 'number' && v >= 0) gaps[k] = v;
  return {
    v: 1,
    strikes: strikes.sort((a, b) => a.s - b.s),
    kept: kept.sort((a, b) => a.s - b.s),
    gaps,
    pacing: PACING[raw.pacing] ? raw.pacing : base.pacing,
    frame: frameOf({ fit: ['crop', 'pad', 'blur'].includes(raw.frame?.fit) ? raw.frame.fit : 'crop', x: num(raw.frame?.x, 0.5, 0, 1), y: num(raw.frame?.y, 0.5, 0, 1), zoom: num(raw.frame?.zoom, 1, 1, ZOOM_MAX) }),
    punch: raw.punch === true,
    captions: ['word by word', 'clean', 'none'].includes(raw.captions) ? raw.captions : base.captions,
    voice: ['off', 'light', 'medium', 'strong'].includes(raw.voice) ? raw.voice : base.voice,
  };
}

const mid = (w) => (w.s + w.e) / 2;
export const gapKey = (word) => (word ? word.e.toFixed(2) : '0');

/** Per word: the strike it is under, or null. */
export function struck(words, strikes) {
  const out = new Array(words.length).fill(null);
  for (const strike of strikes) {
    // the first word whose middle is inside: a binary search, so an hour of speech stays quick
    let lo = 0, hi = words.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (mid(words[m]) < strike.s) lo = m + 1; else hi = m; }
    for (let i = lo; i < words.length && mid(words[i]) <= strike.e; i++) out[i] = out[i] ?? strike;
  }
  return out;
}

/**
 * Strikes words `from` to `to` (both included), leaving what was struck before as it was. An agent can't strike what
 * the person brought back: those words are in `kept`, and only the person takes them out again.
 */
export function strikeWords(words, cut, from, to, by = 'you', why) {
  const [a, b] = from <= to ? [from, to] : [to, from];
  const now = struck(words, cut.strikes);
  const kept = by === 'agent' ? struck(words, cut.kept ?? []) : [];
  const strikes = [...cut.strikes];
  for (let i = a; i <= b; i++) {
    if (now[i] || kept[i] || !words[i]) continue;
    let j = i;
    while (j < b && !now[j + 1] && !kept[j + 1]) j++;
    strikes.push({ s: words[i].s, e: words[j].e, by, ...(why ? { why } : {}) });
    i = j;
  }
  return { ...cut, strikes: strikes.sort((x, y) => x.s - y.s) };
}

/** Brings words `from` to `to` back, splitting any strike that reaches past them. What the person brings back is remembered. */
export function restoreWords(words, cut, from, to, by = 'you') {
  const [a, b] = from <= to ? [from, to] : [to, from];
  const now = struck(words, cut.strikes);
  const strikes = [];
  let i = 0;
  while (i < words.length) {
    const strike = now[i];
    if (!strike || (i >= a && i <= b)) { i++; continue; }
    let j = i;
    while (j + 1 < words.length && now[j + 1] === strike && !(j + 1 >= a && j + 1 <= b)) j++;
    strikes.push({ ...strike, s: words[i].s, e: words[j].e });
    i = j + 1;
  }
  const kept = [...(cut.kept ?? [])];
  if (by === 'you') {
    const already = struck(words, kept);
    for (let k = Math.max(0, a); k <= Math.min(b, words.length - 1); k++) if (now[k]?.by === 'agent' && !already[k]) kept.push({ s: words[k].s, e: words[k].e });
  }
  return { ...cut, strikes, kept: kept.sort((x, y) => x.s - y.s) };
}

/**
 * The cut, compiled: the source ranges that stay (on whole frames), what the result runs to, the joins, the gaps as they
 * will be, and where each kept word lands. `fps` is the frame grid; both picture and sound are cut on it.
 */
export function compile(words, cut, duration, fps = 30) {
  const total = Math.max(1, Math.floor(duration * fps + 1e-6));
  const under = struck(words, cut.strikes);
  const pace = PACING[cut.pacing] ?? PACING.natural;
  const kept = [];
  for (let i = 0; i < words.length; i++) if (!under[i]) kept.push(i);
  const gaps = [];
  const ranges = [];
  const joins = [];
  const frame = (t) => Math.min(total, Math.max(0, Math.round(t * fps)));
  if (words.length > 0 && kept.length === 0) return { ranges, joins, gaps, words: [], seconds: 0, frames: 0, fps, source: duration };

  if (words.length === 0) ranges.push({ a: 0, b: total });
  else {
    const first = kept[0];
    const lead = words[first].s - (first > 0 ? words[first - 1].e : 0);
    const leadAsked = cut.gaps['0'];
    const leadKeep = first > 0 ? Math.min(lead, leadAsked ?? pace.keep / 2) : Math.min(lead, leadAsked ?? (lead >= pace.limit ? pace.keep / 2 : lead));
    let open = frame(words[first].s - Math.max(0, leadKeep));
    gaps.push({ before: first, after: -1, len: lead, keep: Math.max(0, leadKeep), strike: first > 0 });
    for (let k = 0; k + 1 < kept.length; k++) {
      const p = kept[k], n = kept[k + 1];
      const asked = cut.gaps[gapKey(words[p])];
      const over = n > p + 1;
      const tailRoom = Math.max(0, words[p + 1].s - words[p].e);
      const headRoom = Math.max(0, words[n].s - words[n - 1].e);
      const len = Math.max(0, words[n].s - words[p].e);
      let tail, head;
      if (over) {
        const want = asked ?? pace.keep;
        head = Math.min(headRoom, want / 2);
        tail = Math.min(tailRoom, want - head);
        head = Math.min(headRoom, want - tail);
      } else {
        const keep = Math.min(len, asked ?? (len >= pace.limit ? pace.keep : len));
        tail = head = keep / 2;
        if (keep >= len) { gaps.push({ before: n, after: p, len, keep: len, strike: false }); continue; }
      }
      const close = frame(words[p].e + tail), next = frame(words[n].s - head);
      gaps.push({ before: n, after: p, len: over ? tailRoom + headRoom : len, keep: tail + head, strike: over });
      if (next - close < 1) continue; // nothing left to take out: it stays one piece
      if (close > open) ranges.push({ a: open, b: close });
      joins.push({ after: p, before: n, from: close / fps, to: next / fps, removed: (next - close) / fps, kind: over ? 'strike' : 'pause' });
      open = next;
    }
    const last = kept[kept.length - 1];
    const room = (last + 1 < words.length ? words[last + 1].s : duration) - words[last].e;
    const askedTail = cut.gaps[gapKey(words[last])];
    const tailKeep = Math.min(Math.max(0, room), askedTail ?? (last + 1 < words.length || room >= pace.limit ? pace.keep : room));
    gaps.push({ before: -1, after: last, len: Math.max(0, room), keep: tailKeep, strike: last + 1 < words.length });
    const close = last + 1 === words.length && tailKeep >= room ? total : frame(words[last].e + tailKeep);
    if (close > open) ranges.push({ a: open, b: close });
  }

  let at = 0;
  const placed = ranges.map((r) => {
    const out = { s: r.a / fps, e: r.b / fps, a: r.a, b: r.b, at: at / fps };
    at += r.b - r.a;
    return out;
  });
  const map = mapper(placed);
  for (const join of joins) join.at = map(join.to);
  const landed = [];
  for (const i of kept) { const s = map(words[i].s), e = map(words[i].e); landed.push({ i, t: words[i].t, s, e: Math.max(e, s + 0.02) }); }
  return { ranges: placed, joins, gaps, words: landed, seconds: at / fps, frames: at, fps, source: duration };
}

/** Source time to cut time. A time that was taken out lands on the join. */
export function mapper(ranges) {
  return (t) => {
    let lo = 0, hi = ranges.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (ranges[m].e <= t) lo = m + 1; else hi = m; }
    const r = ranges[lo];
    if (!r) { const z = ranges[ranges.length - 1]; return z ? z.at + z.e - z.s : 0; }
    return r.at + Math.max(0, t - r.s);
  };
}

/** Cut time back to source time. */
export function unmapper(ranges) {
  return (t) => {
    for (const r of ranges) if (t < r.at + r.e - r.s) return r.s + Math.max(0, t - r.at);
    const z = ranges[ranges.length - 1];
    return z ? z.e : 0;
  };
}

const ENDS = /[.!?…。！？।؟]["'”’)\]」』】]*$/u;

/** The words as sentences: a full stop, a long pause, or 40 words. */
export function sentences(words) {
  const out = [];
  let a = 0;
  for (let i = 0; i < words.length; i++) {
    const next = words[i + 1];
    if (!next || ENDS.test(words[i].t) || next.s - words[i].e >= SENTENCE_GAP || i - a >= 39 || !words[i].t) {
      out.push({ n: out.length + 1, a, b: i, s: words[a].s, e: words[i].e, text: words.slice(a, i + 1).map((w) => w.t).join(' ').trim() });
      a = i + 1;
    }
  }
  return out;
}

const FILLERS = {
  en: ['um', 'uh', 'erm', 'hmm', 'mm', 'mhm', 'er', 'ah'],
  es: ['eh', 'mmm'],
  de: ['äh', 'ähm', 'hm'],
  fr: ['euh', 'hein'],
  pt: ['hum'],
  it: ['ehm'],
  nl: ['eh', 'ehm', 'uh', 'uhm', 'hm'],
  pl: ['yyy', 'yy', 'eee', 'ee', 'em', 'emm', 'hmm'],
  tr: ['ıı', 'ııı', 'ee', 'eee', 'hmm'],
  ru: ['э', 'ээ', 'эм', 'эмм', 'мм', 'хм'],
  ko: ['음', '으음', '음음', '어', '어어', '에', '흠'],
};
export const plain = (t) => String(t ?? '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}']/gu, '');

/** Which words are fillers. A language with no list has none, rather than losing real words to the English one. */
export function fillers(words, language = 'en') {
  const list = new Set(FILLERS[String(language || 'en').slice(0, 2).toLowerCase()] ?? []);
  const out = [];
  words.forEach((w, i) => { if (w.t && w.e - w.s <= 1.5 && list.has(plain(w.t))) out.push(i); });
  return out;
}

const AGAIN = /\b(say (that|it|this) again|start (again|over)|try (that|it|this) again|one more time|take (two|three|it again)|do (that|it) again|let me redo|scratch that)\b/i;

/**
 * Lines that were said twice: two sentences close together where nearly all of the shorter one is in the longer one, in
 * order, with at least three words in a row the same. The earlier take is the one to lose, with any "let me say that
 * again" between them.
 */
export function retakes(words, list = sentences(words), language = 'en') {
  const skip = new Set(fillers(words, language));
  const toks = list.map((s) => { const t = []; for (let i = s.a; i <= s.b; i++) if (!skip.has(i)) { const p = plain(words[i].t); if (p) t.push(p); } return t; });
  const out = [];
  for (let x = 0; x < list.length; x++) {
    for (let y = x + 1; y < Math.min(list.length, x + 5); y++) {
      if (list[y].s - list[x].e > 30) break;
      const A = toks[x], B = toks[y];
      const min = Math.min(A.length, B.length);
      if (min < 4) continue;
      let prev = new Array(B.length + 1).fill(0), run = new Array(B.length + 1).fill(0), best = 0;
      for (const a of A) {
        const cur = [0], r = [0];
        for (let j = 1; j <= B.length; j++) {
          const same = a === B[j - 1];
          cur[j] = same ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
          r[j] = same ? run[j - 1] + 1 : 0;
          if (r[j] > best) best = r[j];
        }
        prev = cur; run = r;
      }
      const score = prev[B.length] / min;
      if (score < 0.75 || best < 3) continue;
      const lose = [x];
      for (let k = x + 1; k < y; k++) if (AGAIN.test(list[k].text)) lose.push(k);
      out.push({ first: x, second: y, score, lose });
      break;
    }
  }
  return out;
}

/** Joins cut into sound: the loudest 10 ms within 30 ms of the cut on either side, against the speech threshold. */
export function tightJoins(joins, levels) {
  if (!levels?.db?.length) return [];
  const { step, db, threshold } = levels;
  const peak = (t) => { let m = -90; for (let i = Math.floor((t - 0.03) / step); i <= Math.floor((t + 0.03) / step); i++) if (db[i] > m) m = db[i]; return m; };
  return joins.filter((j) => Math.max(peak(j.from), peak(j.to)) > threshold + HOT_MARGIN_DB);
}

/**
 * Caption lines in cut time. `chars` is one line's length; a cue is at most two lines. Each sentence is shared out over
 * the fewest cues that hold it, about evenly and at a comma where one is near, so no word is left on its own.
 */
export function cues(compiled, { chars = 24, lines = 2, seconds = 4 } = {}) {
  const out = [];
  const share = (group) => {
    const size = (list) => list.reduce((n, w) => n + w.t.length + 1, -1);
    const room = chars * lines;
    let left = group;
    while (left.length > 0) {
      const all = size(left);
      const parts = Math.max(1, Math.ceil(all / room), Math.ceil((left[left.length - 1].e - left[0].s) / seconds));
      let end = left.length, best = Infinity;
      if (parts > 1) {
        let n = -1;
        for (let i = 1; i < left.length; i++) {
          n += left[i - 1].t.length + 1;
          if (i > 1 && n > room) break;
          const off = Math.abs(n - all / parts) - (/[,;:،、]$/u.test(left[i - 1].t) ? room * 0.3 : 0);
          if (off < best) { best = off; end = i; }
        }
      }
      out.push({ s: left[0].s, e: left[end - 1].e, words: left.slice(0, end) });
      left = left.slice(end);
    }
  };
  let group = [];
  for (const w of compiled.words) {
    const last = group[group.length - 1];
    if (last && (!w.t || w.s - last.e > 0.7 || ENDS.test(last.t))) { share(group); group = []; }
    if (w.t) group.push(w);
  }
  share(group);
  // a cue stays up until the next one when that is close, so it never blinks
  for (let i = 0; i < out.length; i++) {
    const next = out[i + 1]?.s ?? compiled.seconds;
    out[i].e = next - out[i].e < 0.5 ? next : Math.min(next, out[i].e + 0.35);
  }
  return out;
}

/** How captions are set in a platform's frame: size in pixels, letters per line, and the margins that clear the app's own buttons. */
export function captionStyle(p) {
  const tall = p.h > p.w, square = p.h === p.w;
  const size = Math.round(tall ? p.w * 0.074 : square ? p.h * 0.056 : p.h * 0.056);
  const left = Math.round(p.w * p.safe.left), right = Math.round(p.w * p.safe.right);
  return { size, left, right, bottom: Math.round(p.h * (tall ? p.safe.bottom + 0.02 : p.safe.bottom + 0.03)), chars: Math.max(8, Math.min(42, Math.floor((p.w - left - right) / (size * 0.55)))) };
}

/** Breaks a cue's words into lines of about `chars`, as evenly as it can. */
export function breakLines(words, chars = 24) {
  const all = words.reduce((n, w) => n + w.t.length + 1, -1);
  if (all <= chars || words.length < 2) return [words];
  let best = 1, off = Infinity, left = 0;
  for (let i = 1; i < words.length; i++) {
    left += words[i - 1].t.length + 1;
    const diff = Math.abs(all - 2 * left);
    if (diff < off) { off = diff; best = i; }
  }
  return [words.slice(0, best), words.slice(best)];
}

/** The crop of a `w` by `h` source for an aspect such as 9:16, in source pixels, even numbers, `x` from left (0) to right (1). */
export function cropBox(w, h, pw, ph, x = 0.5, y = 0.5, zoom = 1) {
  const even = (n) => Math.max(2, 2 * Math.floor(n / 2 + 1e-9));
  const target = pw / ph;
  const same = Math.abs(w / h - target) < 0.01, z = Math.min(ZOOM_MAX, Math.max(1, zoom));
  const cw = even((same || w / h <= target ? w : h * target) / z), ch = even((same || w / h >= target ? h : w / target) / z);
  return { x: 2 * Math.floor(((w - cw) * x) / 2 + 1e-9), y: 2 * Math.floor(((h - ch) * y) / 2 + 1e-9), w: cw, h: ch };
}
/** The part of the picture a cut keeps: the window the person set when it is cropped, all of it otherwise. */
export const keptBox = (w, h, pw, ph, frame) => (frame.fit === 'crop' ? cropBox(w, h, pw, ph, frame.x, frame.y, frame.zoom) : cropBox(w, h, pw, ph));

const FITS = { crop: 'Cropped', blur: 'Blurred sides', pad: 'Black bars' };
/** What each page puts into the file, in a few words. `platform` is null for sound only. */
export function partsOf(cut, compiled, platform) {
  const out = cut.strikes.length;
  const captions = cut.captions === 'none' || !compiled.words.some((w) => w.t) ? 'no captions' : `${cut.captions === 'clean' ? 'clean' : 'word-by-word'} captions`;
  return {
    script: `${out === 0 ? 'Nothing struck' : `${out} ${out === 1 ? 'strike' : 'strikes'}`}, ${cut.pacing === 'leave' ? 'pauses as they are' : `${cut.pacing} pauses`}`,
    frame: platform && platform.w ? `${FITS[cut.frame.fit]}${cut.frame.fit === 'crop' && (cut.frame.zoom ?? 1) > 1.005 ? ` at ${Math.round(cut.frame.zoom * 100)}%` : ''}, ${captions}` : null,
    sound: cut.voice === 'off' ? 'No clean-up, loudness set' : `${cut.voice[0].toUpperCase()}${cut.voice.slice(1)} clean-up, loudness set`,
  };
}

/** A fingerprint of everything that changes the exported file, so an export can say the cut has moved on. */
export function fingerprint(compiled, cut) {
  const text = JSON.stringify([compiled.ranges.map((r) => [r.a, r.b]), compiled.fps, cut.frame, cut.punch, cut.captions, cut.voice, cut.captions === 'none' ? 0 : compiled.words.map((w) => w.t)]);
  let h = 0x811c9dc5, g = 5381;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0; g = (Math.imul(g, 33) ^ text.charCodeAt(i)) >>> 0; }
  return h.toString(16).padStart(8, '0') + g.toString(16).padStart(8, '0');
}

/** 74.96 as "1:14.9": minutes, seconds, tenths, never rounded up past what the clip has. */
export function clock(seconds, tenths = true) {
  const t = Math.max(0, Number.isFinite(seconds) ? seconds : 0) + 1e-6;
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60);
  const end = `${String(s).padStart(2, '0')}${tenths ? `.${Math.floor((t * 10) % 10)}` : ''}`;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${end}` : `${m}:${end}`;
}

/** "3, 5-7" as [3,5,6,7], inside 1..max; throws on anything else. */
export function numbers(text, max) {
  const out = new Set();
  for (const part of String(text ?? '').split(/[,\s]+/).filter(Boolean)) {
    const m = /^(\d+)(?:[-–](\d+))?$/.exec(part);
    if (!m) throw new Error(`"${part}" isn't a number or a range such as 5-7.`);
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    if (a < 1 || b > max || a > b) throw new Error(`"${part}" is outside 1 to ${max}.`);
    for (let i = a; i <= b; i++) out.add(i);
  }
  return [...out].sort((a, b) => a - b);
}
