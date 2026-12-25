// Makes the showcase video. Run: node showcase/record.mjs   Only some parts: node showcase/record.mjs rise cut
// Needs Node 22 or later and Google Chrome. Pictures go to a folder in the temp folder, the video to showcase/.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { serve, chrome } from './chrome.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), shots = path.join(os.tmpdir(), 'scene-scanner-showcase'), START = '3.14890, 101.71330', STREET = 'https://www.google.com/maps/@3.148001,101.713539,3a,75y,308h,90t', ROUND = 5850, want = process.argv.slice(2), parts = want.length ? want : ['page', 'rise', 'drop', 'hours', 'streetday', 'streetnight', 'evening', 'cut'];
fs.mkdirSync(shots, { recursive: true }); const site = await serve(shots), T = 'const $=i=>document.getElementById(i),z=ms=>new Promise(r=>setTimeout(r,ms));', go = p => `${T}$('q').value='${p}';$('find').dispatchEvent(new Event('submit',{cancelable:true}));await z(700);`;
const built = `for(let i=0;i<100;i++){await z(500);if(APP.W()?.me&&APP.S.site.length>300&&!APP.dirty().length&&i>14)break}`;

// The page as a visitor sees it: Google's Street View, then 3D site, then Photo mode. Filmed in real time.
async function page() {
  const c = await chrome(1920, 1080); try {
    await c.open(site.url); await c.run(go(STREET) + `$('q').value='';const s=document.createElement('style');s.textContent='#facts dt:last-of-type,#facts dd:last-of-type{display:none}';document.head.append(s);await z(12000)`); await c.send('Page.captureScreenshot');
    await c.run(`const d=document.createElement('div');d.id='hand';d.style='position:fixed;z-index:99999;left:0;top:0;width:22px;height:22px;margin:-11px;border-radius:50%;background:rgba(229,56,59,.75);border:2px solid #fff;pointer-events:none';document.documentElement.append(d);for(const n of ['pointermove','mousemove'])addEventListener(n,e=>{d.style.transform='translate('+e.clientX+'px,'+e.clientY+'px)'},true)`);
    let x = 640, y = 560; const show = () => c.run(`document.getElementById('hand').style.transform='translate(${x}px,${y}px)'`), mouse = (type, buttons = 0) => c.send('Input.dispatchMouseEvent', { type, x, y, button: buttons || type !== 'mouseMoved' ? 'left' : 'none', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
    const to = async (X, Y, ms, held) => { const [a, b] = [x, y], n = Math.round(ms / 33); for (let i = 1; i <= n; i++) { const t = i / n, e = t * t * (3 - 2 * t), next = c.rest(33); x = a + (X - a) * e; y = b + (Y - b) * e; await mouse('mouseMoved', held ? 1 : 0); show(); await next; } }, press = () => mouse('mousePressed', 1), free = () => mouse('mouseReleased', 0);
    const at = async js => c.run(`${T}const r=(${js}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`), click = async js => { await to(...await at(js), 900); await press(); await free(); }, view = n => `[...document.querySelectorAll('#views button')].find(b=>b.textContent==='${n}')`;
    const film = async (name, acts) => {
      const got = []; c.on['Page.screencastFrame'] = p => { got.push([p.metadata.timestamp, p.data]); c.send('Page.screencastFrameAck', { sessionId: p.sessionId }); }; await c.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080 }); await acts(); await c.send('Page.stopScreencast'); await c.rest(300);
      const dir = path.join(shots, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); const n = Math.floor((got.at(-1)[0] - got[0][0]) * 30); let k = 0; for (let i = 0; i < n; i++) { while (k + 1 < got.length && got[k + 1][0] <= got[0][0] + i / 30) k++; fs.writeFileSync(path.join(dir, String(i)), Buffer.from(got[k][1], 'base64')); } fs.writeFileSync(path.join(dir, 'info'), JSON.stringify(Array.from({ length: n }, (_, i) => [i]))); console.log(name, n, 'pictures from', got.length);
    };
    // STREET faces the main entrance. ROUND is the drag, in pixels, that turns Google's view by 360 degrees. It is made of several drags, because a drag ends at the edge of the page.
    // One picture is taken after each step, so the turn is even. The first turn takes no pictures: it loads all sides.
    const round = async (n, each) => { let k = -1; for (let i = 0; i <= n; i++) { const t = i / n, gone = ROUND * t * t * (3 - 2 * t), stroke = Math.min(Math.floor(gone / 1300), Math.ceil(ROUND / 1300) - 1); while (k < stroke) { if (k >= 0) { x = 180; await mouse('mouseMoved', 1); await c.rest(120); await free(); } x = 1480; await mouse('mouseMoved'); await press(); k++; } x = 1480 - gone + stroke * 1300; await mouse('mouseMoved', 1); await c.rest(50); await each?.(); } await c.rest(200); await free(); };
    await c.run(`document.getElementById('hand').hidden=true`); await round(60, () => c.rest(250)); await c.rest(3000);
    const dir = path.join(shots, 'street'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); let k = 0; const keep = async (n = 1) => { const { data } = await c.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 }); while (n--) fs.writeFileSync(path.join(dir, String(k++)), Buffer.from(data, 'base64')); };
    await keep(24); await round(390, () => keep()); await keep(30); fs.writeFileSync(path.join(dir, 'info'), JSON.stringify(Array.from({ length: k }, (_, i) => [i]))); console.log('street', k, 'pictures'); x = 640; await c.run(`document.getElementById('hand').hidden=false`);
    await c.run(`${T}${view('3D site')}.click();${built}T=0;`.replace('T=0;', `$('hour').value=630;$('hour').dispatchEvent(new Event('input'));await z(800);${view('3D Street View')}.click();await z(9000)`)); await c.send('Page.captureScreenshot');
    await film('change', async () => { await c.rest(400); await click(view('3D site')); await c.rest(2600); await click(`$('photo')`); await c.rest(3400); });
  } finally { await c.close(); }
}
async function scene(name) {
  const c = await chrome(1280, 720); try { await c.open(site.url); await c.run(`${go(START)}[...document.querySelectorAll('#views button')].find(b=>b.textContent==='3D site').click();${built}`); await c.run(`await new Promise(r=>{const s=document.createElement('script');s.src='scenes.js';s.onload=r;document.head.append(s)})`); console.log(name, await c.run(`return film('${name}')`), 'pictures'); } finally { await c.close(); }
}
async function cut() {
  const c = await chrome(1920, 1080); try { await c.open(site.url + 'cut.html'); console.log(await c.run('return JSON.stringify(await cut())')); for (const [name, js] of [['scene-scanner-beat.mp4', 'video'], ['poster-beat.jpg', 'poster']]) { const n = await c.run(`return out.${js}.length`), f = []; for (let i = 0; i < n; i += 6e6) f.push(await c.run(`return out.${js}.slice(${i},${i + 6e6})`)); fs.writeFileSync(path.join(HERE, name), Buffer.from(f.join(''), 'base64')); } } finally { await c.close(); }
}
const queue = parts.filter(n => n !== 'page' && n !== 'cut');
// The page is filmed in real time, so nothing else may run beside it.
if (parts.includes('page')) await page();
// Two browsers at a time, so that the computer stays usable.
await Promise.all([0, 1].map(async () => { while (queue.length) { const n = queue.shift(); await scene(n); } })); if (parts.includes('cut')) await cut(); site.close(); console.log('done');
