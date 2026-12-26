// The pictures in docs/screenshots/ that come from the dev page, at 2x, without the dev page's own bar.
import { open, serve } from './drive.mjs';
const out = 'docs/screenshots';
const demo = await serve('demo', 5190), worst = await serve('worst', 5191);
const shot = (page, name, h = 900) => page.screenshot({ path: `${out}/${name}.png`, clip: { x: 0, y: 48, width: page.viewportSize().width, height: h } });
const go = async (t, n) => { await t.frame.getByRole('button', { name: n, exact: true }).first().click(); await t.page.waitForTimeout(1100); };
try {
  await Promise.all([
    (async () => {
      const t = await open(demo.url, { height: 948, scale: 2 });
      await t.frame.getByRole('button', { name: 'Dismiss' }).click({ timeout: 800 }).catch(() => {});
      await t.frame.getByRole('button', { name: 'Play the cut' }).click(); await t.page.waitForTimeout(5200); await t.frame.getByRole('button', { name: 'Stop', exact: true }).click();
      await shot(t.page, '01-script');
      const a = await t.frame.locator('#w59').boundingBox(), b = await t.frame.locator('#w65').boundingBox();
      await t.page.mouse.move(a.x + 6, a.y + 8); await t.page.mouse.down(); await t.page.mouse.move(b.x + 10, b.y + 8, { steps: 6 }); await t.page.mouse.up(); await t.page.waitForTimeout(400);
      await shot(t.page, '02-choosing-words');
      await t.page.keyboard.press('Escape');
      await go(t, 'Footage'); await shot(t.page, '11-footage');
      await go(t, 'Frame'); await t.frame.locator('body').evaluate(() => document.querySelector('[data-cs=drag]')?.scrollIntoView({ block: 'start' })); await t.page.waitForTimeout(300); await shot(t.page, '12-frame');
      await go(t, 'Sound'); await shot(t.page, '13-sound');
      await go(t, 'Exports'); await t.frame.locator('table tbody tr').nth(1).click(); await t.page.waitForTimeout(1800); await shot(t.page, '14-export-checks'); await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(500);
      await go(t, 'Recipes'); await shot(t.page, '15-recipes');
      await go(t, 'Settings'); await shot(t.page, '16-settings');
      await t.browser.close();
    })(),
    (async () => { const t = await open(demo.url, { height: 948, scale: 2, dark: true }); await t.page.waitForTimeout(1500); await shot(t.page, '17-script-dark'); await t.browser.close(); })(),
    (async () => { const t = await open(demo.url, { width: 900, height: 948, scale: 2 }); await t.page.waitForTimeout(1500); await shot(t.page, '18-script-900-wide'); await t.browser.close(); })(),
    (async () => { const t = await open(worst.url, { height: 948, scale: 2 }); await go(t, 'Exports'); await shot(t.page, '19-worst-data'); await t.browser.close(); })(),
  ]);
} finally { demo.stop(); worst.stop(); }
