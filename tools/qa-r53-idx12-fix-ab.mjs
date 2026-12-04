#!/usr/bin/env node
// r53 / P1-5 · 第三轮决定性 A/B：构造 Unity 真值几何并分离各偏差分量
//
// 静态真值（qa-r53-idx12-geo-ab.mjs prep）：
//   aligned = bin 几何（alignMeshAxis 后，归一）；u = meshBoundsMaxAxis = 1.365735；ls = lengthScale = 2
//   aligned * u 的 bbox X/Y = Unity meshBounds X/Y（逐位吻合），Z = [-1.305, 0.0608]
//   Unity meshBounds Z = [-0.103124, 1.262611]，差 = +1.2019 ≈ pivot.z(0.88) * meshBounds.z(1.365735)
//   => 正确几何 = aligned.scale(u,u,u).translate(0,0,1.2019)，即：无 lengthScale、无 XY pivot 平移
//
// 变体用于分离每个分量（只改运行时 geometry / uniform，不改产品代码、不注入拟合系数）。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const IDX = 12, T = 2.0
const OUT = path.resolve('tmp-r53/idx12-fix-ab')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_r53_fix_' + Date.now())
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
let id = 0; const pending = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) } }
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 900))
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
await sleep(1800)
await ev(`(()=>{ const {S}=window.__fastvfx_store; S.doc.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++; return 1 })()`)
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

const BI = 13
const prep = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${BI}];
  const {S}=window.__fastvfx_store; const o=S.doc.objects[${IDX}]; const r=o.render;
  const bs=r.meshBounds&&(r.meshBounds.size||r.meshBounds.worldSize);
  const u=bs?Math.max(...bs.map(Number)):1;
  const ls=Number(r.lengthScale)||1;
  const pv=r.pivot||[0,0,0]; const shift=[pv[0]-0.5,pv[1]-0.5,pv[2]-0.5];
  const cur=b.geometry;
  const aligned=cur.clone(); aligned.scale(1/u,1/u,1/(u*ls)); aligned.translate(-shift[0],-shift[1],-shift[2]);
  const base=aligned.clone(); base.scale(u,u,u);            // = Unity X/Y，Z 差 -1.2019
  const dz=Number((pv[2]*u*1.365735/1.365735).toFixed(4)); // pivot.z * meshBounds.z / ... 见下
  const unityMinZ=r.meshBounds.min[2];
  base.computeBoundingBox();
  const need=Number((unityMinZ-base.boundingBox.min.z).toFixed(4)); // 由 Unity 真值反推需要的 Z 平移
  const correct=base.clone(); correct.translate(0,0,need); correct.computeBoundingBox();
  const withLS=base.clone(); withLS.translate(0,0,need); withLS.scale(1,1,ls);
  const xyPivot=base.clone(); xyPivot.translate(-1*u,-0.5*u,0); xyPivot.translate(0,0,need);
  const rotY=correct.clone(); rotY.rotateY(Math.PI/2);
  const rotX=correct.clone(); rotX.rotateX(Math.PI/2);
  window.__fvx={cur,base,correct,withLS,xyPivot,rotY,rotX,u,ls,shift,need,
    origOv:b.material.uniforms.uAlphaOv&&b.material.uniforms.uAlphaOv.value?Array.from(b.material.uniforms.uAlphaOv.value):null};
  const bb=(g)=>{g.computeBoundingBox();return {min:g.boundingBox.min.toArray().map(x=>+x.toFixed(4)),
    max:g.boundingBox.max.toArray().map(x=>+x.toFixed(4)),
    span:g.boundingBox.max.clone().sub(g.boundingBox.min).toArray().map(x=>+x.toFixed(4))}};
  return JSON.stringify({u,ls,shift,needZ:need,pivotZtimesBounds:+(pv[2]*bs[2]).toFixed(4),
    unityMeshBounds:{size:bs,center:r.meshBounds.center,min:r.meshBounds.min,max:r.meshBounds.max},
    baseBB:bb(base),correctBB:bb(correct),withLSBB:bb(withLS),origOv:window.__fvx.origOv},null,1);
})()`)
console.log('prep', prep)
fs.writeFileSync(path.join(OUT, 'fix.json'), prep || '{}')

const apply = async (name) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${BI}]; const F=window.__fvx;
  const u=b.material.uniforms; const name=${JSON.stringify(name)};
  // 恢复
  b.geometry=F.cur;
  if(u.uAlphaOv&&u.uAlphaOv.value&&u.uAlphaOv.value.set&&F.origOv) u.uAlphaOv.value.set(...F.origOv);
  const G={base:F.cur,geoBase:F.base,geoCorrect:F.correct,geoCorrectLS:F.withLS,
    geoCorrectXYPivot:F.xyPivot,geoCorrectRotY:F.rotY,geoCorrectRotX:F.rotX};
  if(G[name]) b.geometry=G[name];
  if(name==='geoCorrectAoR'||name==='geoCorrectCombo'){ b.geometry=F.correct; u.uAlphaOv.value.set(1,0,0,0); }
  if(name==='geoCorrectCombo'){ b.geometry=F.rotY; }
  return name;
})()`)
const shot = async (name) => {
  await apply(name)
  await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const {S}=window.__fastvfx_store;
    S.playing=false; S.time=${T}; e.renderFrame(${T}); return 1 })()`)
  await sleep(320)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const r = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(r.data, 'base64'))
  console.log('saved', name, fs.statSync(f).size)
}
for (const n of ['base', 'geoBase', 'geoCorrect', 'geoCorrectLS', 'geoCorrectXYPivot',
                 'geoCorrectAoR', 'geoCorrectRotY', 'geoCorrectRotX', 'geoCorrectCombo']) await shot(n)
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
