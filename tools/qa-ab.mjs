// 管线 A/B：同一文档，先 preset(raw gamma) 口径渲 8 帧，再切编辑口径（setUnityPreset(false)）渲 8 帧。
// 用法: node tools/qa-ab.mjs <url> <presetId> <rawDir> <editDir> [frames] [size] [span]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5275/?seed=1234'
const presetId = process.argv[3]
const rawDir = path.resolve(process.argv[4])
const editDir = path.resolve(process.argv[5])
const frames = Number(process.argv[6] || 8)
const size = Number(process.argv[7] || 1024)
const spanSec = Number(process.argv[8] || 2)
fs.mkdirSync(rawDir, { recursive: true })
fs.mkdirSync(editDir, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9400 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_ab_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, `--window-size=${size + 200},${size + 200}`, url], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
    page = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl)
  } catch {}
  if (!page) await sleep(500)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id)
    pending.delete(m.id)
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)
  }
}
const send = (method, params = {}) => new Promise((res, rej) => {
  const mid = ++id; pending.set(mid, { res, rej })
  ws.send(JSON.stringify({ id: mid, method, params }))
})
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40 && !await evalJs('!!window.__fastvfx_engine'); i++) await sleep(500)
await sleep(1500)
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); await new Promise(r=>setTimeout(r,400)); return 1 })()`)

await evalJs(`(()=>{
  const {S}=window.__fastvfx_store;
  S.leftOpen=false; S.rightOpen=false; S.toast='';
  ['.topbar','.timeline','.panel.left','.panel.right','.toast','.vp-overlay'].forEach((s)=>{
    document.querySelectorAll(s).forEach((el)=>{ el.style.display='none' })
  })
  return 1
})()`)
await sleep(300)
const rect = await evalJs(`(()=>{
  const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas')
  const holder=c.parentElement; holder.style.cssText='position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999;background:#000'
  e.resize && e.resize(); window.dispatchEvent(new Event('resize'))
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}
})()`)
await sleep(500)

async function shoot(dir, mode) {
  for (let i = 0; i < frames; i++) {
    const t = +((i + 1) / frames * spanSec).toFixed(3)
    await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${t}; S.version++; return S.time })()`)
    await sleep(650)
    const opts = { format: 'png', captureBeyondViewport: false }
    if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
    const shot = await send('Page.captureScreenshot', opts)
    fs.writeFileSync(path.join(dir, `${presetId}_${String(i).padStart(2, '0')}.png`), Buffer.from(shot.data, 'base64'))
  }
  console.log(mode, 'done')
}

const rawState = await evalJs('window.__fastvfx_engine.pipelineState()')
console.log('RAW', JSON.stringify(rawState))
await shoot(rawDir, 'raw')

await evalJs(`(()=>{ const e=window.__fastvfx_engine; e.setUnityPreset(false); e.sync(); return e.pipelineState() })()`)
await sleep(400)
const editState = await evalJs('window.__fastvfx_engine.pipelineState()')
console.log('EDIT', JSON.stringify(editState))
await shoot(editDir, 'edit')

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
