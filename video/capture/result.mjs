import { start } from './rec.mjs'; const T = await start(); const { frame: f, page } = T; page.setDefaultTimeout(6000);
await f.getByRole('button', { name: 'Exports', exact: true }).first().click(); await page.waitForTimeout(1200);
T.m.x = 620; T.m.y = 520; await T.rec('result'); await T.hold(20); await T.over(f.locator('table tbody tr').first(), 20, 0.12); await T.click(); await T.hold(22);
const v = f.getByRole('dialog').locator('video'); const b = await v.boundingBox(); await T.to(b.x + 24, b.y - 48 + b.height - 44, 18);
await T.down(); await T.hold(2); await T.up(); await v.evaluate((e) => { e.play(); }); await T.hold(56); await T.to(b.x + 420, 440, 14);
for (let i = 0; i < 24; i++) { const k = Math.sin((Math.PI * (i + 0.5)) / 24) * 24; await f.evaluate((k) => { const e = window.__s ??= (() => { let e = document.querySelector('[role=dialog] table'); while (!(e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; window.__p = e.scrollTop; return e; })(); window.__p += k; e.scrollTop = window.__p; }, k); await T.tick(); }
await T.hold(44); await T.done(); await T.browser.close();
