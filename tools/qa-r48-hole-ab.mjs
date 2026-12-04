#!/usr/bin/env node
// r48 · 诊断 idx17 中心黑椭圆洞：dump batch defines/uniforms，并做 SOFT_PARTICLES 关断 A/B。
// 用法: T=2.0 node tools/qa-r48-hole-ab.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const preset = 'holy_trail'
const IDX = 17
const T = Number(process.env.T || 2.0)
const OUT = path.resolve(process.env.OUT || 'tmp-r48/hole-ab')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_hole_' + Date.now())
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
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(preset)}); return 1 })()`)
for (let w = 0; w < 40; w++) {
  const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`)
  if (n === 19) break
  await sleep(400)
}
await sleep(1500)

await ev(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false;S.rightOpen=false;S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach(e=>e.style.display='none');
  document.querySelectorAll('vite-error-overlay').forEach(e=>e.remove()); return 1 })()`)
const rect = await ev(`(()=>{ const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas');
  const h=c.parentElement; h.style.cssText='position:fixed;left:0;top:0;width:1024px;height:1024px;z-index:99999;background:#000';
  e.resize&&e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()`)
console.log('画布', JSON.stringify(rect))
await sleep(400)
for (const wt of [0, 0.35, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)

// solo idx17
const solo = await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
  d.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++;
  return {kept:1,name:d.objects[${IDX}].name,total:d.objects.length} })()`)
console.log('solo', JSON.stringify(solo))
await sleep(500)

// dump batch 结构，找出 idx17 对应的 batch
const dump = await ev(`(()=>{
  const e=window.__fastvfx_getEngine();
  const bs=e.quarks.batches||[];
  return JSON.stringify({
    nBatches:bs.length,
    batches:bs.map((b,i)=>({i,
      name:b.name||null,
      ctor:b.constructor&&b.constructor.name,
      defines:b.material&&b.material.defines?Object.keys(b.material.defines):null,
      uniforms:b.material&&b.material.uniforms?Object.keys(b.material.uniforms).filter(k=>/soft|depth|proj|alpha|clip|fresnel/i.test(k)):null,
      softParams:b.material&&b.material.uniforms&&b.material.uniforms.softParams?b.material.uniforms.softParams.value.toArray():null,
      projParams:b.material&&b.material.uniforms&&b.material.uniforms.projParams?b.material.uniforms.projParams.value.toArray():null,
      depthTex:!!(b.material&&b.material.uniforms&&b.material.uniforms.depthTexture)
    })).slice(0,25)
  }); })()`)
console.log('batch dump:', dump)
fs.writeFileSync(path.join(OUT, 'batch-dump.json'), dump)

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

await shot('A-product')

// B 态：关掉所有 SOFT_PARTICLES define（重编译），看黑点是否消失
const offR = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const bs=e.quarks.batches||[]; let n=0;
  for(const b of bs){ if(b.material&&b.material.defines&&'SOFT_PARTICLES' in b.material.defines){
    delete b.material.defines.SOFT_PARTICLES; b.material.needsUpdate=true; n++; } }
  return 'removed SOFT_PARTICLES from '+n+' batches';
})()`)
console.log('关断软粒子:', offR)
await sleep(900)
await shot('B-no-soft')

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
