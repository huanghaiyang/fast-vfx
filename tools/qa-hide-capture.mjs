// 按层下标隐藏若干层后抓 8 帧（与 regression-capture 同口径），用于层归因 A/B。
// 用法: HIDE_INDEX=16,17 node tools/qa-hide-capture.mjs <preset> <outDir>
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const preset = process.argv[2]
const outDir = path.resolve(process.argv[3])
const hide = (process.env.HIDE_INDEX || '').split(',').map(x => Number(x.trim())).filter(Number.isFinite)
const frames = 8
const size = 1024
fs.mkdirSync(outDir, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_hide_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, `--window-size=${size + 200},${size + 200}`,
  `${process.env.BASE_URL || 'http://127.0.0.1:5277/'}?seed=1234`], { stdio: 'ignore' })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl) } catch {}
  if (!page) await sleep(500)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) }
}
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1000)
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(preset)}); return 1 })()`)
await sleep(2500)
console.log('隐藏层', hide, '总对象数', await evalJs(`(()=>window.__fastvfx_store.S.doc.objects.length)()`))
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc; const hide=${JSON.stringify(hide)};
  d.objects.forEach((o,i)=>{ o.visible = hide.indexOf(i) < 0 }); S.version++; return 1 })()`)
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false; S.rightOpen=false; S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach((el)=>{ el.style.display='none' });
  const e=window.__fastvfx_getEngine(); const c=e.canvas||document.querySelector('canvas'); const holder=c.parentElement;
  holder.style.cssText='position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999;background:#000';
  e.resize && e.resize(); window.dispatchEvent(new Event('resize')); return 1 })()`)
await sleep(600)
const rect = await evalJs(`(()=>{const c=window.__fastvfx_getEngine().canvas||document.querySelector('canvas');const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`)
const docInfo = await evalJs(`(()=>{const d=window.__fastvfx_store.S.doc;return JSON.stringify({duration:(d.camera&&d.camera.duration)||3})})()`)
const spanSec = Math.max(0.3, Math.min(6, JSON.parse(docInfo).duration || 3))
for (const wt of [0, 0.35, 0.7]) await evalJs(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)
await sleep(400)
for (let i = 0; i < frames; i++) {
  const t = +((i + 1) / frames * spanSec).toFixed(3)
  await evalJs(`(()=>{const {S}=window.__fastvfx_store;S.playing=false;S.time=${t};window.__fastvfx_getEngine().renderFrame(${t});return S.time})()`)
  await sleep(260)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const shot = await send('Page.captureScreenshot', opts)
  fs.writeFileSync(path.join(outDir, `${preset}_${String(i).padStart(2, '0')}.png`), Buffer.from(shot.data, 'base64'))
}
console.log('spanSec', spanSec, 'saved', frames, 'frames ->', outDir)
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
