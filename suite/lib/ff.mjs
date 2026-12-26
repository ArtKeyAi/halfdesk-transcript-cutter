// FFmpeg, found and run. Every call goes through here: arguments as a list (never a shell), a readable reason when it
// fails, and one clear message when it isn't installed.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const exe = process.platform === 'win32' ? '.exe' : '';
function places() {
  if (process.env.CLIP_TOOLS) return [process.env.CLIP_TOOLS]; // one folder and no other, for the tests
  const list = ['', '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/opt/local/bin', join(homedir(), 'bin'), join(homedir(), '.local/bin')];
  if (process.platform === 'win32') {
    const winget = join(homedir(), 'AppData/Local/Microsoft/WinGet');
    list.push(join(winget, 'Links'), 'C:/ffmpeg/bin', 'C:/ProgramData/chocolatey/bin', join(homedir(), 'scoop/shims'));
  }
  return list;
}
const found = {};
export function tool(name) {
  if (found[name] !== undefined) return found[name];
  for (const place of places()) {
    const path = place ? join(place, name + exe) : name;
    if (place && !existsSync(path)) continue;
    const test = spawnSync(path, ['-version'], { stdio: 'ignore', windowsHide: true });
    if (!test.error && test.status === 0) return (found[name] = path);
  }
  return (found[name] = null);
}
export const INSTALL = process.platform === 'darwin' ? 'brew install ffmpeg' : process.platform === 'win32' ? 'winget install Gyan.FFmpeg' : 'sudo apt install ffmpeg';
export function needFfmpeg() {
  if (!tool('ffmpeg') || !tool('ffprobe')) throw new Error(`FFmpeg isn't installed on this computer. Install it once (${INSTALL}), then try again.`);
}

/** Runs FFmpeg to the end. `onChunk` takes stdout as it comes; `log` returns stderr, where the measuring filters write. */
export function ffmpeg(args, { cwd, onChunk, log = false, input } = {}) {
  needFfmpeg();
  return new Promise((done, fail) => {
    const child = spawn(tool('ffmpeg'), ['-hide_banner', '-nostdin', '-y', ...(log ? ['-nostats'] : ['-v', 'error']), ...args], { cwd, windowsHide: true, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; if (err.length > 4e7) err = err.slice(-2e7); });
    child.stdout.on('data', (d) => onChunk?.(d));
    child.on('error', fail);
    child.on('close', (code) => {
      if (code === 0) return done(err);
      const reason = err.trim().split('\n').filter((l) => !/^\s*(frame|size)=/.test(l)).slice(-3).join(' ').slice(0, 400);
      fail(new Error(`FFmpeg couldn't do this: ${reason || `it ended with code ${code}`}`));
    });
  });
}

const rate = (text) => { const [a, b] = String(text ?? '').split('/').map(Number); return a > 0 && (b ?? 1) > 0 ? a / (b ?? 1) : 0; };
export function probe(path) {
  needFfmpeg();
  const run = spawnSync(tool('ffprobe'), ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', path], { encoding: 'utf8', maxBuffer: 1 << 26, windowsHide: true });
  let data = null;
  try { data = JSON.parse(run.stdout); } catch {}
  if (run.status !== 0 || !data?.streams?.length) throw new Error(`This file can't be read as video or sound: ${path.split(/[\\/]/).pop()}.`);
  const video = data.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const audio = data.streams.find((s) => s.codec_type === 'audio');
  const turned = Math.abs(Number(video?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? video?.tags?.rotate ?? 0)) % 180 === 90;
  const sar = /^(\d+):(\d+)$/.exec(video?.sample_aspect_ratio ?? '');
  const squash = sar && Number(sar[1]) > 0 && Number(sar[2]) > 0 ? Number(sar[1]) / Number(sar[2]) : 1;
  let w = video ? Math.round(video.width * squash) : 0, h = video?.height ?? 0;
  if (turned) [w, h] = [h, w];
  const r = rate(video?.r_frame_rate), avg = rate(video?.avg_frame_rate);
  return {
    seconds: Number(data.format?.duration ?? video?.duration ?? audio?.duration ?? 0) || 0,
    bytes: Number(data.format?.size ?? 0),
    video: video ? { codec: video.codec_name, w, h, fps: avg || r || 30, vfr: r > 0 && avg > 0 && Math.abs(r - avg) / avg > 0.01, pixel: video.pix_fmt, square: squash === 1, hdr: ['smpte2084', 'arib-std-b67'].includes(video.color_transfer), profile: video.profile } : null,
    audio: audio ? { codec: audio.codec_name, channels: audio.channels, rate: Number(audio.sample_rate) } : null,
  };
}

let filters = null;
export function hasFilter(name) {
  if (!filters) filters = new Set((spawnSync(tool('ffmpeg'), ['-hide_banner', '-filters'], { encoding: 'utf8', maxBuffer: 1 << 24, windowsHide: true }).stdout ?? '').split('\n').map((l) => l.trim().split(/\s+/)[1]));
  return filters.has(name);
}
let encoders = null;
export function hasEncoder(name) {
  if (!encoders) encoders = new Set((spawnSync(tool('ffmpeg'), ['-hide_banner', '-encoders'], { encoding: 'utf8', maxBuffer: 1 << 24, windowsHide: true }).stdout ?? '').split('\n').map((l) => l.trim().split(/\s+/)[1]));
  return encoders.has(name);
}
export const listDir = (path) => { try { return readdirSync(path); } catch { return []; } };
