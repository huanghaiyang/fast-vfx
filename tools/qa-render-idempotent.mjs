// 最小复现：同进程同 t 连续 renderFrame N 次，每次读回画布哈希 + 存 PNG，比对与第 1 次的 diffPx。
// 用法: node tools/qa-render-idempotent.mjs [baseUrl] [presetId] [frames] [size]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.argv[2] || 'http://127.0.0.1:5273'
const presetId = process.argv[3] || 'character_speed_buff_loop'
const ROUNDS = Number(process.argv[4] || 5)
const size = Number(process.argv[5] || 1024)
const OUT = path.resolve('.vfx/tmp/evidence-render-idem')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_ri_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  `--window-size=${size + 200},${size + 200}`, `${BASE}/?seed=1234`], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((x) => x.type === 'page' && x.webSocketDebuggerUrl) } catch {}
  if (!page) await sleep(500)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) } }
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const evalJs = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result?.value }
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_engine')) break; await sleep(500) }
await sleep(1500)
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); })()`)
await sleep(1500)
await evalJs(`(()=>{
  const {S}=window.__fastvfx_store;
  S.leftOpen=false; S.rightOpen=false; S.toast='';
  ['.topbar','.timeline','.panel.left','.panel.right','.toast','.vp-overlay'].forEach((s)=>document.querySelectorAll(s).forEach((el)=>el.style.display='none'));
  const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas');
  c.parentElement.style.cssText='position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999;background:#000';
  e.resize && e.resize(); window.dispatchEvent(new Event('resize'));
  return 1
})()`)
await sleep(500)

const TS = [1.251, 5.005, 10.01]
const hashOf = (a) => { let h = 0; for (let i = 0; i < a.length; i += 4) h = (h * 31 + a[i] + a[i+1] + a[i+2]) >>> 0; return h }
const shotPng = async (t, tag) => {
  const url = await evalJs(`(()=>{ return window.__fastvfx_engine.viewCanvas.toDataURL('image/png') })()`)
  fs.writeFileSync(path.join(OUT, `t${t}-${tag}.png`), Buffer.from(url.split(',')[1], 'base64'))
}
for (const t of TS) {
  const base = await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const e=window.__fastvfx_engine; S.playing=false; S.time=${t}; e.renderFrame(${t});
    const c=e.viewCanvas; const g=document.createElement('canvas'); g.width=c.width; g.height=c.height; const x=g.getContext('2d',{willReadFrequently:true}); x.drawImage(c,0,0); return Array.from(x.getImageData(0,0,g.width,g.height).data) })()`)
  await shotPng(t, 'r1')
  console.log(`t=${t} round1 hash=${hashOf(base)} px=${base.length / 4}`)
  for (let k = 2; k <= ROUNDS; k++) {
    const cur = await evalJs(`(()=>{ const e=window.__fastvfx_engine; e.renderFrame(${t});
      const c=e.viewCanvas; const g=document.createElement('canvas'); g.width=c.width; g.height=c.height; const x=g.getContext('2d',{willReadFrequently:true}); x.drawImage(c,0,0); return Array.from(x.getImageData(0,0,g.width,g.height).data) })()`)
    let diff = 0, maxd = 0
    for (let i = 0; i < base.length; i += 4) {
      const d = Math.max(Math.abs(base[i]-cur[i]), Math.abs(base[i+1]-cur[i+1]), Math.abs(base[i+2]-cur[i+2]))
      if (d > 2) diff++; maxd = Math.max(maxd, d)
    }
    if (k === 2) await shotPng(t, 'r2')
    console.log(`t=${t} round${k} hash=${hashOf(cur)} diffPx(>2)=${diff} maxCh=${maxd}`)
  }
}
ws.close(); child.kill(); await sleep(300)
process.exit(0)
