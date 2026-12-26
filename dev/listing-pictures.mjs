// The pictures of the README and the listing, from the page of "npx halfdesk dev": node listing-pictures.mjs <folder> <scale> <url>
// It uses the sample's "Small plane" clip, with an export made from it. Nothing on the desk is changed.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const [out = '.', scale = '2', url = 'http://127.0.0.1:5170/'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.BROWSER || undefined });
async function open(dark, W = 1280, H = 800) {
  const page = await browser.newPage({ viewport: { width: W, height: H + 48 }, deviceScaleFactor: (Number(scale) * 1280) / W, colorScheme: dark ? 'dark' : 'light' });
  page.setDefaultTimeout(9000); await page.goto(url); await page.waitForTimeout(1500);
  const f = page.frames().find((x) => x !== page.mainFrame()), b = (n) => f.getByRole('button', { name: n, exact: true }).first();
  const go = async (n) => { await b(n).click(); await page.waitForTimeout(1000); };
  const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}.png`, clip: { x: 0, y: 48, width: W, height: H } }); console.log(name); };
  await go('Footage'); await f.getByRole('button', { name: /^Open Small plane/ }).first().click(); await page.waitForTimeout(900); await go('Script');
  if (await f.getByText(/^Setup · /).count()) { await f.getByText(/^Setup · /).first().click(); await page.waitForTimeout(400); if (await b('Dismiss').count()) await b('Dismiss').click(); await page.waitForTimeout(500); }
  return { page, f, b, go, shot };
}
const only = process.env.ONLY?.split(',') ?? ['light', 'frame', 'dark'];
if (only.includes('light')) {
  const { page, f, go, shot } = await open(false);
  await f.getByRole('group', { name: /^Sentence 6(,|$)/ }).getByRole('button').first().click(); await page.waitForTimeout(2500); await f.getByRole('button', { name: 'Stop', exact: true }).first().click(); await shot('01-script');
  const box = async (q) => f.locator(q).boundingBox(); const a = await box('#w34'), z = await box('#w38'); await page.mouse.move(a.x + 4, a.y + 8); await page.mouse.down(); await page.mouse.move(z.x + z.width - 4, z.y + 8, { steps: 8 }); await page.mouse.up(); await shot('02-choosing-words'); await page.keyboard.press('Escape');
  await go('Sound'); await shot('04-sound');
  await go('Exports'); await f.locator('table tbody tr').first().click(); await page.waitForTimeout(900); await f.getByRole('dialog').locator('video').evaluate((v) => { v.currentTime = 2.2; }); await page.waitForTimeout(900); await shot('05-export-checks'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); await go('Footage'); await shot('06-footage');
}
if (only.includes('frame')) {
  const { page, f, go, shot } = await open(false, 1440, 900);
  const roll = (q, top) => f.evaluate(([q, y]) => { const el = document.querySelector(q); let e = el; while (e && !(e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; const box = q === '[data-cs=drag]' ? el.parentElement : el; (e || document.scrollingElement).scrollTop += box.getBoundingClientRect().top - y; }, [q, top]);
  await go('Frame'); await f.getByLabel('Moment in the cut').fill('330'); await f.evaluate(() => document.activeElement.blur()); await roll('[data-cs=drag]', 38); await shot('03-frame');
}
if (only.includes('dark')) { const { page, f, shot } = await open(true); await f.getByRole('group', { name: /^Sentence 6(,|$)/ }).getByRole('button').first().click(); await page.waitForTimeout(2500); await f.getByRole('button', { name: 'Stop', exact: true }).first().click(); await shot('07-script-dark'); }
await browser.close();
