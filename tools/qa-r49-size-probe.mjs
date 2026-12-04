#!/usr/bin/env node
// r49 / ROADMAP P1-1 · 参数级归因探针（不造系数、不做同刻拟合）
// 读 holy_trail idx17 的 Unity api 真值 → doc → quarks 运行时粒子状态，
// 判定「idx17 幅度偏暗偏小」是否来自 sizeOL 误挂 / startSize 缩放 / alpha 链路。
// 用法: T=2.0 OUT=tmp-r49 node tools/qa-r49-size-probe.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const T = Number(process.env.T || 2.0)
const IDX = Number(process.env.IDX || 17)
const OUT = path.resolve(process.env.OUT || 'tmp-r49')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_size_' + Date.now())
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 500))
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

await ev(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false;S.rightOpen=false;S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach(e=>e.style.display='none');
  document.querySelectorAll('vite-error-overlay').forEach(e=>e.remove()); return 1 })()`)
const rect = await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const c=e.canvas||document.querySelector('canvas');
  const h=c.parentElement; h.style.cssText='position:fixed;left:0;top:0;width:1024px;height:1024px;z-index:99999;background:#000';
  e.resize&&e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()`)
console.log('画布', JSON.stringify(rect))
await sleep(400)

const solo = await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
  d.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++;
  return {kept:1,name:d.objects[${IDX}].name,total:d.objects.length} })()`)
console.log('solo', JSON.stringify(solo))
await sleep(500)
for (const wt of [0, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)

const dump = await ev(`(()=>{
  const {S}=window.__fastvfx_store; const e=window.__fastvfx_getEngine();
  S.playing=false; S.time=${T}; e.renderFrame(${T});
  const rt=Array.from(e.runtimes.values())[${IDX}];
  const qs=rt&&rt.qs; const o=S.doc.objects[${IDX}];
  const n=qs?qs.particleNum:0; const pl=qs?qs.particles.slice(0,n):[];
  const vec=(v)=>v&&typeof v==='object'?[v.x,v.y,v.z].map(x=>+(Number(x)||0).toFixed(4)):+(Number(v)||0).toFixed(4);
  const col=(v)=>v&&typeof v==='object'?[v.x,v.y,v.z,v.w].map(x=>+(Number(x)||0).toFixed(4)):null;
  return JSON.stringify({
    t:${T}, idx:${IDX},
    doc:{
      name:o.name,
      modules:o.modules||null,
      sizeOL:o.sizeOL||null,
      size:o.size||null, sizeBase:o.sizeBase??null,
      size3D:o.size3D??null,
      render:o.render||null,
      startColor:o.startColor||null,
      mat:o.mat?{kw:o.mat.kw||null,softFade:o.mat.softFade??null,alphaCh:o.mat.alphaCh||null,
                 channel:o.mat.channel||null,map:o.mat.map||null,blend:o.mat.blend??null}:null
    },
    batches:(e.quarks?.batches||[]).map((b,i)=>({i,visible:!!b.visible,
      noFeather: !!(b.material?.defines && 'UBERFX_NO_FEATHER' in b.material.defines),
      soft: !!(b.material?.defines && 'SOFT_PARTICLES' in b.material.defines),
      uAlpha: b.material?.uniforms?.uAlpha?.value ?? null,
      gammaSpace: b.material?.userData?.uberfx?.gammaSpace ?? null})),
    qs:{
      particleNum:n,
      behaviors:(qs?.behaviors||[]).map(b=>b.type||b.constructor?.name),
      emitterSettings: qs?.rendererEmitterSettings?Object.keys(qs.rendererEmitterSettings):null,
      samples:pl.slice(0,10).map(q=>({
        size:vec(q.size), startSize:vec(q.startSize),
        age:+(Number(q.age)||0).toFixed(3), life:+(Number(q.life)||0).toFixed(3),
        color:col(q.color), startColor:col(q.startColor)
      }))
    }
  },null,1)
})()`)
console.log(dump)
fs.writeFileSync(path.join(OUT, `size-probe-idx${IDX}.json`), dump)

const shot = async (name) => {
  await ev(`(()=>{const {S}=window.__fastvfx_store;S.playing=false;S.time=${T};window.__fastvfx_getEngine().renderFrame(${T});return 1})()`)
  await sleep(400)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const r = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(r.data, 'base64'))
  console.log('saved', f, fs.statSync(f).size)
}
await shot(`solo-idx${IDX}-t${T}`)

// B 态：Unity UberFXSG 颜色链里不存在自定义贴片边缘羽化，运行时补 NO_FEATHER 关掉它。
// 只改 batch material define + 触发重编译，不改产品代码；用像素响应判定该羽化是否为幅度主因。
const nFeather = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const bs=e.quarks?.batches||[]; let n=0;
  for(const b of bs){ if(b.material?.defines && !('UBERFX_NO_FEATHER' in b.material.defines)){
    b.material.defines.UBERFX_NO_FEATHER=''; b.material.needsUpdate=true; n++; } }
  return n;
})()`)
console.log('added UBERFX_NO_FEATHER to', nFeather, 'batches')
await sleep(1100)
await shot(`solo-idx${IDX}-t${T}-no-feather`)

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
