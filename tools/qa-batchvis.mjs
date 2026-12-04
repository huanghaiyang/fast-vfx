// 逐个 quarks batch 单独可见并截图，用于判断某个批次到底画没画东西
// 用法: node tools/qa-batchvis.mjs <url> <presetId> <outDir> <t> [w,h]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5273/'
const presetId = process.argv[3]
const outDir = path.resolve(process.argv[4] || 'docs/batchvis')
const t = Number(process.argv[5] || 2.5)
const [w, h] = (process.argv[6] || '900,900').split(',').map(Number)

fs.mkdirSync(outDir, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_bvis_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  `--window-size=${w},${h}`, url], { stdio: 'ignore' })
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
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) }
}
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_engine')) break; await sleep(500) }
await sleep(1200)
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); })()`)
await sleep(600)
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${t}; S.version++ })()`)
await sleep(900)

const rect = await evalJs(`(()=>{ const c=document.querySelector('canvas'); const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height} })()`)
const n = await evalJs(`window.__fastvfx_engine.quarks.children.length`)
console.log('batches', n)
for (let i = 0; i < n; i++) {
  const info = await evalJs(`(()=>{ const q=window.__fastvfx_engine.quarks; q.children.forEach((c,j)=>{ c.visible = j===${i} });
    const m=q.children[${i}].material||{}; const u=m.uniforms||{}; const mt=u.map&&u.map.value;
    return { map: mt&&mt.image&&mt.image.src? mt.image.src.split('/').pop(): null, defs:Object.keys(m.defines||{}).filter(k=>k.indexOf('UBERFX')>=0) } })()`)
  await sleep(500)
  let shot
  try {
    shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { ...rect, scale: 1 } })
  } catch (e) {
    console.log('shot error', e.message)
    continue
  }
  const f = path.join(outDir, `batch_${i}.png`)
  fs.writeFileSync(f, Buffer.from(shot.data, 'base64'))
  console.log('saved', path.basename(f), JSON.stringify(info), fs.statSync(f).size)
}
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
