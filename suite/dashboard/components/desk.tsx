// The clip and the cut that are open, shared by every page: read from the suite's files, changed here, saved a moment later.
import { upsertRecord, useCollection, useFiles, useJsonFile, useParameters, useRuns, writeJsonFile, type RecordRow } from '@halfdesk/dashboard';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { compile, fillers, PLATFORMS, readCut, retakes, sentences, struck, tightJoins, type Compiled, type Cut, type Join, type Levels, type Platform, type Retake, type Sentence, type Strike, type Word } from '../lib/cut.mjs';

export interface Clip { slug: string; title: string; seconds: number; width: number; height: number; fps: number; speech: boolean; sample: boolean; transcript: string; status: string; notes: string; row: RecordRow }
export const text = (row: RecordRow, field: string) => { const v = row.fields[field]; return v === null || v === undefined ? '' : String(v); };
export const num = (row: RecordRow, field: string) => { const v = row.fields[field]; return typeof v === 'number' && Number.isFinite(v) ? v : null; };
/** A folder name the suite makes: anything else is never put in a path. */
export const isSlug = (s: string) => /^[a-z0-9][a-z0-9-]{0,48}$/.test(s);
export const toClip = (row: RecordRow): Clip => ({
  slug: text(row, 'slug') || row.id, title: text(row, 'title') || row.id, seconds: Math.max(0, num(row, 'seconds') ?? 0), width: Math.max(0, num(row, 'width') ?? 0), height: Math.max(0, num(row, 'height') ?? 0),
  fps: Math.min(240, Math.max(1, num(row, 'fps') ?? 30)), speech: row.fields.speech === true, sample: row.fields.sample === true, transcript: text(row, 'transcript'), status: text(row, 'status'), notes: text(row, 'notes'), row,
});

interface WordsDoc { words: Word[]; language: string | null; source: string | null }
interface Desk {
  loading: boolean;
  error: string | null;
  clips: Clip[];
  clip: Clip | null;
  cuts: RecordRow[];
  cutName: string;
  open: (slug: string, cut?: string) => void;
  words: Word[];
  language: string;
  source: string | null;
  levels: Levels | undefined;
  missing: boolean;
  ready: boolean;
  cut: Cut;
  change: (next: Cut) => void;
  /** The same, for something that reads the file next: it resolves once the cut is on disk. */
  apply: (next: Cut) => Promise<void>;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  saveWords: (words: Word[]) => Promise<void>;
  platformKey: string;
  platform: Platform;
  setPlatform: (key: string) => void;
  compiled: Compiled;
  list: Sentence[];
  under: Array<Strike | null>;
  twice: Retake[];
  fillersLeft: number[];
  tight: Join[];
  problem: string | null;
  reread: () => void;
}

const Context = createContext<Desk | null>(null);
export function useDesk(): Desk {
  const desk = useContext(Context);
  if (!desk) throw new Error('useDesk outside DeskProvider');
  return desk;
}
const NONE: Word[] = [];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The runs that have ended, as a value that changes when another one does. */
export function useEnded(): string {
  return (useRuns({ limit: 20 }).data ?? []).filter((r) => r.status === 'completed' || r.status === 'failed').map((r) => r.id).join();
}

export function DeskProvider({ children }: { children: ReactNode }) {
  const rows = useCollection('clips', { limit: 1000 });
  // the clip that was open last time, when there was one
  const saved = useFiles('data/desk.json').data;
  const kept = useJsonFile<{ clip?: string; cut?: string }>(saved?.length ? 'data/desk.json' : null);
  const preferred = useParameters().data?.values.platform;
  const [picked, setPicked] = useState<{ clip: string; cut: string } | null>(null);
  const clips = useMemo(() => (rows.data ?? []).map(toClip), [rows.data]);
  const wanted = picked ?? (kept.data?.clip ? { clip: kept.data.clip, cut: kept.data.cut || 'main' } : null);
  const clip = clips.find((c) => c.slug === wanted?.clip) ?? clips.find((c) => c.speech && isSlug(c.slug)) ?? clips[0] ?? null;
  const slug = clip && isSlug(clip.slug) ? clip.slug : null;
  const cuts = useCollection('cuts', { where: { clip: slug ?? '-' }, limit: 200 }).data ?? [];
  const names = cuts.map((c) => text(c, 'name'));
  const cutName = wanted && wanted.clip === clip?.slug && (names.includes(wanted.cut) || names.length === 0) ? wanted.cut : names.includes('main') || names.length === 0 ? 'main' : (names[0] ?? 'main');
  const cutFile = slug && isSlug(cutName) ? `clips/${slug}/cuts/${cutName}.json` : null;

  const words = useJsonFile<WordsDoc>(slug ? `clips/${slug}/words.json` : null);
  const levels = useJsonFile<Levels>(slug ? `clips/${slug}/levels.json` : null);
  const disk = useJsonFile<unknown>(cutFile);

  // the app says when a file changes; reading again when a run ends covers a host that doesn't
  const ended = useEnded();
  const { refresh: a } = words, { refresh: b } = disk;
  const again = useCallback(() => { a(); b(); }, [a, b]);
  const reread = useRef(again);
  reread.current = again;
  useEffect(() => { if (ended) reread.current(); }, [ended]);

  // What's on screen is `held`; it follows the file unless a change of ours is still on its way there.
  const [held, setHeld] = useState<{ file: string | null; cut: Cut; back: Cut[]; ahead: Cut[] }>({ file: null, cut: readCut(null), back: [], ahead: [] });
  const [problem, setProblem] = useState<string | null>(null);
  const saving = useRef<{ file: string; timer: number } | null>(null);
  useEffect(() => {
    if (!cutFile || disk.data === undefined || saving.current?.file === cutFile) return;
    const next = readCut(disk.data);
    setHeld((h) => (h.file !== cutFile ? { file: cutFile, cut: next, back: [], ahead: [] } : same(h.cut, next) ? h : { file: cutFile, cut: next, back: [...h.back, h.cut].slice(-100), ahead: [] }));
  }, [cutFile, disk.data]);
  const wordList = words.data?.words ?? NONE;
  const seconds = clip?.seconds ?? 0;
  const write = useCallback(async (file: string, cut: Cut) => {
    const [, s, , name] = file.replace('.json', '').split('/');
    await Promise.all([writeJsonFile({ path: file, data: cut }), upsertRecord({ collection: 'cuts', id: `${s}/${name}`, fields: { cut: `${s}/${name}`, clip: s ?? '', name: name ?? '', seconds: Math.round(compile(wordList, cut, seconds, 30).seconds * 10) / 10 } })]);
  }, [wordList, seconds]);
  const save = useCallback((file: string, cut: Cut) => {
    if (saving.current?.file === file) window.clearTimeout(saving.current.timer); // a change to another cut is still on its way: let it land
    const timer = window.setTimeout(() => {
      void write(file, cut)
        .then(() => setProblem(null), (e: unknown) => setProblem(`This change isn't saved yet: ${e instanceof Error ? e.message : String(e)}`))
        .finally(() => window.setTimeout(() => { if (saving.current?.timer === timer) saving.current = null; }, 150));
    }, 300);
    saving.current = { file, timer };
  }, [write]);
  const change = useCallback((next: Cut) => { if (!cutFile || !slug) return;
    setPicked((now) => now ?? { clip: slug, cut: cutName }); // from the first change on, new footage doesn't take the page
    setHeld((h) => { if (same(h.cut, next)) return h; return { file: cutFile, cut: next, back: [...h.back, h.cut].slice(-100), ahead: [] }; }); save(cutFile, next); }, [cutFile, save, slug, cutName]);
  const apply = useCallback(async (next: Cut) => { if (!cutFile) return; change(next); if (saving.current?.file === cutFile) { window.clearTimeout(saving.current.timer); saving.current = null; } await write(cutFile, next); }, [change, cutFile, write]);
  const undo = useCallback(() => { const last = held.back[held.back.length - 1]; if (!last || !held.file) return; setHeld({ file: held.file, cut: last, back: held.back.slice(0, -1), ahead: [held.cut, ...held.ahead] }); save(held.file, last); }, [held, save]);
  const redo = useCallback(() => { const next = held.ahead[0]; if (!next || !held.file) return; setHeld({ file: held.file, cut: next, back: [...held.back, held.cut], ahead: held.ahead.slice(1) }); save(held.file, next); }, [held, save]);
  const saveWords = useCallback(async (next: Word[]) => { if (slug && words.data) await writeJsonFile({ path: `clips/${slug}/words.json`, data: { ...words.data, words: next } }); }, [slug, words.data]);
  const open = useCallback((s: string, name = 'main') => { setPicked({ clip: s, cut: name }); void writeJsonFile({ path: 'data/desk.json', data: { clip: s, cut: name } }).catch(() => {}); }, []);

  const [chosen, setPlatform] = useState<string | null>(null);
  const audioOnly = clip !== null && clip.width === 0;
  const fallback = typeof preferred === 'string' && PLATFORMS[preferred.toLowerCase()] ? preferred.toLowerCase() : 'reels';
  const platformKey = audioOnly ? 'podcast' : chosen && PLATFORMS[chosen] ? chosen : fallback;
  const platform = PLATFORMS[platformKey] as Platform;

  const cut = held.file === cutFile ? held.cut : readCut(null);
  const language = words.data?.language ?? 'en';
  const list = useMemo(() => sentences(wordList), [wordList]);
  const compiled = useMemo(() => compile(wordList, cut, seconds, platform.fps ?? (clip?.width ? clip.fps : 30)), [wordList, cut, seconds, platform, clip?.fps, clip?.width]);
  const under = useMemo(() => struck(wordList, cut.strikes), [wordList, cut.strikes]);
  const twiceAll = useMemo(() => retakes(wordList, list, language), [wordList, list, language]);
  const fillersAll = useMemo(() => fillers(wordList, language), [wordList, language]);
  const twice = useMemo(() => { const gone = (s: Sentence | undefined) => { if (!s) return true; for (let i = s.a; i <= s.b; i++) if (!under[i]) return false; return true; }; return twiceAll.filter((r) => !gone(list[r.first]) && !gone(list[r.second])); }, [twiceAll, under, list]);
  const fillersLeft = useMemo(() => fillersAll.filter((i) => !under[i]), [fillersAll, under]);
  const tight = useMemo(() => tightJoins(compiled.joins, levels.data), [compiled.joins, levels.data]);

  const value: Desk = {
    loading: rows.loading && !rows.data, error: rows.error, clips, clip, cuts, cutName, open, words: wordList, language, source: words.data?.source ?? null, levels: levels.data,
    missing: Boolean(clip) && (!slug || Boolean(words.error) || Boolean(disk.error)), ready: Boolean(words.data) && held.file === cutFile && held.file !== null,
    cut, change, apply, undo, redo, canUndo: held.back.length > 0, canRedo: held.ahead.length > 0, saveWords, platformKey, platform, setPlatform, compiled, list, under, twice, fillersLeft, tight, problem, reread: again,
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
