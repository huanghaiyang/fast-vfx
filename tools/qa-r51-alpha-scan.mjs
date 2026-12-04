#!/usr/bin/env node
// r51 / ROADMAP P1-1 · 决定性传递函数扫描：测出 Unity 对 Default-Particle 的 RGB / A 幂次
//
// 已知（alpha-chain）：Web base = α²、rgbWhite = α¹、srgb = α^3.2，Unity 实测 ≈α^1.5。
// Default-Particle 是严格灰度图(rgb==a)，additive SrcAlpha/One ⇒ delta ∝ texel.rgb × texel.a。
//
// 本探针在同一 Chrome 会话、同一 T=0.4、同一 quad 几何下运行时替换贴图，扫描两条链：
//   rgb 链：texel.rgb = α^p, texel.a = α（原）      ⇒ delta ∝ α^(p+1)
//   a   链：texel.rgb = 1（白）, texel.a = α^p       ⇒ delta ∝ α^p
// 命中判据：bboxW == Unity 0.15918、径向剖面逐格贴合、vsUnity gt12 最小。
// 若 rgb 链 p≈0.45（=1/2.2，LinearToSRGB）命中 ⇒ Unity 语义是 RGB 经 sRGB 编码，Web 缺这一步。
//
// 本探针只做归因取证（造图 A/B），不改产品代码、不落任何系数。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const T = Number(process.env.T || 0.4)
const IDX = Number(process.env.IDX || 17)
const OUT = path.resolve(process.env.OUT || 'tmp-r51/alpha-scan')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_alphascan_' + Date.now())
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

// 一次把原图 64×64 的 alpha 读进 window，供后续反复造图
const prep = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const m=e.quarks.batches[${B}].material;
  const orig=m.uniforms.map.value; window.__fvx_origMap=orig;
  const img=orig.image;
  const tmp=document.createElement('canvas'); tmp.width=64; tmp.height=64;
  tmp.getContext('2d').drawImage(img,0,0,64,64);
  window.__fvx_alpha=Array.from(tmp.getContext('2d').getImageData(0,0,64,64).data.filter((_,i)=>i%4===3));
  window.__fvx_cache={};
  return 'alpha['+window.__fvx_alpha.length+'] center='+window.__fvx_alpha[32*64+32]+' corner='+window.__fvx_alpha[0];
})()`)
console.log('读原图 alpha', prep)

// 造图：mode=rgb ⇒ RGB=α^p、A=α(原)；mode=a ⇒ RGB=1(白)、A=α^p
const mkTex = async (mode, p) => ev(`(()=>{
  const key='${mode}_${String(p).replace('.','_')}';
  if(window.__fvx_cache[key]) return key+' cached';
  const A=window.__fvx_alpha, orig=window.__fvx_origMap;
  const cv=document.createElement('canvas'); cv.width=64; cv.height=64;
  const g=cv.getContext('2d'); const out=g.createImageData(64,64);
  const p=${p};
  for(let i=0;i<64*64;i++){
    const a=A[i]/255;
    if('${mode}'==='rgb'){ const v=Math.round(255*Math.pow(a,p));
      out.data[i*4]=v; out.data[i*4+1]=v; out.data[i*4+2]=v; out.data[i*4+3]=A[i]; }
    else { out.data[i*4]=255; out.data[i*4+1]=255; out.data[i*4+2]=255;
      out.data[i*4+3]=Math.round(255*Math.pow(a,p)); }
  }
  g.putImageData(out,0,0);
  const C=orig.constructor; const t=new C(cv);
  ['colorSpace','flipY','wrapS','wrapT','minFilter','magFilter','unpackAlignment'].forEach(k=>{ try{ if(orig[k]!==undefined) t[k]=orig[k] }catch(e){} });
  try{t.generateMipmaps=false}catch(e){} t.needsUpdate=true;
  window.__fvx_cache[key]=t;
  return key+' colorSpace='+t.colorSpace;
})()`)

const setMap = async (mode, p) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const m=e.quarks.batches[${B}].material;
  const key='${mode}_${String(p).replace('.','_')}';
  m.uniforms.map.value=window.__fvx_cache[key]||window.__fvx_origMap;
  return key;
})()`)

const shot = async (name) => {
  await ev(`(()=>{const {S}=window.__fastvfx_store;S.playing=false;S.time=${T};window.__fastvfx_getEngine().renderFrame(${T});return 1})()`)
  await sleep(360)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const cap = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(cap.data, 'base64'))
  console.log('  shot', name, fs.statSync(f).size + 'B')
}

// 帧清单
const cases = [
  { n: 'base',        orig: true },
  { n: 'rgb_p0',      mode: 'rgb', p: 0 },       // α¹
  { n: 'rgb_p045',    mode: 'rgb', p: 0.4545 },  // α^1.4545（LinearToSRGB 假设）
  { n: 'rgb_p05',     mode: 'rgb', p: 0.5 },     // α^1.5
  { n: 'rgb_p06',     mode: 'rgb', p: 0.6 },     // α^1.6
  { n: 'rgb_p1',      mode: 'rgb', p: 1 },       // α²（应与 base 逐位一致）
  { n: 'a_p05',       mode: 'a',   p: 0.5 },     // α^0.5
  { n: 'a_p1',        mode: 'a',   p: 1 },       // α¹（应与 rgb_p0 一致）
  { n: 'a_p15',       mode: 'a',   p: 1.5 },     // α^1.5
  { n: 'a_p2',        mode: 'a',   p: 2 },       // α²
]
for (const c of cases) {
  if (c.orig) { await setMap('rgb', 1); /* 先复原 */ }
  else console.log('  mk', await mkTex(c.mode, c.p))
  if (c.orig) await ev(`(()=>{const e=window.__fastvfx_getEngine();e.quarks.batches[${B}].material.uniforms.map.value=window.__fvx_origMap;return 'orig'})()`)
  else await setMap(c.mode, c.p)
  await shot(c.n)
}
fs.writeFileSync(path.join(OUT, 'cases.json'), JSON.stringify({ T, IDX, B, rect, cases }, null, 1))

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
