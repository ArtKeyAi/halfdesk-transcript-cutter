export interface Word { t: string; s: number; e: number }
export interface Strike { s: number; e: number; by: 'you' | 'agent'; why?: string }
export type Pacing = 'natural' | 'snappy' | 'leave';
export type Fit = 'crop' | 'pad' | 'blur';
export type Captions = 'word by word' | 'clean' | 'none';
export type Voice = 'off' | 'light' | 'medium' | 'strong';
export interface Framing { fit: Fit; x: number; y?: number; zoom?: number }
export interface Cut { v: 1; strikes: Strike[]; kept: Array<{ s: number; e: number }>; gaps: Record<string, number>; pacing: Pacing; frame: Framing; punch: boolean; captions: Captions; voice: Voice }
export interface Range { s: number; e: number; a: number; b: number; at: number }
export interface Join { after: number; before: number; from: number; to: number; removed: number; kind: 'strike' | 'pause'; at: number }
export interface Gap { before: number; after: number; len: number; keep: number; strike: boolean }
export interface Landed { i: number; t: string; s: number; e: number }
export interface Compiled { ranges: Range[]; joins: Join[]; gaps: Gap[]; words: Landed[]; seconds: number; frames: number; fps: number; source: number }
export interface Sentence { n: number; a: number; b: number; s: number; e: number; text: string }
export interface Retake { first: number; second: number; score: number; lose: number[] }
export interface Levels { step: number; threshold: number; floor?: number; loud?: number; db: number[] }
export interface Platform { title: string; short: string; w: number; h: number; aspect: string; fps: number | null; max: number | null; lufs: number; tol: number; safe: { top: number; bottom: number; left: number; right: number }; crf: number; bytes: number | null }
export const PACING: Record<Pacing, { limit: number; keep: number }>;
export const PAUSE_SHOWN: number;
export const SENTENCE_GAP: number;
export const HOT_MARGIN_DB: number;
export const PLATFORMS: Record<string, Platform>;
export const LIMITS_AS_OF: string;
export const MEDIA: string[];
export function cutTitle(cut: Readonly<Record<string, unknown>> | null | undefined): string;
export function wordsOffer(speech: boolean, points: number): 'silent' | 'speech' | 'unsure';
export function partFiles(paths: string[]): { footage: string[]; rest: string[] };
export function newCut(settings?: Partial<Pick<Cut, 'pacing' | 'captions' | 'voice'>>): Cut;
export function readCut(raw: unknown): Cut;
export function gapKey(word: Word | undefined): string;
export function struck(words: Word[], strikes: Array<{ s: number; e: number }>): Array<Strike | null>;
export function strikeWords(words: Word[], cut: Cut, from: number, to: number, by?: 'you' | 'agent', why?: string): Cut;
export function restoreWords(words: Word[], cut: Cut, from: number, to: number, by?: 'you' | 'agent'): Cut;
export function compile(words: Word[], cut: Cut, duration: number, fps?: number): Compiled;
export function mapper(ranges: Range[]): (t: number) => number;
export function unmapper(ranges: Range[]): (t: number) => number;
export function sentences(words: Word[]): Sentence[];
export function plain(t: string): string;
export function fillers(words: Word[], language?: string): number[];
export function retakes(words: Word[], list?: Sentence[], language?: string): Retake[];
export function tightJoins(joins: Join[], levels: Levels | undefined): Join[];
export function cues(compiled: Compiled, options?: { chars?: number; lines?: number; seconds?: number }): Array<{ s: number; e: number; words: Landed[] }>;
export function breakLines<T extends { t: string }>(words: T[], chars?: number): T[][];
export const ZOOM_MAX: number;
export function frameOf(frame: Framing): Framing;
export function keptBox(w: number, h: number, pw: number, ph: number, frame: Framing): { x: number; y: number; w: number; h: number };
export function partsOf(cut: Cut, compiled: Compiled, platform: Platform | null): { script: string; frame: string | null; sound: string };
export function cropBox(w: number, h: number, pw: number, ph: number, x?: number, y?: number, zoom?: number): { x: number; y: number; w: number; h: number };
export function fingerprint(compiled: Compiled, cut: Cut): string;
export function clock(seconds: number, tenths?: boolean): string;
export function numbers(text: string, max: number): number[];
export function captionStyle(p: Platform): { size: number; left: number; right: number; bottom: number; chars: number };
