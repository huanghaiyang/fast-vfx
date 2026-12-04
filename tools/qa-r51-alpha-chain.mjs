#!/usr/bin/env node
// r51 / ROADMAP P1-1 · 决定性归因：idx17 可见圆占 quad 0.406（Web）vs 0.514（Unity）
//
// 已知（quad-proj2）：Web quad 屏幕宽 0.31055 = Unity BakeMesh 四角投影 0.30953
//   ⇒ quad 几何/投影都正确；差异只在「贴图 alpha 圆在 quad 内的占比」。
// 理论（qa-r51-alpha-theory.py）：Default-Particle 是灰度图(RGB==alpha)，
//   additive SrcAlpha/One ⇒ delta ∝ alpha × texel.rgb = alpha² ⇒ bboxW/quad=0.5156（=Unity）。
//   若 texel.rgb 被 sRGB→Linear 解码 ⇒ delta ∝ alpha×alpha^2.2=alpha^3.2 ⇒ 0.39（≈Web 0.406）。
//
// 本探针一次 Chrome 会话内：
//   ① dump 目标 batch 的完整渲染状态（colorSpace / blending / defines / uvRange / uniforms）
//   ② A/B 帧：base / rgbWhite(RGB恒白+原alpha) / lin(colorSpace='') / srgb(colorSpace='srgb')
// 全部只读 + 运行时替换，不改产品代码。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const T = Number(process.env.T || 0.4)
const IDX = Number(process.env.IDX || 17)
const OUT = path.resolve(process.env.OUT || 'tmp-r51/alpha-chain')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_alphachain_' + Date.now())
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 800))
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

// 找目标 batch
const B = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const bs=e.quarks?.batches||[]; let B=-1;
  bs.forEach((b,i)=>{ let sz=null; try{const ib=b.instanceBuffers&&b.instanceBuffers[0]; const ly=b.fullLayout||b.layout;
    if(ib&&ib.array&&ly&&ly.size) sz=+ib.array[ly.size.offset].toFixed(4)}catch(e){}
    if(sz!=null && Math.abs(sz-9.34)<0.01) B=i; });
  return B;
})()`)
console.log('目标 batch', B)
if (!(B >= 0)) { console.error('未找到目标 batch'); ws.close(); child.kill(); process.exit(2) }

// ① 完整渲染状态 dump
const dump = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${B}]; const m=b.material; const g=b.geometry;
  const uv=g.getAttribute('uv'); let uvMin=null,uvMax=null;
  if(uv){ const xs=[],ys=[]; for(let i=0;i<uv.count;i++){xs.push(uv.getX(i));ys.push(uv.getY(i))}
    uvMin=[Math.min(...xs),Math.min(...ys)]; uvMax=[Math.max(...xs),Math.max(...ys)] }
  const u=m.uniforms||{};
  const pick=(k)=>{ const v=u[k]&&u[k].value;
    if(v==null) return null;
    if(typeof v==='number') return v;
    if(v.isVector2) return [v.x,v.y]; if(v.isVector3) return [v.x,v.y,v.z];
    if(v.isVector4) return [v.x,v.y,v.z,v.w]; if(v.isMatrix3) return Array.from(v.elements||[]);
    if(v.isTexture) return {isTexture:true,colorSpace:v.colorSpace,name:v.name};
    return String(v).slice(0,80); };
  const tex=u.map&&u.map.value;
  return JSON.stringify({
    batch:${B}, type:b.constructor&&b.constructor.name,
    uvMin,uvMax,
    posRange:(()=>{const p=g.getAttribute('position');const xs=[];for(let i=0;i<p.count;i++)xs.push(p.getX(i));return [Math.min(...xs),Math.max(...xs)]})(),
    map:{ctor:tex&&tex.constructor.name, colorSpace:tex&&tex.colorSpace, flipY:tex&&tex.flipY,
      name:tex&&tex.name, imageSize:tex&&tex.image?[tex.image.width,tex.image.height]:null,
      format:tex&&tex.format, internalFormat:tex&&tex.internalFormat,
      generateMipmaps:tex&&tex.generateMipmaps, minFilter:tex&&tex.minFilter},
    blending:{mode:m.blending, premul:m.premultipliedAlpha, src:m.blendSrc, dst:m.blendDst,
      srcAlpha:m.blendSrcAlpha, dstAlpha:m.blendDstAlpha, transparent:m.transparent, depthWrite:m.depthWrite},
    defines:Object.keys(m.defines||{}).filter(k=>m.defines[k]!==false),
    outputColorSpace:e.renderer.outputColorSpace,
    toneMapping:e.renderer.toneMapping, exposure:e.renderer.toneMappingExposure,
    colorManagement:(()=>{try{return window.__fastvfx_engine.constructor.name}catch(e){return 'n/a'}})(),
    pipeline:e.pipelineState?e.pipelineState():null,
    uniforms:{uAlphaCh:pick('uAlphaCh'), uChannel:pick('uChannel'), uAlpha:pick('uAlpha'),
      uDisolveRange:pick('uDisolveRange'), uClip:pick('uClip'),
      mapTransform:pick('mapTransform'), tileCount:pick('tileCount'),
      softParams:pick('softParams'), projParams:pick('projParams')}
  },null,1)
})()`)
console.log('=== 渲染状态 ===\n' + dump)
fs.writeFileSync(path.join(OUT, 'state.json'), dump || '{}')

// ② 造 canvas 贴图（RGB 恒白 + 原 alpha），用于分离 texel.rgb 是否参与
const mkTex = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const m=e.quarks.batches[${B}].material;
  const orig=m.uniforms.map.value; window.__fvx_origMap=orig;
  const img=orig.image;
  const cv=document.createElement('canvas'); cv.width=64; cv.height=64;
  const g=cv.getContext('2d');
  const tmp=document.createElement('canvas'); tmp.width=64; tmp.height=64;
  tmp.getContext('2d').drawImage(img,0,0,64,64);
  const d=tmp.getContext('2d').getImageData(0,0,64,64);
  const out=g.createImageData(64,64);
  for(let i=0;i<64*64;i++){ const a=d.data[i*4+3]; out.data[i*4]=255; out.data[i*4+1]=255; out.data[i*4+2]=255; out.data[i*4+3]=a; }
  g.putImageData(out,0,0);
  const C=orig.constructor; const t2=new C(cv);
  ['colorSpace','flipY','wrapS','wrapT','minFilter','magFilter','unpackAlignment'].forEach(k=>{ try{ if(orig[k]!==undefined) t2[k]=orig[k] }catch(e){} });
  try{t2.generateMipmaps=false}catch(e){} t2.needsUpdate=true;
  window.__fvx_rgbWhite=t2; window.__fvx_white=null;
  return 'rgbWhite ctor='+t2.constructor.name+' colorSpace='+t2.colorSpace;
})()`)
console.log('造图', mkTex)

const setMap = async (which) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const m=e.quarks.batches[${B}].material;
  const which=${JSON.stringify(which)};
  const base=window.__fvx_origMap;
  let t=base;
  if(which==='rgbWhite') t=window.__fvx_rgbWhite;
  if(!t) return 'ERR:no tex';
  m.uniforms.map.value=t;
  return which+' colorSpace='+t.colorSpace;
})()`)
const setCS = async (cs) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const m=e.quarks.batches[${B}].material; const t=m.uniforms.map.value;
  t.colorSpace=${JSON.stringify(cs)}; t.needsUpdate=true; return t.colorSpace;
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

console.log('base ->', await setMap('orig')); await shot('base')
// A: 原贴图 + 强制 NoColorSpace（关 gamma 解码）
console.log('lin ->', await setCS('')); await shot('lin')
// B: 原贴图 + 强制 sRGB（开 gamma 解码）
console.log('srgb ->', await setCS('srgb')); await shot('srgb')
// C: RGB 恒白 + 原 alpha，保持 sRGB（分离 texel.rgb 参与）
console.log('rgbWhite(srgb) ->', await setMap('rgbWhite')); await shot('rgbwhite_srgb')
// D: RGB 恒白 + 原 alpha，关 gamma
console.log('rgbWhite(lin) ->', await setCS('')); await shot('rgbwhite_lin')

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
