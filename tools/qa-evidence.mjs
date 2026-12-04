// 验收证据采集：5275 上载入 character_speed_buff_loop（?seed=1234），
// 采全幅 8 帧 + 四层 solo 各 8 帧，PNG 落到 tmp-capture-ours/，供 qa-lum / qa-bbox 比对。
// 用法：node tools/qa-evidence.mjs [baseUrl]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const baseUrl = process.argv[2] || 'http://127.0.0.1:5275/?seed=1234'
const PRESET = 'character_speed_buff_loop'
const OUT = path.resolve(process.argv[3] || './tmp-capture-ours')
const FRAMES = 8
const SOLO = (process.argv[4] || [
  'Wind_Blade_Pickbook_Add',
  'Desat_Ice_Shockwave_wide_add_Soft_1',
  'CS_Trail_Wind_soft',
  'FuzzAlpha'
].join(',')).split(',').map(s=>s.trim()).filter(Boolean)

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(path.join(OUT, 'full'), { recursive: true })

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9700 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_ev_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  '--window-size=1024,1024', baseUrl], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let page
for (let i = 0; i < 40 && !page; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
    page = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl)
  } catch {}
  if (!page) await sleep(500)
}
if (!page) { console.error('chrome 未就绪'); process.exit(1) }

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id); pending.delete(m.id)
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)
  }
}
const send = (method, params = {}) => new Promise((res, rej) => {
  const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params }))
})
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300))
  return r.result?.value
}

await send('Runtime.enable')
// 抓帧口径：固定 1024×1024、deviceScaleFactor=1，避免 headless 默认视口/容器比例
// 把 canvas 拉成非方形（旧帧 412×655，相机 aspect≠1，cover/bbox/meanLum 与 Unity 1024 不可比）。
await send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 1024, deviceScaleFactor: 1, mobile: false, fitWindow: false })
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_store')) break; await sleep(500) }
await sleep(1200)

await evalJs(`(async()=>{ const {A} = window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(PRESET)}); })()`)
await sleep(2500)

// 强制方形布局并触发 engine.resize()；探针打印 canvas 像素尺寸与相机 aspect，必须 === 1024 / 1。
const square = await evalJs(`(()=>{
  const E = window.__fastvfx_getEngine()
  const c = E.viewCanvas
  const p = c.parentElement
  p.style.width = '1024px'; p.style.height = '1024px'; p.style.flex = 'none'
  c.style.width = '1024px'; c.style.height = '1024px'
  E.resize()
  return { canvasW: c.width, canvasH: c.height, aspect: +E.camera.aspect.toFixed(4),
    parentW: p.clientWidth, parentH: p.clientHeight, dpr: window.devicePixelRatio }
})()`)
console.log('square probe:', JSON.stringify(square))

const duration = await evalJs('window.__fastvfx_store.S.doc.duration')
const names = await evalJs('window.__fastvfx_store.S.doc.objects.map(o=>o.name)')
console.log('objects:', JSON.stringify(names))

async function captureFrame(dir, idx) {
  const t = (duration * idx) / (FRAMES - 1)
  await evalJs(`window.__fastvfx_getEngine().renderFrame(${t})`)
  const data = await evalJs('window.__fastvfx_getEngine().viewCanvas.toDataURL("image/png")')
  const b64 = String(data).split(',')[1]
  fs.writeFileSync(path.join(dir, `frame_${String(idx).padStart(2, '0')}.png`), Buffer.from(b64, 'base64'))
}

for (let i = 0; i < FRAMES; i++) await captureFrame(path.join(OUT, 'full'), i)
console.log('full frames done')

for (const target of SOLO) {
  const dir = path.join(OUT, 'solo', target.replace(/[^A-Za-z0-9_]/g, '_'))
  fs.mkdirSync(dir, { recursive: true })
  await evalJs(`(()=>{ const {S} = window.__fastvfx_store; S.doc.objects.forEach(o=>{ o.visible = o.name === ${JSON.stringify(target)} }); window.__fastvfx_getEngine().sync(); })()`)
  await sleep(900)
  await evalJs('window.__fastvfx_getEngine().resize()')
  for (let i = 0; i < FRAMES; i++) await captureFrame(dir, i)
  console.log('solo done:', target)
}

ws.close(); child.kill(); await sleep(400)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
