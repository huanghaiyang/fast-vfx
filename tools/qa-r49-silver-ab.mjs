#!/usr/bin/env node
// r49 / ROADMAP P1-2 · silver_shootingstar 全幅层级 A/B 归因
// 运行时隐藏层（不改产品代码、不造系数），量化「cover 超量」来自哪几层；
// 通过 EXTRA_QUERY=legacyCustomPair=1 复验 r46 Custom1 精确配对是否作用到本 preset。
// 用法:
//   OUT=tmp-r49/silver-ab                       node tools/qa-r49-silver-ab.mjs
//   OUT=tmp-r49/silver-ab-legacy EXTRA_QUERY=legacyCustomPair=1 node tools/qa-r49-silver-ab.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const PRESET = 'silver_shootingstar'
const N = 14
const T = Number(process.env.T || 2.0)
const OUT = path.resolve(process.env.OUT || 'tmp-r49/silver-ab')
const EXTRA = process.env.EXTRA_QUERY ? '&' + process.env.EXTRA_QUERY : ''
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_silab_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1124,1124',
  `${process.env.BASE_URL || 'http://127.0.0.1:5275/'}?seed=1234${EXTRA}`], { stdio: 'ignore' })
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
console.log('画布', JSON.stringify(rect), 'EXTRA_QUERY=', process.env.EXTRA_QUERY || '(none)')
await sleep(400)
for (const wt of [0, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)

// 复验 r46：运行时读每个对象的 Custom1 曲线表（有无 / x 表首值）
const c1 = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const rs=Array.from(e.runtimes.values());
  return JSON.stringify(rs.map((rt,i)=>{
    const q=rt&&rt.qs; const c=q&&q.uberfxCustom1;
    return {i, name:rt&&rt.object?rt.object.name:null,
      hasC1:!!c, x0:c&&c.xTable?c.xTable[0]:null,
      xMax:c&&c.xTable?Math.max.apply(null,Array.from(c.xTable)):null};
  }));
})()`)
console.log('Custom1 运行时:', c1)
fs.writeFileSync(path.join(OUT, 'custom1.json'), c1 || '[]')

const variants = [
  { name: 'full', hide: [] },
  { name: 'no06', hide: [6] },
  { name: 'no06_10', hide: [6, 10] },
  { name: 'no06_10_12', hide: [6, 10, 12] },
  { name: 'only01', keep: [1] },
]
const out = []
for (const v of variants) {
  const expr = v.keep
    ? `d.objects.forEach((o,j)=>o.visible=(${JSON.stringify(v.keep)}.indexOf(j)>=0))`
    : `d.objects.forEach((o,j)=>o.visible=(${JSON.stringify(v.hide)}.indexOf(j)<0))`
  const n = await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc; ${expr}; S.version++;
    return d.objects.filter(o=>o.visible).length })()`)
  await sleep(500)
  await ev(`(()=>{const {S}=window.__fastvfx_store;S.playing=false;S.time=${T};window.__fastvfx_getEngine().renderFrame(${T});return 1})()`)
  await sleep(350)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const r = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, v.name + '.png')
  const buf = Buffer.from(r.data, 'base64')
  fs.writeFileSync(f, buf)
  console.log('  %s visible=%d %dB', v.name, n, buf.length)
  out.push({ name: v.name, visible: n, bytes: buf.length })
}
fs.writeFileSync(path.join(OUT, 'variants.json'), JSON.stringify({ preset: PRESET, t: T, extraQuery: process.env.EXTRA_QUERY || null, variants: out }, null, 1))

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
