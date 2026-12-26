// The actions themselves, run the way the app runs them, on short clips made here. What they write is measured again
// with ffmpeg and ffprobe directly, not with the suite's own code.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { makeBench, project } from './bench.mjs';

const ff = (...a) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...a], { encoding: 'utf8', maxBuffer: 1 << 28 }); assert.equal(r.status, 0, r.stderr.slice(-800)); return r.stderr; };
const probe = (f) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', '-count_frames', f]).toString());
const lufs = (f) => Number(/I:\s+(-?[\d.]+) LUFS/.exec(ff('-i', f, '-af', 'ebur128', '-f', 'null', '-').split('Summary:')[1])[1]);
/** Tones as speech: 1–2 s, 4–5 s, 6–7 s; the picture is black, white, black, white… one second each. */
const tones = (out, seconds = 8, extra = []) => ff('-f', 'lavfi', '-i', `color=black:s=640x360:r=30:d=${seconds},geq=lum='if(mod(floor(T),2),235,16)':cb=128:cr=128`, '-f', 'lavfi', '-i', `aevalsrc='0.2*sin(2*PI*300*t)*(between(t,1,2)+between(t,4,5)+between(t,6,7))+0.0003*random(0)':s=48000:d=${seconds}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', ...extra, out);
const srt = '1\n00:00:01,000 --> 00:00:02,000\nFirst line.\n\n2\n00:00:04,000 --> 00:00:05,000\nSecond line.\n\n3\n00:00:06,000 --> 00:00:07,000\nThird line.\n';

describe('one clip from import to export', () => {
  let b;
  before(async () => { b = makeBench(); tones(b.path('inbox/My talk.mp4')); writeFileSync(b.path('inbox/talk.srt'), srt); const r = await b.run('import-clip'); assert.equal(r.code, 0, r.err); await b.run('attach-transcript', ['my-talk', 'inbox/talk.srt']); });
  after(() => b.done());
  test('import finds the three stretches of sound and the pauses', () => {
    assert.equal(b.rows.clips[0].speech, true);
    const v = JSON.parse(readFileSync(b.path('clips/my-talk/words.json'))).words;
    assert.equal(v.length, 6);
    assert.ok(Math.abs(v[0].s - 1) < 0.05 && Math.abs(v[5].e - 7) < 0.05);
    // the same silences by ffmpeg's own detector
    const s = [...ff('-i', b.path('inbox/My talk.mp4'), '-af', 'silencedetect=n=-35dB:d=0.6', '-f', 'null', '-').matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
    for (const [k, t] of [[0, 1], [2, 4], [4, 6]]) assert.ok(s.some((x) => Math.abs(x - v[k].s) < 0.06), `${t}`);
  });
  test('importing twice adds nothing', async () => { const r = await b.run('import-clip'); assert.match(r.result, /Nothing new/); });
  test('strike by number, with the running time in the answer and the row', async () => {
    const r = await b.run('strike', ['my-talk', 'main', '2', 'cut', 'off topic']);
    // left: 0.8–2.2 (then 5.8 on) … 7.4: 1.4 + 1.6 = 3.0 s
    assert.match(r.result, /runs 0:0(3\.0|2\.9)/);
    assert.ok(Math.abs(b.rows.cuts[0].seconds - 3) < 0.11);
    assert.match((await b.run('review-cut', ['my-talk', 'main'])).out, /2\. \[cut\].*why: off topic/);
  });
  test('the export has exactly the frames of the cut, the right moments, and the loudness it says', async () => {
    const r = await b.run('export-clip', ['my-talk', 'main', 'x']);
    assert.equal(r.code, 0, r.err);
    const row = b.rows.exports[0], f = b.path(row.file), p = probe(f), v = p.streams.find((s) => s.codec_type === 'video');
    assert.deepEqual([v.width, v.height, v.codec_name], [1280, 720, 'h264']);
    assert.ok(Math.abs(Number(v.nb_read_frames) - 90) <= 1, v.nb_read_frames);
    const au = p.streams.find((s) => s.codec_type === 'audio');
    assert.ok(Math.abs(Number(au.duration) - Number(v.duration)) < 0.05);
    assert.ok(Math.abs(lufs(f) - row.lufs) < 0.15 && Math.abs(row.lufs + 14) <= 3);
    // in the cut, 0.2 s is source 1.0 (white) and the join at 1.4 s goes to source 5.8 (white), then 6.0 (black) at 1.6
    const light = (t) => execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', 'crop=200:200:0:0,scale=1:1,format=gray', '-f', 'rawvideo', '-'])[0];
    assert.ok(light(0.1) < 60 && light(0.6) > 200 && light(1.5) > 200 && light(1.9) < 60 && light(2.8) > 200, [0.1, 0.6, 1.5, 1.9, 2.8].map(light).join());
  });
  test('a second export is a new file, and two at once both live', async () => {
    const [x, y] = await Promise.all([b.run('export-clip', ['my-talk', 'main', 'podcast']), b.run('export-clip', ['my-talk', 'main', 'podcast'])]);
    assert.deepEqual([x.code, y.code], [0, 0]);
    assert.equal(new Set(b.rows.exports.map((e) => e.file)).size, b.rows.exports.length);
    for (const e of b.rows.exports) assert.ok(existsSync(b.path(e.file)));
  });
  test('soft edges, bars, a closer step and a tall frame all come out in shape', async () => {
    const path = b.path('clips/my-talk/cuts/main.json'), keep = readFileSync(path, 'utf8');
    for (const [fit, platform] of [['blur', 'reels'], ['pad', 'linkedin']]) {
      writeFileSync(path, JSON.stringify({ ...JSON.parse(keep), frame: { fit, x: 0.2 }, punch: true, captions: 'clean' }));
      const r = await b.run('export-clip', ['my-talk', 'main', platform]);
      assert.equal(r.code, 0, r.err);
      // the footage really is black every other second, so that one check may ask for a look; nothing may fail
      assert.notEqual(b.rows.exports.at(-1).status, 'needs work', r.result);
    }
    writeFileSync(path, keep);
  });
  test('before and after: the after is at the target, measured independently', async () => {
    const r = await b.run('check-sound', ['my-talk', 'main', 'youtube']);
    assert.equal(r.code, 0, r.err);
    const s = JSON.parse(readFileSync(b.path('clips/my-talk/sound-main.json')));
    assert.ok(Math.abs(lufs(b.path('clips/my-talk/after-main.webm')) - s.after.lufs) < 0.3 && Math.abs(s.after.lufs + 14) < 1.5);
  });
  test('two new cuts with one name do not share a file', async () => {
    await Promise.all([1, 2, 3, 4].map(() => b.run('new-cut', ['my-talk', 'main', 'Short'])));
    assert.deepEqual(readdirSync(b.path('clips/my-talk/cuts')).sort(), ['main.json', 'short-2.json', 'short-3.json', 'short-4.json', 'short.json']);
    assert.equal(b.rows.cuts.length, 5);
  });
  test('a new cut keeps the name it was given, and a name in another alphabet still gets a file', async () => {
    const row = (id) => b.rows.cuts.find((c) => c.id === `my-talk/${id}`);
    await b.run('new-cut', ['my-talk', 'main', '30 seconds']);
    assert.deepEqual([row('30-seconds').title, row('30-seconds').note], ['30 seconds', 'Started from main']);
    const r = await b.run('new-cut', ['my-talk', 'main', 'نسخة قصيرة']);
    assert.match(r.result, /Made the cut "cut"/);
    assert.equal(row('cut').title, 'نسخة قصيرة');
    await b.run('strike', ['my-talk', 'cut', '1', 'cut']); // a change to it keeps its name
    assert.equal(row('cut').title, 'نسخة قصيرة');
  });
  test('handing over writes an EDL, an SRT and the script without what was struck', async () => {
    const r = await b.run('handoff', ['my-talk', 'main']);
    assert.equal(r.code, 0, r.err);
    const text = readFileSync(b.path('exports/my-talk/main-handoff-v1.md'), 'utf8');
    assert.ok(text.includes('First line.') && !text.includes('Second line.'));
  });
  test('the batch does what it can, says what it could not, and leaves the rest', async () => {
    b.rows.recipes = [{ id: 'r', name: 'Sound', platforms: 'podcast', pacing: 'snappy', fit: 'crop', captions: 'none', voice: 'off' }];
    b.rows.batch = [{ id: 'a', clip: 'my-talk', recipe: 'Sound', cut: 'main', status: 'waiting' }, { id: 'b', clip: 'gone', recipe: 'Sound', status: 'waiting' }];
    const before = b.rows.exports.length;
    const [x, y] = await Promise.all([b.run('run-batch'), b.run('run-batch')]); // two at once: the work is done once
    assert.equal(b.rows.exports.length, before + 1, `${x.out}${y.out}`);
    assert.equal(b.rows.batch.find((j) => j.id === 'a').status, 'done');
    assert.equal(b.rows.batch.find((j) => j.id === 'b').status, 'failed');
  });
  test('ElevenLabs without a key stops with a plain sentence', async () => { const r = await b.run('transcribe-cloud', ['my-talk'], { ELEVENLABS_API_KEY: '' }); assert.equal(r.code, 1); assert.match(r.err, /needs its key/); });
  test('everything struck: the export refuses in words and leaves no file behind', async () => {
    await b.run('strike', ['my-talk', 'short', '1-3', 'cut']);
    const r = await b.run('export-clip', ['my-talk', 'short', 'reels']);
    assert.equal(r.code, 1);
    assert.match(r.err, /Nothing is left/);
    assert.ok(!readdirSync(b.path('exports/my-talk')).some((f) => f.startsWith('short-')));
  });
});

describe('what people really bring', () => {
  let b;
  before(() => { b = makeBench(); });
  after(() => b.done());
  test('two imports of files with one name get a folder each', async () => {
    tones(b.path('inbox/Take.mp4'), 3);
    cpSync(b.path('inbox/Take.mp4'), b.path('inbox/Take (2).mp4'));
    const all = await Promise.all([b.run('import-clip', ['inbox/Take.mp4']), b.run('import-clip', ['inbox/Take (2).mp4'])]);
    assert.ok(all.every((r) => r.code === 0), all.map((r) => r.err).join());
    assert.equal(new Set(b.rows.clips.map((c) => c.slug)).size, 2);
  });
  test('sound only: a voice memo imports and goes out as a podcast, and is refused for Reels', async () => {
    ff('-f', 'lavfi', '-i', "aevalsrc='0.2*sin(2*PI*300*t)*between(mod(t,3),1,2)':d=6", b.path('inbox/memo.wav'));
    assert.equal((await b.run('import-clip', ['inbox/memo.wav'])).code, 0);
    assert.equal((await b.run('export-clip', ['memo', 'main', ''])).code, 0);
    assert.match((await b.run('export-clip', ['memo', 'main', 'reels'])).err, /has no picture/);
  });
  test('no sound at all: it still imports, cuts and exports', async () => {
    ff('-f', 'lavfi', '-i', 'testsrc=s=320x240:r=25:d=4', '-pix_fmt', 'yuv420p', b.path('inbox/silent.mov'));
    assert.equal((await b.run('import-clip', ['inbox/silent.mov'])).code, 0);
    const r = await b.run('export-clip', ['silent', 'main', 'youtube']);
    assert.equal(r.code, 0, r.err);
    assert.match(r.result, /9 of 9|8 of 8/);
  });
  test('a phone clip on its side: the size is what people see', async () => {
    tones(b.path('t.mp4'), 3);
    ff('-display_rotation', '90', '-i', b.path('t.mp4'), '-c', 'copy', b.path('inbox/phone.mp4'));
    await b.run('import-clip', ['inbox/phone.mp4']);
    const row = b.rows.clips.find((c) => c.slug === 'phone');
    assert.deepEqual([row.width, row.height], [360, 640]);
    const r = await b.run('export-clip', ['phone', 'main', 'tiktok']);
    assert.equal(r.code, 0, r.err);
    assert.notEqual(b.rows.exports.at(-1).status, 'needs work', r.result);
  });
  test('the crop the person set is the picture in the file: moved up, down, and zoomed', async () => {
    // four colours, one in each quarter: which one is in the file says where the window was
    ff('-f', 'lavfi', '-i', "color=red:s=540x1200:d=2,drawbox=x=270:w=270:h=600:c=lime:t=fill,drawbox=y=600:w=270:h=600:c=blue:t=fill,drawbox=x=270:y=600:w=270:h=600:c=white:t=fill", '-pix_fmt', 'yuv420p', b.path('inbox/quarters.mp4'));
    await b.run('import-clip', ['inbox/quarters.mp4']);
    const path = b.path('clips/quarters/cuts/main.json'), keep = JSON.parse(readFileSync(path, 'utf8'));
    const seen = async (frame) => {
      writeFileSync(path, JSON.stringify({ ...keep, frame, captions: 'none' }));
      const r = await b.run('export-clip', ['quarters', 'main', 'reels']);
      assert.equal(r.code, 0, r.err);
      const p = execFileSync('ffmpeg', ['-v', 'error', '-ss', '1', '-i', b.path(b.rows.exports.at(-1).file), '-frames:v', '1', '-vf', 'crop=1000:1800,format=rgb24,scale=2:2:flags=area', '-f', 'rawvideo', '-']);
      return [0, 1, 2, 3].map((i) => { const [r8, g8, b8] = p.subarray(i * 3, i * 3 + 3); return r8 > 180 && g8 > 180 && b8 > 180 ? 'white' : r8 > 180 ? 'red' : g8 > 180 ? 'lime' : b8 > 180 ? 'blue' : 'mixed'; });
    };
    assert.deepEqual(await seen({ fit: 'crop', x: 1, y: 0, zoom: 3 }), ['lime', 'lime', 'lime', 'lime']);
    assert.deepEqual(await seen({ fit: 'crop', x: 0, y: 1, zoom: 3 }), ['blue', 'blue', 'blue', 'blue']);
    assert.deepEqual(await seen({ fit: 'crop', x: 0.5 }), ['red', 'lime', 'blue', 'white']);
    const doc = JSON.parse(readFileSync(b.path(b.rows.exports.at(-1).file.replace('.mp4', '.json')), 'utf8'));
    assert.equal(doc.parts.frame, 'Cropped, no captions');
  });
  test('quiet room sound is left at its level', async () => {
    ff('-f', 'lavfi', '-i', 'color=gray:s=320x180:d=4', '-f', 'lavfi', '-i', 'anoisesrc=a=0.002:d=4', '-shortest', '-pix_fmt', 'yuv420p', b.path('inbox/room.mp4'));
    await b.run('import-clip', ['inbox/room.mp4']);
    assert.match((await b.run('check-sound', ['room', 'main', 'reels'])).result, /left alone/);
  });
  test('someone talking in a noisy room: marked as unsure at first, and as speech once it has its words', async () => {
    ff('-f', 'lavfi', '-i', 'color=gray:s=320x180:d=4', '-f', 'lavfi', '-i', "aevalsrc='0.12*sin(2*PI*300*t)*between(t,1,3)+0.12*random(0)-0.06':d=4", '-shortest', '-pix_fmt', 'yuv420p', b.path('inbox/press.mp4'));
    await b.run('import-clip', ['inbox/press.mp4']);
    const row = () => b.rows.clips.find((c) => c.slug === 'press');
    assert.equal(row().speech, false);
    writeFileSync(b.path('inbox/press.srt'), '1\n00:00:01,000 --> 00:00:03,000\nIt is happening.\n');
    const r = await b.run('attach-transcript', ['press', 'inbox/press.srt']);
    assert.equal(r.code, 0, r.err);
    assert.equal(row().speech, true);
  });
  test('clean-up: every level leaves the voice further above the room than the one before, never closer', async () => {
    // a voice of three tones in a room with a steady hiss: what 1.0.2 made worse the harder it cleaned
    ff('-f', 'lavfi', '-i', "aevalsrc='0.12*(sin(2*PI*220*t)+0.6*sin(2*PI*660*t)+0.3*sin(2*PI*1400*t))*lt(mod(t,1.5),1)+0.03*(2*random(0)-1)':s=48000:d=9", b.path('inbox/street.wav'));
    assert.equal((await b.run('import-clip', ['inbox/street.wav'])).code, 0);
    const path = b.path('clips/street/cuts/main.json'), keep = JSON.parse(readFileSync(path, 'utf8')), above = {};
    for (const voice of ['off', 'light', 'medium', 'strong']) {
      writeFileSync(path, JSON.stringify({ ...keep, voice, pacing: 'leave' }));
      const r = await b.run('check-sound', ['street', 'main', 'podcast']);
      assert.equal(r.code, 0, r.err);
      const s = JSON.parse(readFileSync(b.path('clips/street/sound-main.json')));
      above[voice] = s.after.room; above.before = s.before.room;
      assert.equal(s.voice, voice);
    }
    assert.ok(above.off >= above.before - 2 && above.light >= above.before - 2, JSON.stringify(above));
    assert.ok(above.medium >= above.before + 8 && above.strong >= above.medium + 3, JSON.stringify(above));
  });
  test('a file that is not media, and a path outside, are refused in plain words', async () => {
    writeFileSync(b.path('inbox/fake.mp4'), 'not a video');
    const r = await b.run('import-clip', ['inbox/fake.mp4']);
    assert.equal(r.code, 1);
    assert.match(r.err, /can't be read/);
    assert.ok(!existsSync(b.path('clips/fake')));
    assert.match((await b.run('import-clip', ['../../etc/passwd'])).err, /outside the suite/);
  });
  test('no FFmpeg: one sentence with the command that installs it', async () => {
    mkdirSync(b.path('nobin'), { recursive: true });
    const r = await b.run('import-clip', ['inbox/Take.mp4'], { PATH: b.path('nobin'), CLIP_TOOLS: b.path('nobin') });
    assert.equal(r.code, 1);
    assert.match(r.err, /isn't installed.*install/i);
  });
  test('a local Whisper is found and used (a stand-in with the same output)', async () => {
    const bin = b.path('bin'), win = process.platform === 'win32';
    mkdirSync(bin);
    const body = `const a=process.argv.slice(2);if(a[0]==='--help')process.exit(0);require('fs').writeFileSync(a[a.indexOf('--output_dir')+1]+'/sound.json',JSON.stringify({language:'en',env:process.env.PYTHONIOENCODING,segments:[{words:[{word:' Tone',start:0.4,end:2}]}]}));`;
    let env;
    if (win) {
      // Windows starts only real programs, so the stand-in is node under Whisper's name, with the script loaded first.
      // PATH holds nothing else: the Python and Whisper of this computer stay out of it (one of them would fetch a model).
      copyFileSync(process.execPath, `${bin}/whisper.exe`);
      writeFileSync(b.path('stand-in.cjs'), `if (/whisper\\.exe$/i.test(process.execPath)) { if (process.argv.length < 3) process.exit(0); process.argv.splice(1, 0, ''); ${body} process.exit(0); }`);
      const folder = dirname(execFileSync('where', ['ffmpeg']).toString().split(/\r?\n/)[0]);
      env = { PATH: bin, CLIP_TOOLS: folder, NODE_OPTIONS: `--require "${b.path('stand-in.cjs').replaceAll('\\', '/')}"` };
    } else {
      writeFileSync(`${bin}/whisper`, `#!${process.execPath}\n${body}`); chmodSync(`${bin}/whisper`, 0o755);
      for (const name of ['python3', 'python']) { writeFileSync(`${bin}/${name}`, '#!/bin/sh\nexit 1\n'); chmodSync(`${bin}/${name}`, 0o755); }
      env = { PATH: `${bin}:${process.env.PATH}` };
    }
    const r = await b.run('transcribe', ['take'], env);
    assert.equal(r.code, 0, r.err);
    assert.match(r.result, /with whisper on this computer/);
    assert.equal(JSON.parse(readFileSync(b.path('clips/take/words.json'))).words[0].s, 1); // moved from 0.4 onto its sound
  });
  test('a graphics card Whisper cannot use: it goes on with the processor, and says when a model is fetched', async () => {
    // what faster-whisper does on Windows with an NVIDIA card and no CUDA libraries
    const python = b.path('python.cjs');
    writeFileSync(python, `const a=process.argv.slice(2);const fs=require('fs');fs.appendFileSync(${JSON.stringify(b.path('asked.txt'))},a.at(-1)+' '+process.env.PYTHONUTF8+'\\n');if(a[2]==='--have')process.exit(3);if(a.at(-1)!=='cpu'){console.error('RuntimeError: Library cublas64_12.dll is not found or cannot be loaded');process.exit(1)}fs.writeFileSync(a[3],JSON.stringify({language:'es',words:[{word:'\u00a1Ma\u00f1ana!',start:1,end:2}]}));`);
    const r = await b.run('transcribe', ['take', 'es'], { CLIP_PYTHON: python });
    assert.equal(r.code, 0, r.err);
    assert.equal(JSON.parse(readFileSync(b.path('clips/take/words.json'))).words[0].t, '\u00a1Ma\u00f1ana!');
    assert.deepEqual(readFileSync(b.path('asked.txt'), 'utf8').trim().split('\n'), ['small 1', 'auto 1', 'cpu 1']);
    assert.match(r.out, /Fetching Whisper's "small" model.*486 MB/);
  });
  test('a file name with spaces, accents, Arabic and signs imports, exports and hands over', async () => {
    const name = 'Ma chambre \u00e9t\u00e9 \u063a\u0631\u0641\u0629 (1) \u2014 prise \u21162 & 100%.mp4';
    cpSync(b.path('inbox/Take.mp4'), b.path('inbox', name));
    const r = await b.run('import-clip', [`inbox/${name}`]);
    assert.equal(r.code, 0, r.err);
    const row = b.rows.clips.find((c) => c.file === name);
    assert.match(row.slug, /^ma-chambre-ete/);
    assert.ok(!/\s{2}/.test(row.title), row.title);
    const x = await b.run('export-clip', [row.slug, 'main', 'podcast']);
    assert.equal(x.code, 0, x.err);
    assert.equal((await b.run('handoff', [row.slug, 'main'])).code, 0);
  });
});

describe('the sample', () => {
  test('goes in without FFmpeg, comes out whole, and leaves your own clips', async () => {
    const b = makeBench();
    cpSync(`${project}/suite/sample`, b.path('sample'), { recursive: true });
    mkdirSync(b.path('clips/small-plane'), { recursive: true }); // yours, with the sample's name
    b.rows.clips = [{ id: 'small-plane', slug: 'small-plane', title: 'Mine', sample: false }];
    const r = await b.run('add-sample', [], { PATH: '/nowhere' });
    assert.equal(r.code, 0, r.err);
    assert.equal(b.rows.clips.length, 4);
    for (const e of b.rows.exports) assert.ok(existsSync(b.path(e.file)), e.file);
    assert.match((await b.run('add-sample')).result, /already here/);
    assert.match((await b.run('review-cut', ['small-plane-2', 'main'])).result, /1 said twice/);
    await b.run('remove-sample');
    assert.deepEqual(b.rows.clips.map((c) => c.title), ['Mine']);
    assert.equal(b.rows.exports.length + b.rows.cuts.length + b.rows.batch.length, 0);
    assert.ok(existsSync(b.path('clips/small-plane')) && !existsSync(b.path('clips/small-plane-2')));
    b.done();
  });
  test('deleting a clip takes its files and cuts, and keeps its exports unless told', async () => {
    const b = makeBench();
    cpSync(`${project}/suite/sample`, b.path('sample'), { recursive: true });
    await b.run('add-sample');
    await b.run('delete-clip', ['one-stone', 'false']);
    assert.ok(!existsSync(b.path('clips/one-stone')) && existsSync(b.path('exports/one-stone')));
    await b.run('delete-clip', ['small-plane', 'true']);
    assert.ok(!existsSync(b.path('exports/small-plane')));
    assert.deepEqual(b.rows.clips.map((c) => c.slug), ['shavings-phone']);
    assert.equal((await b.run('delete-clip', ['../..'])).code, 1);
    b.done();
  });
});

test('seven agents striking at the same moment all count, and so does bringing two back', async () => {
  const b = makeBench();
  try {
    tones(b.path('inbox/Crowd.mp4'));
    const at = (n) => `00:00:0${Math.floor(n)},${n % 1 ? '900' : '000'}`;
    writeFileSync(b.path('inbox/crowd.srt'), Array.from({ length: 8 }, (_, i) => `${i + 1}\n${at(i)} --> ${at(i + 0.9)}\nThis is line number ${i + 1}.\n`).join('\n'));
    await b.run('import-clip'); await b.run('attach-transcript', ['crowd', 'inbox/crowd.srt']);
    const all = (mode, list) => Promise.all(list.map((n) => b.run('strike', ['crowd', 'main', n, mode, `why ${n}`])));
    const out = async () => [...(await b.run('review-cut', ['crowd', 'main'])).out.matchAll(/^\s*(\d+)\. \[cut\]/gm)].map((m) => Number(m[1]));
    for (const r of await all('cut', [1, 2, 3, 4, 5, 6, 7])) assert.equal(r.code, 0, r.err);
    assert.deepEqual(await out(), [1, 2, 3, 4, 5, 6, 7]);
    await all('restore', [2, 5]);
    assert.deepEqual(await out(), [1, 3, 4, 6, 7]);
    assert.deepEqual(readdirSync(b.path('clips/crowd/cuts')), ['main.json']); // no lock left behind
  } finally { b.done(); }
});
