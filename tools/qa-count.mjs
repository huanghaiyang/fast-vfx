// 统计当前特效里每个 quarks 系统的实时粒子数与可见性
// 用法: node tools/qa-count.mjs <url> <presetId> [t]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5273/'
const presetId = process.argv[3]
const t = Number(process.argv[4] || 2)
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_count_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  '--window-size=900,900', url], { stdio: 'ignore' })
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
await sleep(500)
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${t}; S.version++ })()`)
await sleep(900)
const out = await evalJs(`(()=>{ const E=window.__fastvfx_engine; return Array.from(E.runtimes.values()).map(r=>{
  const s=r.qs; return { id:r.id, hidden: !!r.qsHidden, hasQs: !!s, n: s&&s.particles? s.particles.length : -1,
    pos: r.picker? [r.picker.position.x.toFixed(2), r.picker.position.y.toFixed(2), r.picker.position.z.toFixed(2)] : null,
    scale: r.picker? r.picker.scale.x.toFixed(2) : null,
    emitRate: s&&s.emissionOverTime? s.emissionOverTime.value : null,
    dur: s? s.duration : null, loop: s? s.looping : null } }) })()`)
console.log(JSON.stringify(out, null, 1))
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
