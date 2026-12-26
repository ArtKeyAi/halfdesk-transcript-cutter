// Every page on one kind of data, light and dark, at 1440 and 900 wide: nothing thrown, nothing wider than the window,
// a title on each. Usage: node dev/check-pages.mjs demo|empty|worst PORT OUT_FOLDER
import { mkdirSync } from 'node:fs';
import { open, serve } from './drive.mjs';
const [data = 'demo', port = '5181', out = '.halfdesk-dev/pages'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { url, stop } = await serve(data, port);
const bad = [];
let n = 0;
try {
  await Promise.all([[1440, false], [1440, true], [900, false], [900, true]].map(async ([width, dark]) => {
    const { browser, page, frame, errors } = await open(url, { width, dark });
    await page.waitForTimeout(1200);
    for (const id of ['Script', 'Footage', 'Frame', 'Sound', 'Exports', 'Recipes', 'Settings']) {
      await frame.getByRole('button', { name: id, exact: true }).first().click();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/${data}-${width}${dark ? '-dark' : ''}-${id.toLowerCase()}.png` });
      const wide = await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const text = await frame.locator('body').innerText();
      if (wide > 1) bad.push(`${id} ${width}: ${wide}px too wide`);
      if (/NaN|undefined|\[object|-0\.0\b|Infinity/.test(text)) bad.push(`${id} ${width}: ${/.{0,30}(NaN|undefined|\[object|-0\.0\b|Infinity).{0,20}/.exec(text)[0]}`);
      if (!(await frame.getByRole('heading', { name: id }).count())) bad.push(`${id} ${width}: no title`);
      n++;
    }
    if (errors.length) bad.push(`${width}${dark ? ' dark' : ''}: ${errors.slice(0, 3).join(' | ')}`);
    await browser.close();
  }));
} finally { stop(); }
console.log(`${data}: ${n} pages looked at, ${bad.length} problems`, bad);
