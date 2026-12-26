// Opens the dev page in Playwright and returns the dashboard's frame. Shared by the page checks and the screenshots.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
export async function serve(data = 'demo', port = 0) {
  const child = spawn('npx', ['halfdesk', 'dev', '--json', '--data', data, ...(port ? ['--port', String(port)] : [])], { detached: true });
  const url = await new Promise((done, fail) => { let t = ''; child.stdout.on('data', (d) => { t += d; const m = /"url":"([^"]+)"/.exec(t); if (m) done(m[1]); }); child.on('exit', () => fail(new Error(t))); });
  return { url, stop: () => { try { process.kill(-child.pid); } catch {} } };
}
export async function open(url, { width = 1440, height = 900, dark = false, scale = 1, reduced = false } = {}) {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: dark ? 'dark' : 'light', reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForTimeout(1200);
  const frame = page.frames().find((f) => f !== page.mainFrame()) ?? page.mainFrame();
  return { browser, page, frame, errors };
}
