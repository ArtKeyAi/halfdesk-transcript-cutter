import { start } from './rec.mjs'; const T = await start({ width: 1280, height: 632, scale: 2.5 }); const { frame: f, page } = T; page.setDefaultTimeout(45000);
const b = (n) => f.getByRole('button', { name: n, exact: true }).first();
if (!process.argv[2]) { await b('Export for Reels').click(); await page.waitForTimeout(1000); await b('Exports').click(); await f.locator('table tbody tr').nth(3).waitFor(); await page.waitForTimeout(1500); } else await b('Exports').click();
await page.waitForTimeout(800); console.log(await f.locator('table tbody').innerText()); await page.screenshot({ path: 'x/ex.png' }); await T.browser.close();
