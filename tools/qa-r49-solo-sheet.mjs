#!/usr/bin/env node
// r49 / ROADMAP P1-2 · silver_shootingstar 逐层 solo 归因
// 一次加载，循环 14 层各截一帧 + 一张全幅，用于定位 cover 超量来自哪几层。
// 用法: T=2.0 OUT=tmp-r49/silver node tools/qa-r49-solo-sheet.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const PRESET = 'silver_shootingstar'
const N = 14
const T = Number(process.env.T || 2.0)
const OUT = path.resolve(process.env.OUT || 'tmp-r49/silver')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_silver_' + Date.now())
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 400))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1200)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(PRESET)}); return 1 })()`)
for (let w = 0; w < 40; w++) {
  const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`)
  if (n === N) break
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
for (const wt of [0, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)

const names = await ev(`(()=>{ const {S}=window.__fastvfx_store; return JSON.stringify(S.doc.objects.map(o=>o.name)) })()`)
const nameArr = JSON.parse(names || '[]')
console.log('layers', nameArr.length)

const shot = async (name) => {
  await ev(`(()=>{const {S}=window.__fastvfx_store;S.playing=false;S.time=${T};window.__fastvfx_getEngine().renderFrame(${T});return 1})()`)
  await sleep(320)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const r = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  const buf = Buffer.from(r.data, 'base64')
  fs.writeFileSync(f, buf)
  return buf.length
}

const out = []
for (let i = 0; i < N; i++) {
  const r = await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
    d.objects.forEach((o,j)=>o.visible=(j===${i})); S.version++; return d.objects[${i}].name })()`)
  await sleep(300)
  const sz = await shot(`layer_${String(i).padStart(2, '0')}`)
  out.push({ idx: i, name: r || nameArr[i], bytes: sz })
  console.log(`  layer ${i} ${r} ${sz}B`)
}
// 全幅
await ev(`(()=>{ const {S}=window.__fastvfx_store; S.doc.objects.forEach(o=>o.visible=true); S.version++; return 1 })()`)
await sleep(400)
const fullBytes = await shot('full')
console.log('full', fullBytes + 'B')
out.push({ idx: -1, name: 'FULL', bytes: fullBytes })
fs.writeFileSync(path.join(OUT, 'layers.json'), JSON.stringify({ preset: PRESET, t: T, layers: out }, null, 1))

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
