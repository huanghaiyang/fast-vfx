// 逐个系统单独渲染一张，定位「哪个系统画出了画面里的某个形状」
// 用法：node tools/qa-solo.mjs <url> <presetId> <outDir> <time> [w,h]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5273/'
const presetId = process.argv[3]
const outDir = path.resolve(process.argv[4] || 'docs/solo')
const time = Number(process.argv[5] || 1)
const [w, h] = (process.argv[6] || '1024,1024').split(',').map(Number)

fs.mkdirSync(outDir, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_solo_' + Date.now())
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 200))
  return r.result?.value
}

await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_engine')) break; await sleep(500) }
await sleep(1500)

await evalJs(`(async()=>{ const {A} = window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); })()`)
await sleep(600)
const names = await evalJs(`(()=>{ const {S}=window.__fastvfx_store; return S.doc.objects.map(o=>o.name) })()`)
const rect = await evalJs(`(()=>{ const c=document.querySelector('canvas'); const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height} })()`)

for (let i = 0; i < names.length; i++) {
  const nm = names[i]
  await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc; const nm=${JSON.stringify(nm)};
    d.objects.forEach(o=>{ o.visible = o.name === nm }); S.playing=false; S.time=${time}; S.version++; })()`)
  await sleep(900)
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1 } })
  const f = path.join(outDir, `${String(i).padStart(2, '0')}_${String(nm).replace(/[^A-Za-z0-9_]/g, '_')}.png`)
  fs.writeFileSync(f, Buffer.from(shot.data, 'base64'))
  console.log('saved', path.basename(f))
}

ws.close(); child.kill(); await sleep(400)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
