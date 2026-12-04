// 方形画布关键帧抓取：把 3D 视口强制成 size×size 的正方形再截图，
// 这样和 Unity 的方形参考渲染可以做统一的像素/亮度对比（之前一直用 412×655 竖条对比，比例是错的）。
// 用法：node tools/qa-square.mjs <url> <presetId> <outDir> <frames> [size] [span] [soloName]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

// 默认携带 seed=1234，保证跨进程抓帧确定性；--seed <n> 可覆盖
const seedIdx = process.argv.findIndex((a) => a === '--seed')
const seed = seedIdx >= 0 ? process.argv[seedIdx + 1] : '1234'
const appendSeed = (u) => (/[?&]seed=/.test(u) ? u : `${u}${u.includes('?') ? '&' : '?'}seed=${encodeURIComponent(seed)}`)
const url = appendSeed(process.argv[2] || 'http://127.0.0.1:5273/')
const presetId = process.argv[3]
const outDir = path.resolve(process.argv[4])
const frames = Number(process.argv[5] || 10)
const size = Number(process.argv[6] || 1024)
const spanArg = process.argv[7] ? Number(process.argv[7]) : null
const soloName = process.argv[8] || null

fs.mkdirSync(outDir, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_sq_' + Date.now())
const child = spawn(
  CHROME,
  ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
   '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, `--window-size=${size + 200},${size + 200}`, url],
  { stdio: 'ignore' }
)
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
const send = (method, params = {}) =>
  new Promise((res, rej) => {
    const mid = ++id
    pending.set(mid, { res, rej })
    ws.send(JSON.stringify({ id: mid, method, params }))
  })

const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300))
  return r.result?.value
}

await send('Runtime.enable')
for (let i = 0; i < 40; i++) {
  if (await evalJs('!!window.__fastvfx_engine')) break
  await sleep(500)
}
await sleep(1500)

const span = await evalJs(`(async()=>{
  const {A,S} = window.__fastvfx_store;
  await A.initUnityLibrary();
  const d = await A.loadUnityPreset(${JSON.stringify(presetId)});
  await new Promise(r=>setTimeout(r,400));
  const doc = S.doc || d;
  return { dur: doc && doc.duration ? doc.duration : 3, objects: doc && doc.objects ? doc.objects.length : 0 };
})()`)
console.log('载入', JSON.stringify(span))
const spanSec = spanArg || Math.max(0.3, Math.min(6, span?.dur || 3))

if (soloName) {
  const r = await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc; let n=0;
    for (const o of d.objects) { const keep = String(o.name).indexOf(${JSON.stringify(soloName)}) >= 0; if (keep) n++; o.visible = keep }
    S.version++; return { kept: n, total: d.objects.length } })()`)
  console.log('solo', JSON.stringify(r))
  await sleep(400)
}

// 隐藏整层编辑器 UI（顶栏 / 左右面板 / 时间轴 / 提示条 / 视口 HUD）：
// 这些 DOM 覆层的布局、hover、FPS 读数跨进程不稳定，混进截图会造成与粒子无关的逐像素差。
await evalJs(`(()=>{
  const {S}=window.__fastvfx_store;
  S.leftOpen=false; S.rightOpen=false; S.toast='';
  const sel=['.topbar','.timeline','.panel.left','.panel.right','.toast','.vp-overlay'];
  document.querySelectorAll(sel.join(',')).forEach((el)=>{ el.style.display='none' });
  // Vite HMR 错误覆层（自定义元素 + shadow DOM），构建抖动时会被录进截图，直接移除。
  document.querySelectorAll('vite-error-overlay').forEach((el)=>el.remove());
  return 1
})()`)
await sleep(300)

// 把画布父容器钉成正方形并置顶，触发引擎 resize() → renderer/composer/camera.aspect 全部改成 1:1
const rect = await evalJs(`(()=>{
  const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas');
  const holder=c.parentElement; holder.style.cssText='position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999;background:#000';
  holder.setAttribute('data-qa','1');
  document.querySelectorAll('.vp-overlay').forEach((el)=>{ el.style.display='none' })
  e.resize && e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,aspect:e.camera&&e.camera.aspect};
})()`)
console.log('画布', JSON.stringify(rect))
await sleep(500)

// 预热：编译 shader、上传贴图/缓冲，避免首帧抓到未就绪的 GL 状态（采集侧，不改模拟）。
for (const wt of [0, 0.35, 0.7]) {
  await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.time=${wt}; window.__fastvfx_getEngine().renderFrame(${wt}); return 1 })()`)
}
await sleep(500)

for (let i = 0; i < frames; i++) {
  const t = +((i + 1) / frames * spanSec).toFixed(3)
  await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${t}; window.__fastvfx_getEngine().renderFrame(${t}); return S.time })()`)
  await sleep(300)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const shot = await send('Page.captureScreenshot', opts)
  const f = path.join(outDir, `${presetId}_${String(i).padStart(2, '0')}.png`)
  fs.writeFileSync(f, Buffer.from(shot.data, 'base64'))
  console.log('saved', f, fs.statSync(f).size)
}

ws.close()
child.kill()
await sleep(500)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
