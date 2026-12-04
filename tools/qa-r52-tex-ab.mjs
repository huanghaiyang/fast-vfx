#!/usr/bin/env node
// r52 / ROADMAP P1-2 · 决定性 A/B：分离「Web quad 屏幕几何」与「StarFlare_1 贴图可见占比」
//
// 背景：200ms 同刻 idx10 显示 bboxW/H 恒等偏大 ~1.62×、maskMean 却 1.127×（幅度基本对）。
// 尺寸链 doc.sizeBase=4 / q.size=[4,4,4] / instance bufSize=[4,4,4] 与 Unity 一致；
// 相机 aspect=1 / projM00=projM11=2.355852 与 r51 holy 同口径。故偏差只可能在：
//   (a) quad 屏幕几何（相机/投影/世界矩阵），或 (b) 贴图 alpha/UV 可见占比。
//
// 变体（统一归一 uDisolveRange=(0,0)、uAlpha=1，排除 dissolve 调制）：
//   base  原 StarFlare_1.png（A 全 255）
//   white 纯白 alpha=1 贴图           → 量 quad 全宽
//   gray  A := luminance(RGB)          → 模拟「alpha from grayscale」
//   mask  StarFlare_1_mask.png（A=灰度）→ 分离导出的 mask 版本
// 全程运行时替换 map，不改产品代码、不注入拟合系数。
// 用法: T=2.0 IDX=10 node tools/qa-r52-tex-ab.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const T = Number(process.env.T || 2.0)
const IDX = Number(process.env.IDX || 10)
const OUT = path.resolve(process.env.OUT || 'tmp-r52/silver/tex-ab')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_r52_texab_' + Date.now())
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 700))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1200)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset('silver_shootingstar'); return 1 })()`)
for (let w = 0; w < 40; w++) {
  const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`)
  if (n === 14) break
  await sleep(400)
}
await sleep(1500)
const solo = await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
  d.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++; return d.objects[${IDX}].name })()`)
console.log('solo', solo)
await ev(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false;S.rightOpen=false;S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach(e=>e.style.display='none');
  document.querySelectorAll('vite-error-overlay').forEach(e=>e.remove()); return 1 })()`)
const rect = await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const c=e.canvas||document.querySelector('canvas');
  const h=c.parentElement; h.style.cssText='position:fixed;left:0;top:0;width:1024px;height:1024px;z-index:99999;background:#000';
  e.resize&&e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()`)
console.log('画布', JSON.stringify(rect))
await sleep(400)
for (const wt of [0, 0.35, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)
await sleep(300)

// (1) 找目标 batch：instance buffer size 与 doc.sizeBase 一致
const found = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const bs=e.quarks?.batches||[];
  const {S}=window.__fastvfx_store; const want=+(S.doc.objects[${IDX}].sizeBase||0);
  let B=-1, hits=[];
  bs.forEach((b,i)=>{ let sz=null; try{const ib=b.instanceBuffers&&b.instanceBuffers[0]; const ly=b.fullLayout||b.layout;
    if(ib&&ib.array&&ly&&ly.size) sz=+ib.array[ly.size.offset].toFixed(4)}catch(e){}
    if(sz!=null && Math.abs(sz-want)<0.01){ B=i; hits.push({i,sz,type:b.constructor&&b.constructor.name,
      map:b.material&&b.material.uniforms&&b.material.uniforms.map&&b.material.uniforms.map.value&&b.material.uniforms.map.value.image?
        [b.material.uniforms.map.value.image.width,b.material.uniforms.map.value.image.height]:null}); }
  });
  return JSON.stringify({want,B,hits,cam:{fov:e.camera.fov,aspect:e.camera.aspect,
    projM00:+e.camera.projectionMatrix.elements[0].toFixed(6),projM11:+e.camera.projectionMatrix.elements[5].toFixed(6)}},null,1)
})()`)
console.log('目标', found)
const F = JSON.parse(found || '{}'); const B = F.B
if (!(B >= 0)) { console.error('未找到目标 batch，中止'); ws.close(); child.kill(); process.exit(2) }
fs.writeFileSync(path.join(OUT, 'target.json'), found)

// (2) 归一 dissolve / uAlpha，并建 4 组 texture（不依赖 window.THREE）
const prep = await ev(`(async()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${B}]; const m=b.material;
  const u=m.uniforms;
  if(u.uDisolveRange && u.uDisolveRange.value && u.uDisolveRange.value.set) u.uDisolveRange.value.set(0,0);
  if(u.uAlpha) u.uAlpha.value=1;
  const orig=u.map.value;
  const Tex=orig.constructor;
  const cloneTex=(canvas)=>{ const t=new Tex(canvas);
    t.colorSpace=orig.colorSpace; t.flipY=orig.flipY; t.wrapS=orig.wrapS; t.wrapT=orig.wrapT;
    t.minFilter=orig.minFilter; t.magFilter=orig.magFilter; t.generateMipmaps=orig.generateMipmaps;
    t.needsUpdate=true; return t; };
  const mk=(w,h,fill)=>{ const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const ctx=cv.getContext('2d',{willReadFrequently:true}); fill(ctx,cv); return cv; };
  // white: 纯白 alpha=1
  const white=cloneTex(mk(64,64,(ctx,cv)=>{ctx.fillStyle='rgba(255,255,255,1)';ctx.fillRect(0,0,cv.width,cv.height)}));
  // 原图画进 canvas（保留 RGB），A 由调用方改写
  const load=async(url)=>{ const r=await fetch(url); const bl=await r.blob();
    return await createImageBitmap(bl,{colorSpaceConversion:'none',imageOrientation:'none',premultiplyAlpha:'none'}); };
  const bmp=await load('/unity-presets/textures/StarFlare_1.png');
  const w=bmp.width,h=bmp.height;
  const draw=(bm)=>{ const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(bm,0,0);return {cv,ctx}; };
  // gray: A := luminance(RGB)
  const g=draw(bmp); const gd=g.ctx.getImageData(0,0,w,h); const d=gd.data;
  for(let i=0;i<d.length;i+=4){ d[i+3]=Math.round(0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2]); }
  g.ctx.putImageData(gd,0,0); const gray=cloneTex(g.cv);
  // mask: 独立导出的 _mask.png（A 已是灰度）
  const mbmp=await load('/unity-presets/textures/StarFlare_1_mask.png');
  const md=draw(mbmp); const mask=cloneTex(md.cv);
  window.__fvx_tex={base:orig,white,gray,mask};
  return JSON.stringify({B:${B},origCtor:Tex.name, origAlphaRange:null,
    white:[64,64], gray:[w,h], mask:[w,h],
    uAlphaCh:u.uAlphaCh&&u.uAlphaCh.value?Array.from(u.uAlphaCh.value):null,
    uChannel:u.uChannel&&u.uChannel.value?Array.from(u.uChannel.value):null,
    blending:{mode:m.blending,src:m.blendSrc,dst:m.blendDst,premul:m.premultipliedAlpha}})
})()`)
console.log('prep', prep)
fs.writeFileSync(path.join(OUT, 'prep.json'), prep || '{}')

const shot = async (name, tag) => {
  await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const m=e.quarks.batches[${B}].material;
    m.uniforms.map.value=window.__fvx_tex[${JSON.stringify(tag)}];
    const {S}=window.__fastvfx_store; S.playing=false; S.time=${T}; e.renderFrame(${T}); return 1 })()`)
  await sleep(350)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const r = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(r.data, 'base64'))
  console.log('saved', name, fs.statSync(f).size)
}
for (const tag of ['base', 'white', 'gray', 'mask']) await shot(tag, tag)

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
