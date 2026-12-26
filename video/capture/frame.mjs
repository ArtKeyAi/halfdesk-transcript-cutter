import { start } from './rec.mjs'; const T = await start({ width: 1800, height: 890, scale: 1.8 }); const { frame: f, page } = T; page.setDefaultTimeout(6000);
await f.getByRole('button', { name: 'Frame', exact: true }).first().click(); await page.waitForTimeout(1200);
const d = f.locator('[data-cs=drag]'); await f.getByLabel('Moment in the cut').fill('330');
let r;
await d.focus(); for (let i=0;i<11;i++) { await page.keyboard.press('Shift+ArrowLeft'); await page.waitForTimeout(60); } await page.waitForTimeout(300); for (let i=0;i<3;i++) { await page.keyboard.press('Shift+ArrowRight'); await page.waitForTimeout(200); } await page.waitForTimeout(500); await f.evaluate(() => document.activeElement.blur()); r = await d.boundingBox();
await f.evaluate(() => { const l = document.querySelector('[data-cs=drag]').parentElement; let e = l; while (e && !(e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; const o = e || document.scrollingElement; o.scrollTop += l.getBoundingClientRect().top - 10; }); await page.waitForTimeout(700); r = await d.boundingBox(); console.log(r);
r = await d.boundingBox(); const y = r.y + r.height / 2; T.m.x = r.x + r.width + 260; T.m.y = y + 90;
await T.rec('frame'); await T.hold(16); await T.to(r.x + r.width / 2, y - 48, 18); await T.down(); await T.hold(3); await T.to(r.x + r.width / 2 + 209, y - 44, 46); await T.up(); await T.hold(36); await T.done(); await T.browser.close();
