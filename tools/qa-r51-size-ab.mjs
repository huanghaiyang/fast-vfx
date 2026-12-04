#!/usr/bin/env node
// r51 / ROADMAP P1-1 · 「quad 尺寸链」运行时 A/B 判定（不改产品代码、不注入拟合系数）
// 在 regression-capture 相同的抓帧口径（holder 1024² + resize + 预热）下：
//   ① dump 真实相机 aspect / projM / geometry / 贴图 uniform；
//   ② 只改目标 batch 的 quad 顶点范围（clone position attribute × k），扫描 k，
//      每个 k 抓 t=T 帧；与 Unity state A 帧比 diffPx(>12)。
// 说明：若某个 k 使 diff 归零，坐实「唯一差在 quad 尺度」，且 k 值反推 Unity 语义来源。
// 用法: T=0.4 KS=1,1.1,1.2,1.25,1.3 OUT=tmp-r51/size-ab node tools/qa-r51-size-ab.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const T = Number(process.env.T || 0.4)
const IDX = Number(process.env.IDX || 17)
const OUT = path.resolve(process.env.OUT || 'tmp-r51/size-ab')
const KS = (process.env.KS || '1,1.1,1.2,1.25,1.3,1.35').split(',').map(Number)
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_sizeab_' + Date.now())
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 600))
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

// 与 regression-capture.mjs 完全相同的抓帧口径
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

// 找目标 batch：solo 后唯一有粒子且 bufSize≈9.34 的 SpriteBatch
const info = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const cam=e.camera;
  const bs=e.quarks?.batches||[];
  const cand=[];
  bs.forEach((b,i)=>{
    let sz=null;
    try{const ib=b.instanceBuffers&&b.instanceBuffers[0]; const ly=b.fullLayout||b.layout;
      if(ib&&ib.array&&ly&&ly.size) sz=+ib.array[ly.size.offset].toFixed(4)}catch(e){}
    cand.push({i,sz,type:b.constructor&&b.constructor.name,visible:!!b.visible});
  });
  const texInfo=(()=>{ try{ const b=bs.find(x=>x.material&&x.material.uniforms&&x.material.uniforms.map);
    const u=b&&b.material.uniforms.map; const m=b&&b.material.uniforms.mapTransform;
    return {mapRepeat:u&&u.value?[u.value.repeat.x,u.value.repeat.y,u.value.offset.x,u.value.offset.y]:null,
      mapTransform:m&&m.value?Array.from(m.value.elements||[]).slice(0,9):null}; }catch(e){return 'err:'+e.message} })();
  return JSON.stringify({camera:{fov:cam.fov,aspect:cam.aspect,projM00:+cam.projectionMatrix.elements[0].toFixed(6),
      projM11:+cam.projectionMatrix.elements[5].toFixed(6),position:[cam.position.x,cam.position.y,cam.position.z]},
    targetSize:9.34, cand, texInfo},null,1)
})()`)
console.log('抓帧口径信息', info)
fs.writeFileSync(path.join(OUT, 'chain-info.json'), info || '{}')
const I = JSON.parse(info || '{}')
const bidx = (I.cand || []).filter(c => c.sz != null && Math.abs(c.sz - 9.34) < 0.01).map(c => c.i)
console.log('目标 batch 候选', JSON.stringify(bidx))
if (!bidx.length) { console.error('未找到 size≈9.34 的 batch'); ws.close(); child.kill(); process.exit(2) }
const B = bidx[0]

const shot = async (k) => {
  // clone 一份 position attribute，按 k 缩放顶点；只影响目标 batch 的 geometry
  const r = await ev(`(()=>{
    const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${B}];
    const g=b.geometry; const src=g.getAttribute('position');
    if(!window.__fvx_basePos) window.__fvx_basePos={};
    if(!window.__fvx_basePos[${B}]){ const c=src.clone(); window.__fvx_basePos[${B}]=c; }
    const base=window.__fvx_basePos[${B}];
    const np=base.clone();
    for(let i=0;i<np.count;i++){ np.setX(i, base.getX(i)*${k}); np.setY(i, base.getY(i)*${k}); }
    g.setAttribute('position', np); np.needsUpdate=true;
    const {S}=window.__fastvfx_store; S.playing=false; S.time=${T}; e.renderFrame(${T});
    return {k:${k}, x0:+np.getX(0).toFixed(4), batch:${B}};
  })()`)
  await sleep(320)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const cap = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, `k_${String(k).replace('.', '_')}.png`)
  fs.writeFileSync(f, Buffer.from(cap.data, 'base64'))
  console.log('  shot', JSON.stringify(r), fs.statSync(f).size + 'B')
  return f
}

const rows = []
for (const k of KS) rows.push({ k, file: await shot(k) })
fs.writeFileSync(path.join(OUT, 'rows.json'), JSON.stringify({ T, IDX, B, rows }, null, 1))

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
