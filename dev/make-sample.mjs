// Makes the sample footage in dev/footage/: invented scripts, spoken by FFmpeg's own flite voices, over a workshop
// drawn on a canvas. Nobody real is in it. Needs an FFmpeg built with flite, and Playwright's Chromium.
// Usage: node dev/make-sample.mjs [talk|bench|phone]
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dev', 'footage');
mkdirSync(out, { recursive: true });
const RATE = 48000;
const FPS = 30;

const talk = [
  ['Hello, and welcome back to the workshop.', 0.9],
  ['Today I want to show you the smallest plane I own.', 0.55],
  ['It cost four pounds at a market, and', 1.6],
  ['It cost four pounds at a street market, and it was completely seized.', 0.75],
  ['So, um, the first thing to do is take it apart.', 1.45],
  ['Loosen this screw, lift the lever cap, and slide the blade out.', 0.6],
  ['Be careful here, because the blade is still sharp.', 2.2],
  ['I did drop one on my foot once, uh, but that is another story.', 0.8],
  ['Now look at the rust.', 1.25],
  ['White vinegar will take that off overnight.', 0.5],
  ['Actually, let me say that again.', 0.95],
  ['Plain white vinegar will take that off overnight.', 0.7],
  ['In the morning, rinse it, dry it, and rub in a little oil.', 1.75],
  ['Then flatten the sole on a sheet of sandpaper, um, stuck to a piece of glass.', 0.6],
  ['Ten minutes is plenty.', 1.05],
  ['Put it back together, set the blade just proud of the sole, and take a shaving.', 2.6],
  ['There it is.', 0.85],
  ['Four pounds, one evening, and it will outlive me.', 0.6],
  ['If you restore one, send me a picture. See you next week.', 1.2],
];
const bench = [
  ['One stone is enough to get a blade sharp.', 0.8],
  ['Start with the back, and keep it flat on the stone.', 1.3],
  ['Then, um, raise the blade until the bevel sits down.', 0.7],
  ['Eight strokes, wipe it, and eight more.', 1.6],
  ['You will feel a small burr on the far side.', 0.6],
  ['That burr is how you know you are done.', 0.9],
];
const clips = {
  talk: { file: 'small-plane.mp4', w: 1280, h: 720, voice: 'slt', lines: talk, gain: 0.9, noise: 0.0016, scene: 'talk' },
  bench: { file: 'one-stone.mp4', w: 1280, h: 720, voice: 'rms', lines: bench, gain: 0.16, noise: 0.0022, scene: 'bench' },
  phone: { file: 'shavings-phone.mp4', w: 720, h: 1280, seconds: 11, gain: 0, noise: 0.0045, scene: 'phone' },
};

const tmp = mkdtempSync(join(tmpdir(), 'sample-'));
const ff = (args, input) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 });

function speak(text, voice) {
  const raw = ff(['-f', 'lavfi', '-i', `flite=text='${text.replaceAll("'", '').replaceAll(',', '\\,')}':voice=${voice}`, '-ar', String(RATE), '-ac', '1', '-f', 'f32le', '-']);
  const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  let a = 0, b = all.length - 1;
  while (a < b && Math.abs(all[a]) < 0.01) a++;
  while (b > a && Math.abs(all[b]) < 0.01) b--;
  return all.slice(Math.max(0, a - 960), b + 1440);
}

function sound(clip) {
  const parts = [new Float32Array(Math.round(0.8 * RATE))];
  for (const [text, pause] of clip.lines ?? []) parts.push(speak(text, clip.voice), new Float32Array(Math.round(pause * RATE)));
  if (clip.seconds) parts.push(new Float32Array(Math.round((clip.seconds - 0.8) * RATE)));
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const mix = new Float32Array(total);
  let at = 0, seed = 7, low = 0;
  for (const part of parts) { mix.set(part, at); at += part.length; }
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < total; i++) {
    low = low * 0.96 + random() * 0.04; // a soft room tone
    const t = i / RATE;
    let extra = low * 4 * clip.noise;
    if (clip.scene === 'phone') { // the hiss of a plane on wood, once every 2.4 s
      const p = (t % 2.4) / 2.4;
      if (p > 0.2 && p < 0.6) extra += random() * 0.004 * Math.sin(((p - 0.2) / 0.4) * Math.PI);
    }
    mix[i] = mix[i] * clip.gain + extra;
  }
  return mix;
}

const page = `<!doctype html><canvas id=c></canvas><script>
const c=document.getElementById('c');let g;
window.setup=(w,h)=>{c.width=w;c.height=h;g=c.getContext('2d')};
const box=(x,y,w,h,r,f)=>{g.fillStyle=f;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()};
const dot=(x,y,r,f)=>{g.fillStyle=f;g.beginPath();g.arc(x,y,r,0,7);g.fill()};
const poly=(p,f)=>{g.fillStyle=f;g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()};
const line=(p,w,s)=>{g.strokeStyle=s;g.lineWidth=w;g.lineCap='round';g.lineJoin='round';g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()};
const limb=(a,b,d,w,s)=>{g.strokeStyle=s;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(...a);g.quadraticCurveTo(...b,...d);g.stroke()};
function wall(w,h){g.fillStyle='#d9d3c7';g.fillRect(0,0,w,h);
 for(let y=60;y<h;y+=92){g.fillStyle='#d1cabd';g.fillRect(0,y,w,2)}}
function tools(x,y){box(x,y,330,232,6,'#b99d78');for(let i=0;i<11;i++)for(let j=0;j<7;j++)dot(x+24+i*28,y+24+j*31,2.4,'#a3875f');
 box(x+38,y+30,10,112,4,'#6d4a2e');box(x+34,y+130,18,62,3,'#8b9196');
 box(x+84,y+30,10,92,4,'#6d4a2e');box(x+81,y+112,16,72,3,'#8b9196');
 box(x+128,y+30,10,104,4,'#7a5636');box(x+124,y+126,18,48,3,'#8b9196');
 poly([[x+176,y+44],[x+308,y+92],[x+308,y+112],[x+176,y+84]],'#9aa0a5');box(x+160,y+34,30,60,9,'#6d4a2e');
 box(x+196,y+140,96,12,3,'#7a5636');box(x+236,y+128,14,72,3,'#5a6066')}
function win(x,y){box(x,y,250,250,4,'#f3efe6');box(x+12,y+12,226,226,2,'#bcd0d6');poly([[x+12,y+186],[x+90,y+138],[x+160,y+176],[x+238,y+130],[x+238,y+238],[x+12,y+238]],'#8fa68d');
 dot(x+184,y+62,22,'#f0e6c4');box(x+119,y+12,12,226,0,'#f3efe6');box(x+12,y+119,226,12,0,'#f3efe6');box(x-12,y+248,274,16,3,'#e6dfd1')}
function plant(x,y,t){const s=Math.sin(t*.8)*3;for(const [a,b,k] of [[-46,-84,'#5f7d5a'],[-18,-116,'#6d8c66'],[20,-108,'#5f7d5a'],[48,-78,'#6d8c66'],[0,-70,'#4f6b4b']])limb([x,y],[x+a*.3,y+b*.8],[x+a+s,y+b],15,k);poly([[x-32,y-6],[x+32,y-6],[x+24,y+48],[x-24,y+48]],'#b4694a')}
function plane(x,y,s){g.save();g.translate(x,y);g.scale(s,s);poly([[-74,0],[-74,-15],[-22,-19],[66,-19],[78,-10],[78,0]],'#4c5258');poly([[-12,-18],[20,-62],[31,-57],[16,-18]],'#a9afb4');dot(-50,-29,12,'#6d4a2e');poly([[30,-18],[46,-54],[62,-54],[58,-18]],'#6d4a2e');g.restore()}
function curl(x,y,k){if(k<=0)return;g.strokeStyle='#e8cf9f';g.lineWidth=7;g.lineCap='round';g.beginPath();for(let a=0;a<k*11;a+=.25){const r=5+a*2.6;const X=x-a*5+Math.cos(a)*r,Y=y-16-Math.sin(a)*r;a?g.lineTo(X,Y):g.moveTo(X,Y)}g.stroke()}
function host(x,y,t,m,act){const s=Math.sin(t*1.1)*4,n=Math.sin(t*2.3)*2+m*3;
 const HX=x+s*1.4+(act?14:0),HY=y-214+n;
 box(x-20+s,y-160,40,56,12,'#b67f5f');
 g.fillStyle='#3f5563';g.beginPath();g.moveTo(x-104,y+90);g.quadraticCurveTo(x-112,y-104,x-40+s,y-118);g.lineTo(x+40+s,y-118);g.quadraticCurveTo(x+112,y-104,x+104,y+90);g.fill();
 poly([[x-46+s,y-78],[x+46+s,y-78],[x+66,y+90],[x-66,y+90]],'#8a6a48');line([[x-40+s,y-76],[x-30+s,y-116]],9,'#8a6a48');line([[x+40+s,y-76],[x+30+s,y-116]],9,'#8a6a48');box(x-26+s*.5,y-16,52,40,4,'#775a3c');
 dot(HX,HY-6,64,'#3b2a21');box(HX-60,HY-14,24,74,12,'#3b2a21');box(HX+36,HY-14,24,74,12,'#3b2a21');
 box(HX-46,HY-50,92,112,44,'#c98f6c');poly([[HX-48,HY-14],[HX-36,HY-54],[HX+6,HY-62],[HX+44,HY-46],[HX+48,HY-14],[HX+22,HY-34],[HX-10,HY-34]],'#3b2a21');
 const bl=(t%3.7)<.12?.12:1;for(const e of [-19,19]){g.fillStyle='#2a1f1a';g.beginPath();g.ellipse(HX+e+(act?3:0),HY+6,4.6,5.4*bl,0,0,7);g.fill();line([[HX+e-9,HY-9-m*3],[HX+e+9,HY-10-m*3]],3.4,'#3b2a21')}
 line([[HX+1,HY+10],[HX+4,HY+23],[HX-2,HY+25]],2.6,'#a86f50');
 g.fillStyle='#7a3532';g.beginPath();g.ellipse(HX+1,HY+39,14-m*2,2.2+m*11,0,0,7);g.fill();if(m>.25)box(HX-7,HY+36-m*7,16,3.4,1.5,'#f3e9e0')}
window.frame=(scene,t,m,w,h,D)=>{
 if(scene==='talk'){wall(w,h);tools(70,70);win(470,56);
  box(1010,150,200,12,2,'#8c6a46');box(1030,96,26,54,3,'#7b8d86');box(1062,84,22,66,3,'#b4694a');box(1090,104,34,46,3,'#d8c9a5');box(1132,92,20,58,3,'#5f6f78');plant(1180,102,t);
  const act=t>D-22&&t<D-13,x=812,y=512,p=act?((t*0.55)%1):0,q=act?(p<.6?p/.6:1-(p-.6)/.4):0;
  host(x,y,t,m,act);
  box(0,556,w,26,0,'#a9804f');box(0,582,w,h-582,0,'#8f6a3f');for(let i=0;i<9;i++)box(i*160-20,582,3,h-582,0,'#83603a');
  box(330,532,560,24,2,'#d3b181');box(350,540,520,2,0,'#c19d6c');
  const px=act?760-q*230:640+Math.sin(t*.7)*3;if(act)curl(px-60,526,q);plane(px,533,1);
  const ga=Math.sin(t*1.7)*18*(m>.05?1:.35);
  if(act){limb([x-88,y-70],[x-150,y+10],[px-46,506],34,'#354956');dot(px-46,503,17,'#c98f6c');limb([x+84,y-70],[x+90,y+30],[px+50,488],34,'#354956');dot(px+50,486,17,'#c98f6c')}
  else{limb([x-88,y-70],[x-170,y+20],[x-128,y-6+ga],34,'#354956');dot(x-124,y-10+ga,18,'#c98f6c');limb([x+88,y-70],[x+160,y+20],[x+104,y+26-ga*.6],34,'#354956');dot(x+98,y+24-ga*.6,18,'#c98f6c')}
  box(1080,506,56,50,5,'#e9e3d6');limb([1136,518],[1158,528],[1136,542],7,'#e9e3d6');for(const k of [0,1]){const v=(t*.35+k*.5)%1;g.globalAlpha=.35*(1-v);limb([1100+k*16,498-v*46],[1092+k*16+Math.sin(t+k)*8,484-v*46],[1102+k*16,470-v*46],5,'#ffffff');g.globalAlpha=1}
 }else if(scene==='bench'){g.fillStyle='#8f6a3f';g.fillRect(0,0,w,h);for(let i=0;i<7;i++)box(0,i*110+16,w,3,0,'#83603a');
  box(150,86,250,150,8,'#d3b181');plane(280,196,1.3);box(960,80,190,120,8,'#e9e3d6');line([[990,116],[1120,116]],5,'#b9b2a2');line([[990,142],[1090,142]],5,'#b9b2a2');
  box(330,330,620,190,10,'#6e777d');box(346,342,588,150,6,'#8b9499');for(let i=0;i<40;i++)dot(370+((i*137)%540),360+((i*71)%116),1.8,'#7c858a');
  const q=.5+.5*Math.sin(t*2.6*(m>.03?1:.55)),x=460+q*330;
  poly([[x-54,300],[x+54,300],[x+54,436],[x+40,452],[x-40,452],[x-54,436]],'#b9bfc4');box(x-54,430,108,12,0,'#dfe3e6');box(x-7,320,14,70,7,'#7c858a');
  limb([x+250,740],[x+190,480],[x+58,372],66,'#3f5563');dot(x+48,366,32,'#c98f6c');for(const k of [0,1,2])limb([x+44,350+k*20],[x+20,346+k*20],[x-4,356+k*20],19,'#c98f6c');
  limb([x-330,740],[x-240,500],[x-66,384],66,'#3f5563');dot(x-58,376,31,'#c98f6c');limb([x-56,360],[x-36,352],[x-18,372],19,'#c98f6c');
 }else{g.fillStyle='#d9d3c7';g.fillRect(0,0,w,h);tools(200,120);box(0,800,w,h-800,0,'#8f6a3f');for(let i=0;i<6;i++)box(i*140,800,3,h-800,0,'#83603a');box(60,744,600,58,3,'#d3b181');box(80,762,560,2,0,'#c19d6c');
  const p=(t%2.4)/2.4,q=p<.2?0:p<.6?(p-.2)/.4:1-(p-.6)/.4,on=p>.2&&p<.6;const x=520-q*300;curl(x-80,742,on?q:p<.2?0:Math.max(0,1-(p-.6)*4));plane(x,746,1.5);
  limb([w+60,560],[x+250,560],[x+76,672],60,'#3f5563');dot(x+74,672,30,'#c98f6c');limb([w+40,420],[x+90,470],[x-70,690],56,'#354956');dot(x-72,690,28,'#c98f6c');
  for(let i=0;i<Math.min(9,Math.floor(t/1.2));i++)curl(170+((i*149)%420),930+((i*83)%240),.35+((i*37)%40)/100)}
 return c.toDataURL('image/jpeg',.9)};
</script>`;

writeFileSync(join(out, 'scripts.json'), JSON.stringify({ 'small-plane.mp4': talk.map(([t]) => t), 'one-stone.mp4': bench.map(([t]) => t) }));
const wanted = process.argv[2] ? [process.argv[2]] : Object.keys(clips);
const browser = await chromium.launch();
for (const name of wanted) {
  const clip = clips[name];
  const mix = sound(clip);
  const wav = join(tmp, `${name}.f32`);
  writeFileSync(wav, Buffer.from(mix.buffer));
  const seconds = mix.length / RATE;
  const tab = await browser.newPage();
  await tab.setContent(page);
  await tab.evaluate(([w, h]) => window.setup(w, h), [clip.w, clip.h]);
  const crf = name === 'talk' ? '27' : '28';
  const encoder = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', wav,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-pix_fmt', 'yuv420p', '-g', '60', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart',
    '-map_metadata', '-1', join(out, clip.file)], { stdio: ['pipe', 'inherit', 'inherit'] });
  const frames = Math.floor(seconds * FPS);
  let mouth = 0;
  for (let i = 0; i < frames; i++) {
    const a = Math.floor((i / FPS) * RATE);
    let sum = 0;
    for (let k = a; k < a + 1600 && k < mix.length; k++) sum += mix[k] * mix[k];
    const level = clip.lines ? Math.min(1, Math.sqrt(sum / 1600) / clip.gain / 0.13) : 0;
    mouth += (level - mouth) * 0.6;
    const url = await tab.evaluate(([s, t, m, w, h, D]) => window.frame(s, t, m, w, h, D), [clip.scene, i / FPS, mouth < 0.04 ? 0 : mouth, clip.w, clip.h, seconds]);
    if (!encoder.stdin.write(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))) await new Promise((r) => encoder.stdin.once('drain', r));
  }
  encoder.stdin.end();
  await new Promise((r) => encoder.on('close', r));
  console.log(clip.file, seconds.toFixed(2), 's', readFileSync(join(out, clip.file)).length);
  await tab.close();
}
await browser.close();
