// 同进程同帧双抓：判断 1024² 残留差是「同进程重绘/截图不确定」还是「跨进程 GPU 微差」。
// 每个帧：seek → sleep → 截图 A；再 renderFrame 同 t → 短等 → 截图 B；同时读两次画布像素哈希。
// 用法: node tools/qa-sameframe.mjs <url> <presetId> <outDir> [frames] [size] [span]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5275/?seed=1234'
const presetId = process.argv[3]
const outDir = path.resolve(process.argv[4])
const frames = Number(process.argv[5] || 8)
const size = Number(process.argv[6] || 1024)
const spanSec = Number(process.argv[7] || 10.01)
fs.mkdirSync(path.join(outDir, 'a'), { recursive: true })
fs.mkdirSync(path.join(outDir, 'b'), { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_sf_' + Date.now())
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
await sleep(1500)
const loaded = await evalJs(`(async()=>{
  const {A,S}=window.__fastvfx_store;
  await A.initUnityLibrary();
  await A.loadUnityPreset(${JSON.stringify(presetId)});
  for (let i=0;i<40 && S.doc.objects.length!==11;i++) await new Promise(r=>setTimeout(r,250));
  return { name: S.doc.name, objects: S.doc.objects.length, toast: S.toast, unityLib: !!S.unityLib }
})()`)
console.log('载入', JSON.stringify(loaded))
await sleep(800)
await evalJs(`(()=>{
  const {S}=window.__fastvfx_store;
  S.leftOpen=false; S.rightOpen=false; S.toast='';
  ['.topbar','.timeline','.panel.left','.panel.right','.toast','.vp-overlay'].forEach((s)=>{ document.querySelectorAll(s).forEach((el)=>{ el.style.display='none' }) })
  const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas');
  c.parentElement.style.cssText='position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999;background:#000';
  e.resize && e.resize(); window.dispatchEvent(new Event('resize'))
  return 1
})()`)
await sleep(500)

const rect = await evalJs(`(()=>{ const c=window.__fastvfx_engine.canvas||document.querySelector('canvas'); const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()`)

async function readHash() {
  return evalJs(`(()=>{
    const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas');
    const off=document.createElement('canvas'); off.width=c.width; off.height=c.height;
    const g=off.getContext('2d'); g.drawImage(c,0,0); const d=g.getImageData(0,0,off.width,off.height).data;
    let h=0; for(let i=0;i<d.length;i+=37){ h=(h*31+d[i]+d[i+1]+d[i+2])>>>0 } return {w:off.width,h:off.height,hash:h}
  })()`)
}

for (let i = 0; i < frames; i++) {
  const t = +((i + 1) / frames * spanSec).toFixed(3)
  await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${t}; S.version++; return S.time })()`)
  await sleep(650)
  const shotA = await send('Page.captureScreenshot', { format: 'png', clip: { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 } })
  fs.writeFileSync(path.join(outDir, 'a', `${presetId}_${String(i).padStart(2, '0')}.png`), Buffer.from(shotA.data, 'base64'))
  const hashA = await readHash()
  // 同进程内重绘同帧，再抓一次
  await evalJs(`(()=>{ const e=window.__fastvfx_engine; e.renderFrame(${t}); return 1 })()`)
  await sleep(150)
  const shotB = await send('Page.captureScreenshot', { format: 'png', clip: { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 } })
  fs.writeFileSync(path.join(outDir, 'b', `${presetId}_${String(i).padStart(2, '0')}.png`), Buffer.from(shotB.data, 'base64'))
  const hashB = await readHash()
  console.log(`frame ${i} t=${t} canvasHash A=${hashA.hash} B=${hashB.hash} ${hashA.hash === hashB.hash ? 'SAME' : 'DIFF'}`)
}
ws.close(); child.kill(); await sleep(300)
process.exit(0)
