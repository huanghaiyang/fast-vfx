// 临时诊断：打印引擎相机实际姿态，并把几个世界点投影成屏幕像素
import { spawn } from 'node:child_process'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5273/'
const presetId = process.argv[3]
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9600 + Math.floor(Math.random() * 90)
const profile = path.join(process.env.TEMP || '.', 'fvx_cam_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=900,900', url], { stdio: 'ignore' })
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 400))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_engine')) break; await sleep(500) }
await sleep(1500)
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); return 1 })()`)
await sleep(1200)
const out = await evalJs(`(()=>{
  const e=window.__fastvfx_engine; const cam=e.camera; const c=e.canvas;
  const w=c.clientWidth||1, h=c.clientHeight||1;
  const pts=[[0,-0.13,0],[0,-0.13,2.0],[0,-0.13,-2.0],[0,0.87,0]];
  const res=pts.map(p=>{ const v=new (cam.position.constructor)(p[0],p[1],p[2]).project(cam);
    return { p, x:+((v.x+1)/2*w).toFixed(0), y:+((1-v.y)/2*h).toFixed(0) }; });
  return { pos: cam.position.toArray().map(v=>+v.toFixed(3)), fov: cam.fov, aspect: +cam.aspect.toFixed(3),
    canvas:[w,h], rot: cam.rotation.toArray().map(v=>+(+v).toFixed?.(3)||v), pts: res,
    target: e.controls && e.controls.target.toArray().map(v=>+v.toFixed(3)) };
})()`)
console.log(JSON.stringify(out, null, 1))
ws.close(); child.kill(); await sleep(300)
try { require('node:fs').rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
