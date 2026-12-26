import { createRequire } from 'node:module';import fs from 'fs';const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');const p = b.contexts()[0].pages()[0]; const c = await p.context().newCDPSession(p);
await c.send('Emulation.setDeviceMetricsOverride',{width:1280,height:632,deviceScaleFactor:2.5,mobile:false}); await p.waitForTimeout(800);
const D='rec/setup2';fs.mkdirSync(D,{recursive:true}); const out=[]; let n=0; p.setDefaultTimeout(5000);
const shot=async(name)=>{ if(name){const l=p.getByRole('button',{name:new RegExp('^'+name)}).last(); const bb=await l.boundingBox(); await l.hover(); await p.waitForTimeout(250); await p.screenshot({path:`rec/setup2/${n}.png`}); out.push({n,name,bb}); n++; await l.click(); await p.waitForTimeout(900);} else {await p.screenshot({path:`rec/setup2/${n}.png`}); out.push({n}); n++;} };
const txt=async()=>console.log((await p.locator('body').innerText()).replace(/\n+/g,' | ').slice(-420));

for (const x of process.argv.slice(2)) { try { await shot(x); } catch(e){ console.log('ERR',x,e.message.slice(0,200)); break; } await txt(); }
fs.writeFileSync('rec/setup2.json',JSON.stringify(out)); process.exit(0)
