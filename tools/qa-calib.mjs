// 标定：FastVFX 侧渲染一块 1×1 纯白 quad（URL ?calib 触发），方形画布截图。
// 用法：node tools/qa-calib.mjs <url> <out.png> [size]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5273/?calib'
const out = path.resolve(process.argv[3] || 'docs/calib-fastvfx.png')
const size = Number(process.argv[4] || 1024)

fs.mkdirSync(path.dirname(out), { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_calib_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  `--window-size=${size + 200},${size + 200}`, url], { stdio: 'ignore' })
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
  const mid = ++id; pending.set(mid, { res, rej })
  ws.send(JSON.stringify({ id: mid, method, params }))
})
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 200))
  return r.result?.value
}

await send('Runtime.enable')
for (let i = 0; i < 40; i++) {
  if (await evalJs('!!window.__fastvfx_engine')) break
  await sleep(500)
}
await sleep(1200)

// 把场景里所有特效对象藏掉，只留标定 quad（如果有默认文档的话）
await evalJs(`(()=>{ const s=window.__fastvfx_store; if(!s||!s.S.doc||!s.S.doc.objects) return 'no doc';
  for (const o of s.S.doc.objects) o.visible=false; s.S.version++;
  return s.S.doc.objects.length })()`)

const rect = await evalJs(`(()=>{
  const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas');
  const holder=c.parentElement; holder.style.cssText='position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999;background:#000';
  e.resize && e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,aspect:e.camera&&e.camera.aspect};
})()`)
console.log('画布', JSON.stringify(rect))
await sleep(800)

const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false,
  clip: { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 } })
fs.writeFileSync(out, Buffer.from(shot.data, 'base64'))
console.log('saved', out, fs.statSync(out).size)

ws.close(); child.kill(); await sleep(400)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
