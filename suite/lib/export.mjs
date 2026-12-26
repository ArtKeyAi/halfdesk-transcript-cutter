// One cut, made into one platform's file, then measured. The order is the skill's: colour, cut, frame, captions, sound,
// loudness, encode, and a check of what was really written.
import { mkdtempSync, rmSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ffmpeg, hasFilter, probe } from './ff.mjs';
import { cutSound, finishSound, loudness } from './sound.mjs';
import { breakLines, captionStyle, clock, compile, cues, keptBox, LIMITS_AS_OF, PLATFORMS } from '../dashboard/lib/cut.mjs';

const stamp = (t) => { const c = Math.max(0, Math.round(t * 100)); return `${Math.floor(c / 360000)}:${String(Math.floor(c / 6000) % 60).padStart(2, '0')}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
// a word is text, never a command: braces and backslashes would be read as ASS tags
const safe = (t) => t.replace(/\\/g, '/').replace(/\{/g, '(').replace(/\}/g, ')').replace(/[\r\n]+/g, ' ');

/** The captions as an ASS file, drawn inside the part of the frame the app leaves free. */
export function assFile(compiled, platform, style) {
  const look = captionStyle(platform);
  const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: ${platform.w}\nPlayResY: ${platform.h}\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Line,Arial,${look.size},&H00FFFFFF,&H00FFFFFF,&H00141414,&H80000000,1,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(look.size * 0.06))},0,2,${look.left},${look.right},${look.bottom},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
  const out = [];
  for (const cue of cues(compiled, { chars: look.chars })) {
    const lines = breakLines(cue.words, look.chars);
    const longest = Math.max(...lines.map((l) => l.reduce((n, w) => n + w.t.length + 1, -1)));
    const size = longest > look.chars ? `{\\fs${Math.max(16, Math.floor((look.size * look.chars) / longest))}}` : '';
    if (style === 'clean') { out.push(`Dialogue: 0,${stamp(cue.s)},${stamp(cue.e)},Line,,0,0,0,,${size}${lines.map((l) => l.map((w) => safe(w.t)).join(' ')).join('\\N')}`); continue; }
    // word by word: the whole line is there from the start, and each word turns full white as it is said
    cue.words.forEach((word, k) => {
      const s = k === 0 ? cue.s : word.s, e = cue.words[k + 1]?.s ?? cue.e;
      if (stamp(e) === stamp(s)) return;
      let n = 0;
      const text = lines.map((l) => l.map((w) => { const said = n++ <= k; return `{\\1a&H${said ? '00' : '78'}&}${safe(w.t)}`; }).join(' ')).join('\\N');
      out.push(`Dialogue: 0,${stamp(s)},${stamp(e)},Line,,0,0,0,,${size}${text}`);
    });
  }
  return `${head}${out.join('\n')}\n`;
}

const srtTime = (t) => { const ms = Math.max(0, Math.round(t * 1000)); return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
export const srtFile = (compiled, chars = 42) => cues(compiled, { chars, seconds: 6 }).map((c, i) => `${i + 1}\n${srtTime(c.s)} --> ${srtTime(c.e)}\n${breakLines(c.words, chars).map((l) => l.map((w) => w.t).join(' ')).join('\n')}\n`).join('\n');

/** An edit decision list (CMX 3600), which Premiere, Resolve and Avid open: the same cuts, against the original file. */
export function edlFile(compiled, title, file) {
  const base = Math.max(1, Math.round(compiled.fps));
  const tc = (frames) => { const s = Math.floor(frames / base); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60, frames % base].map((n) => String(n).padStart(2, '0')).join(':'); };
  let at = 0;
  const lines = compiled.ranges.map((r, i) => {
    const n = r.b - r.a;
    const line = `${String(i + 1).padStart(3, '0')}  AX       B     C        ${tc(r.a)} ${tc(r.b)} ${tc(at)} ${tc(at + n)}\n* FROM CLIP NAME: ${file}`;
    at += n;
    return line;
  });
  return `TITLE: ${title.replace(/[^\x20-\x7e]/g, ' ').slice(0, 70)}\nFCM: NON-DROP FRAME\n\n${lines.join('\n')}\n`;
}

/** The picture's filters: steady frames, only the kept ones, the platform's frame, then the captions on top. */
export function pictureFilter({ compiled, platform, cut, info, captions, rate }) {
  const keep = compiled.ranges.map((r) => `between(n,${r.a},${r.b - 1})`).join('+');
  const chain = [`fps=${rate}:start_time=0`, `select='${keep}'`, `setpts=N/(${rate})/TB`];
  if (!info.video.square) chain.push('scale=iw*sar:ih,setsar=1');
  if (info.video.hdr && hasFilter('zscale') && hasFilter('tonemap')) chain.push('zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p');
  const { w, h } = platform;
  const same = Math.abs(info.video.w / info.video.h - w / h) < 0.01;
  let graph;
  if (cut.frame.fit === 'crop' || same) {
    const box = keptBox(info.video.w, info.video.h, w, h, cut.frame);
    graph = `[0:v:0]${chain.join(',')},crop=${box.w}:${box.h}:${box.x}:${box.y},scale=${w}:${h}:flags=lanczos,setsar=1[f]`;
  } else {
    const back = cut.frame.fit === 'blur' ? `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=28,eq=brightness=-0.12` : `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},drawbox=c=black:t=fill`;
    graph = `[0:v:0]${chain.join(',')},split[a][b];[a]${back}[back];[b]scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos[front];[back][front]overlay=(W-w)/2:(H-h)/2,setsar=1[f]`;
  }
  // every other piece a touch closer, so a cut on the same shot reads as a second camera
  if (cut.punch && compiled.ranges.length > 1) {
    let at = 0;
    const odd = [];
    compiled.ranges.forEach((r, i) => { const n = r.b - r.a; if (i % 2) odd.push(`between(n,${at},${at + n - 1})`); at += n; });
    graph += `;[f]split[wide][near];[near]crop=trunc(iw/1.12/2)*2:trunc(ih/1.12/2)*2:(iw-ow)/2:(ih-oh)*0.35,scale=${w}:${h}:flags=lanczos,setsar=1[close];[wide][close]overlay=0:0:enable='${odd.join('+')}'[f2]`;
  } else graph += ';[f]null[f2]';
  return `${graph};[f2]${captions ? 'ass=captions.ass,' : ''}format=yuv420p[v]`;
}

const pass = (name, ok, value, want, hard = true) => ({ name, result: ok ? 'pass' : hard ? 'fail' : 'warn', value, want });
const TP_ROOM = 0.1; // two passes on the same file differ by about this much

/** Reads the finished file back and holds it against the platform's row. Limits on length and size are advice: they change. */
export async function checkFile(path, key, expected) {
  const p = PLATFORMS[key];
  const info = probe(path);
  const rows = [];
  const meter = info.audio ? await loudness(path) : { lufs: null, tp: null };
  if (p.w) {
    rows.push(pass('Frame', info.video?.w === p.w && info.video?.h === p.h, `${info.video?.w}×${info.video?.h}`, `${p.w}×${p.h}`));
    rows.push(pass('Codec', info.video?.codec === 'h264' && info.video?.pixel === 'yuv420p', `${info.video?.codec} ${info.video?.pixel}`, 'h264 yuv420p'));
    rows.push(pass('Frame rate', info.video.fps <= 60.01 && (!p.fps || Math.abs(info.video.fps - p.fps) < 0.02), `${Math.round(info.video.fps * 100) / 100} fps`, p.fps ? `${p.fps} fps` : 'up to 60 fps'));
  }
  if (expected.seconds) rows.push(pass('Running time', Math.abs(info.seconds - expected.seconds) <= 0.12, clock(info.seconds), `${clock(expected.seconds)}, as cut`));
  if (p.max) rows.push(pass('Length limit', info.seconds <= p.max, clock(info.seconds), `under ${clock(p.max, false)}`, false));
  if (p.bytes) rows.push(pass('Size limit', info.bytes <= p.bytes, `${(info.bytes / 1048576).toFixed(1)} MB`, `under ${Math.round(p.bytes / 1048576).toLocaleString('en-US')} MB`, false));
  if (!info.audio) rows.push(pass('Sound', expected.silent === true, 'none', expected.silent ? 'none in the footage' : 'a sound track', !expected.silent));
  else if (expected.left) rows.push(pass('Loudness', true, meter.lufs === null ? 'silent' : `${meter.lufs.toFixed(1)} LUFS`, 'quiet room sound, left as it was'));
  else rows.push(pass('Loudness', meter.lufs !== null && Math.abs(meter.lufs - p.lufs) <= p.tol, meter.lufs === null ? 'silent' : `${meter.lufs.toFixed(1)} LUFS`, `${p.lufs} LUFS, within ${p.tol}`));
  if (info.audio) rows.push(pass('True peak', meter.tp === null || meter.tp <= -1 + TP_ROOM, meter.tp === null ? 'silent' : `${meter.tp.toFixed(1)} dBTP`, 'under -1 dBTP'));
  if (p.w) {
    const log = await ffmpeg(['-i', path, '-an', '-vf', 'scale=320:-2,blackdetect=d=0.5:pix_th=0.05', '-f', 'null', '-'], { log: true });
    const black = [...log.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].reduce((n, m) => n + Number(m[2]) - Number(m[1]), 0);
    rows.push(pass('Black picture', black < 0.5, black < 0.5 ? 'none' : `${black.toFixed(1)} s`, 'none', false));
  }
  return { rows, info, meter, limitsAsOf: LIMITS_AS_OF };
}

/** Makes the file. `out` is a path without its extension that this run has already claimed. */
export async function makeExport({ clip, cut, platform: key, out, say = () => {}, quick = false }) {
  const platform = PLATFORMS[key];
  if (!platform) throw new Error(`There's no platform called "${key}". Use one of: ${Object.keys(PLATFORMS).join(', ')}.`);
  const info = probe(clip.source);
  if (platform.w && !info.video) throw new Error(`"${clip.row.title}" has no picture. Export it as a podcast instead.`);
  if (!platform.w && !info.audio) throw new Error(`"${clip.row.title}" has no sound, so there is nothing to export as a podcast.`);
  const fps = platform.fps ?? (info.video ? clip.fps : 30);
  const rate = Math.abs(fps - 29.97) < 0.005 ? '30000/1001' : Math.abs(fps - 23.976) < 0.005 ? '24000/1001' : Math.abs(fps - 59.94) < 0.005 ? '60000/1001' : String(fps);
  const exact = rate.includes('/') ? Number(rate.split('/')[0]) / 1001 : fps;
  const compiled = compile(clip.words, cut, Math.min(clip.seconds, info.seconds), exact);
  if (compiled.frames < 3) throw new Error('Nothing is left in this cut. Bring a sentence back first.');
  const dir = mkdtempSync(join(tmpdir(), 'clip-export-'));
  try {
    const ext = platform.w ? 'mp4' : 'm4a';
    const part = `${out}.part.${ext}`, file = `${out}.${ext}`;
    const captions = platform.w > 0 && cut.captions !== 'none' && compiled.words.some((w) => w.t);
    if (captions) writeFileSync(join(dir, 'captions.ass'), assFile(compiled, platform, cut.captions));
    let sound = null, picture = null;
    if (platform.w) {
      say('Cutting the picture');
      picture = join(dir, 'picture.mp4');
      const graph = pictureFilter({ compiled, platform, cut, info, captions, rate });
      const encode = ffmpeg(['-i', clip.source, '-filter_complex', graph, '-map', '[v]', '-an', '-frames:v', String(compiled.frames), '-r', rate, '-c:v', 'libx264', '-preset', quick ? 'veryfast' : 'medium', '-crf', String(platform.crf), '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-g', String(Math.round(exact * 2)), picture], { cwd: dir });
      if (info.audio) [, sound] = await Promise.all([encode, cutSound(clip.source, compiled, dir)]);
      else await encode;
    } else sound = await cutSound(clip.source, compiled, dir);
    let done = null, check = null;
    let ceiling = -1.5;
    for (let round = 0; round < 3; round++) {
      if (sound) { say(round ? 'Lowering the peaks a little' : 'Finishing the sound'); done = await finishSound(sound, dir, { voice: cut.voice, lufs: platform.lufs, ceiling }); }
      await ffmpeg([...(picture ? ['-i', picture] : []), ...(done ? ['-i', done.path] : []), ...(picture ? ['-map', '0:v:0', '-c:v', 'copy'] : []), ...(done ? ['-map', `${picture ? 1 : 0}:a:0`, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000'] : []), '-t', compiled.seconds.toFixed(6), '-map_metadata', '-1', '-movflags', '+faststart', part]);
      say('Checking the file');
      check = await checkFile(part, key, { seconds: compiled.seconds, silent: !info.audio, left: done?.left });
      const over = check.meter.tp !== null ? check.meter.tp - (-1 + TP_ROOM) : 0;
      if (!done || done.left || over <= 0) break;
      ceiling -= over + 0.3; // the encoder added peaks of its own: ask for that much less and go again
    }
    renameSync(part, file);
    if (platform.w) {
      const every = compiled.seconds / 6;
      await ffmpeg(['-i', file, '-an', '-vf', `fps=1/${every.toFixed(4)}:start_time=0:round=up,scale=-2:${platform.h > platform.w ? 480 : 270},tpad=stop_mode=clone:stop=6,tile=6x1`, '-frames:v', '1', '-q:v', '4', `${out}.jpg`]);
    }
    writeFileSync(`${out}.srt`, srtFile(compiled));
    return { file, seconds: check.info.seconds, bytes: statSync(file).size, check, compiled, sound: done, captions };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
