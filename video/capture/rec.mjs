// Records the dev page frame by frame on a clock of its own, so nothing is dropped and everything runs at its real speed.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
// PLAYWRIGHT is the folder of an installed playwright or playwright-core, BROWSER an installed Chromium, when they aren't the usual ones.
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const shim = () => {
  const now = performance.now.bind(performance), raf = requestAnimationFrame.bind(window), caf = cancelAnimationFrame.bind(window);
  let fake = false, t = 0, q = [], id = 1e9; const film = { vids: new Set() };
  performance.now = () => (fake ? t : now());
  window.requestAnimationFrame = (f) => { if (!fake) return raf(f); q.push([++id, f]); return id; };
  window.cancelAnimationFrame = (i) => { q = q.filter((x) => x[0] !== i); caf(i); };
  const P = HTMLMediaElement.prototype, ct = Object.getOwnPropertyDescriptor(P, 'currentTime'), pd = Object.getOwnPropertyDescriptor(P, 'paused'), sk = Object.getOwnPropertyDescriptor(P, 'seeking'), play = P.play, pause = P.pause;
  Object.defineProperty(P, 'currentTime', { configurable: true, get() { return fake && this.__v !== undefined ? this.__v : ct.get.call(this); }, set(v) { if (fake) this.__v = v; ct.set.call(this, v); } });
  Object.defineProperty(P, 'paused', { configurable: true, get() { return fake ? !this.__on : pd.get.call(this); } });
  Object.defineProperty(P, 'seeking', { configurable: true, get() { return fake ? false : sk.get.call(this); } });
  P.play = function () { if (!fake) return play.call(this); this.__on = true; this.__v = ct.get.call(this); film.vids.add(this); return Promise.resolve(); };
  P.pause = function () { this.__on = false; return pause.call(this); };
  window.__film = { on() { t = now(); fake = true; }, off() { fake = false; }, async step(ms) {
    t += ms;
    const seeks = [];
    for (const v of film.vids) if (v.__on) { v.__v += ms / 1000; }
    const run = q; q = []; for (const [, f] of run) f(t);
    for (const v of film.vids) if (v.__on && Math.abs(ct.get.call(v) - v.__v) > 0.001) { seeks.push(new Promise((r) => { v.addEventListener('seeked', r, { once: true }); setTimeout(r, 800); })); ct.set.call(v, v.__v); }
    await Promise.all(seeks);
    for (const a of document.getAnimations()) { if (!a.__f) { a.__f = true; a.pause(); a.currentTime = 0; } const end = a.effect?.getComputedTiming().endTime; const n = (Number(a.currentTime) || 0) + ms; if (Number.isFinite(end) && n >= end) a.finish(); else a.currentTime = n; }
    await new Promise((r) => raf(() => raf(r)));
  } };
};
export async function start({ url = 'http://127.0.0.1:5170/', width = 1280, height = 632, scale = 2.5 } = {}) {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER || undefined, args: ['--autoplay-policy=no-user-gesture-required'] }); const page = await browser.newPage({ viewport: { width, height: height + 48 }, deviceScaleFactor: scale });
  await page.addInitScript(shim); await page.goto(url); await page.waitForTimeout(1500);
  const frame = page.frames().find((f) => f !== page.mainFrame());
  const m = { x: width * 0.6, y: height * 0.7 }; let dir, n, log, name, dn = false;
  const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
  const T = { page, frame, browser, m,
    async rec(as) { name = as; dir = `rec/${as}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); n = 0; log = []; await page.mouse.move(m.x, m.y + 48); await page.waitForTimeout(400); await frame.evaluate(() => __film.on()); },
    async tick() { await page.waitForTimeout(12); await frame.evaluate(() => __film.step(1000 / 30)); await page.screenshot({ path: `${dir}/${String(n).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 94, clip: { x: 0, y: 48, width, height } }); log.push({ x: +m.x.toFixed(1), y: +m.y.toFixed(1), d: dn ? 1 : 0, s: await frame.evaluate(() => document.querySelector('[aria-label^="The cut runs"]')?.innerText ?? null), v: await frame.evaluate(() => document.querySelector('video')?.currentTime ?? null) }); n++; },
    async hold(k) { for (let i = 0; i < k; i++) await T.tick(); },
    async to(x, y, k) { const a = { ...m }; for (let i = 1; i <= k; i++) { const e = ease(i / k); m.x = a.x + (x - a.x) * e; m.y = a.y + (y - a.y) * e; await page.mouse.move(m.x, m.y + 48); await T.tick(); } },
    async over(loc, k, fx = 0.5, fy = 0.5) { const b = await loc.boundingBox(); await T.to(b.x + b.width * fx, b.y - 48 + b.height * fy, k); },
    async down() { dn = true; await page.mouse.down(); }, async up() { dn = false; await page.mouse.up(); },
    async click() { await T.down(); await T.hold(3); await T.up(); }, mark(s) { log[log.length - 1].mark = s; },
    async done() { await frame.evaluate(() => __film.off()); fs.writeFileSync(`rec/${name}.json`, JSON.stringify(log)); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-g', '15', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-vf', 'scale=in_range=full:in_color_matrix=bt601:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=gbrp,scale=out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', `rec/${name}.mp4`]); console.log(name, n, 'frames'); },
  }; return T;
}
