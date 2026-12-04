#!/usr/bin/env node
// r51 / ROADMAP P1-1 · 决定性 A/B：createImageBitmap 的 premultiplyAlpha 语义
//
// 已证（texdump，归一 dissolve/uAlpha，与 quad-proj2 同口径）：
//   产品 base（原 ImageBitmap 贴图）bboxW 0.12598 / gt12 12697
//   等价灰度 canvas 贴图 rgb_p1          bboxW 0.15918 / gt12 0 == Unity
//   运行时 image.ctor=ImageBitmap, premultiplyAlpha=false, RGB≈A(corr .99871)
//
// 假设：preloadImage 的 createImageBitmap(blob,{colorSpaceConversion:'none',imageOrientation:'none'})
//   未传 premultiplyAlpha ⇒ 默认 'default'(=premultiply)。WebGL 上传 ImageBitmap 时
//   忽略 UNPACK_PREMULTIPLY_ALPHA_WEBGL，直接采用 bitmap 的 alphaMode：
//     texel.rgb = RGB_orig × a = a²，texel.a = a  ⇒ additive delta ∝ a² × a = a³（可见圆偏小）
//   Unity Texture2D 采样不预乘：texel.rgb = a，texel.a = a ⇒ delta ∝ a²（Unity 真值）
//   premultiplyAlpha:'none' ⇒ bitmap alphaMode=none ⇒ texel.rgb = a ⇒ delta ∝ a² ⇒ 命中 Unity
//
// 本探针：同一 Chrome 会话、归一 dissolve/uAlpha、同一 T=0.4，
//   fetch 产品实际 dataUrl，造 default / none / premultiply 三种 ImageBitmap，
//   各自 new Texture 挂 map 抓帧；另用 canvas 读回三种 bitmap 的 centerRow 佐证。
// 只读 + 运行时替换，不改产品代码。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const T = Number(process.env.T || 0.4)
const IDX = Number(process.env.IDX || 17)
const URL_PATH = process.env.TEXURL || '/unity-presets/textures/builtin/Default-Particle.png'
const OUT = path.resolve(process.env.OUT || 'tmp-r51/premul-ab')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_premul_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1124,1124',
  `${process.env.BASE_URL || 'http://127.0.0.1:5275/'}?seed=1234`], { stdio: 'ignore' })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl) } catch {}
  if (!page) await sleep(500)
}
if (!page) { console.error('chrome 未就绪'); process.exit(1) }
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) } }
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 900))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1200)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset('holy_trail'); return 1 })()`)
for (let w = 0; w < 40; w++) {
  const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`)
  if (n === 19) break
  await sleep(400)
}
await sleep(1500)
await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
  d.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++; return 1 })()`)
await ev(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false;S.rightOpen=false;S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach(e=>e.style.display='none');
  document.querySelectorAll('vite-error-overlay').forEach(e=>e.remove()); return 1 })()`)
const rect = await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const c=e.canvas||document.querySelector('canvas');
  const h=c.parentElement; h.style.cssText='position:fixed;left:0;top:0;width:1024px;height:1024px;z-index:99999;background:#000';
  e.resize&&e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()`)
await sleep(400)
for (const wt of [0, 0.35, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)
await sleep(300)

const B = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const bs=e.quarks?.batches||[]; let B=-1;
  bs.forEach((b,i)=>{ let sz=null; try{const ib=b.instanceBuffers&&b.instanceBuffers[0]; const ly=b.fullLayout||b.layout;
    if(ib&&ib.array&&ly&&ly.size) sz=+ib.array[ly.size.offset].toFixed(4)}catch(e){}
    if(sz!=null && Math.abs(sz-9.34)<0.01) B=i; });
  return B;
})()`)
console.log('目标 batch', B)
if (!(B >= 0)) { console.error('未找到目标 batch'); ws.close(); child.kill(); process.exit(2) }

// 归一 dissolve / uAlpha（与 quad-proj2、texdump 完全一致）
const norm = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const m=e.quarks.batches[${B}].material; const u=m.uniforms;
  if(u.uDisolveRange&&u.uDisolveRange.value&&u.uDisolveRange.value.set) u.uDisolveRange.value.set(0,0);
  if(u.uAlpha) u.uAlpha.value=1;
  const orig=u.map.value; window.__fvx_orig=orig;
  return 'orig ctor='+orig.image.constructor.name+' colorSpace='+orig.colorSpace+' premul='+orig.premultiplyAlpha;
})()`)
console.log('归一', norm)

// 造三种 bitmap，并用 canvas 读回 centerRow 佐证
const prep = await ev(`(async()=>{
  const url=${JSON.stringify(URL_PATH)};
  const blob=await (await fetch(url)).blob();
  const opts=(pm)=>({colorSpaceConversion:'none',imageOrientation:'none',premultiplyAlpha:pm});
  const names=['default','none','premultiply'];
  window.__fvx_bmp={};
  const rows={};
  for(const n of names){
    const bmp=await createImageBitmap(blob,opts(n));
    window.__fvx_bmp[n]=bmp;
    const cv=document.createElement('canvas'); cv.width=64;cv.height=64;
    const c=cv.getContext('2d',{willReadFrequently:true}); c.drawImage(bmp,0,0,64,64);
    const d=c.getImageData(0,0,64,64).data;
    rows[n]=[0,8,16,24,32,40,48,56,63].map(x=>{const i=(32*64+x)*4;return [x,d[i],d[i+3]]});
  }
  const C=window.__fvx_orig.constructor;
  window.__fvx_tex={};
  for(const n of names){
    const t=new C(window.__fvx_bmp[n]);
    ['colorSpace','flipY','wrapS','wrapT','minFilter','magFilter','unpackAlignment','premultiplyAlpha'].forEach(k=>{
      try{if(window.__fvx_orig[k]!==undefined)t[k]=window.__fvx_orig[k]}catch(e){}});
    try{t.generateMipmaps=false}catch(e){} t.needsUpdate=true;
    window.__fvx_tex[n]=t;
  }
  return JSON.stringify({url,rows,origPremul:window.__fvx_orig.premultiplyAlpha},null,1);
})()`)
console.log('=== bitmap centerRow [x,R,A] ===\n' + prep)
fs.writeFileSync(path.join(OUT, 'bitmap.json'), prep || '{}')

const setMap = async (n) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const m=e.quarks.batches[${B}].material;
  const n=${JSON.stringify(n)};
  m.uniforms.map.value=(n==='orig')?window.__fvx_orig:window.__fvx_tex[n];
  return n;
})()`)
const shot = async (name) => {
  await ev(`(()=>{const {S}=window.__fastvfx_store;S.playing=false;S.time=${T};window.__fastvfx_getEngine().renderFrame(${T});return 1})()`)
  await sleep(380)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const cap = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(cap.data, 'base64'))
  console.log('  shot', name, fs.statSync(f).size + 'B')
}
for (const n of ['orig', 'default', 'none', 'premultiply']) { await setMap(n); await shot(n) }
fs.writeFileSync(path.join(OUT, 'cases.json'), JSON.stringify({ T, IDX, B, URL_PATH, rect }, null, 1))

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
