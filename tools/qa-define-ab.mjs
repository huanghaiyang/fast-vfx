// 批次材质 define 的 A/B 抓帧：同一会话里先抓一帧，再按 --drop=UBERFX_DISSOLVE 摘掉 define
// 重编译材质再抓一帧，用来判定某个着色链路（如 erosion / fresnel）在画面上的定量影响。
// 用法：node tools/qa-define-ab.mjs <preset> <outDir> <soloIndex> <dropDefines> [time]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const preset = process.argv[2]
const outDir = path.resolve(process.argv[3])
const idx = Number(process.argv[4])
const drop = (process.argv[5] || '').split(',').filter(Boolean)
const time = Number(process.argv[6] || 2.25)
const size = 1024
fs.mkdirSync(outDir, { recursive: true })

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_def_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, `--window-size=${size + 200},${size + 200}`,
  `${process.env.BASE_URL || 'http://127.0.0.1:5277/'}?seed=1234`], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl) } catch {}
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
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(preset)}) })()`)
await sleep(2500)
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc; d.objects.forEach((o,i)=>{ o.visible = i===${idx} }); S.version++; return 1 })()`)
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false; S.rightOpen=false; S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach((el)=>{ el.style.display='none' });
  const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas'); const holder=c.parentElement;
  holder.style.cssText='position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999;background:#000';
  e.resize && e.resize(); window.dispatchEvent(new Event('resize')); return 1 })()`)
await sleep(600)

const shot = async (tag) => {
  await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${time}; window.__fastvfx_getEngine().renderFrame(${time}); return S.time })()`)
  await sleep(300)
  const s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  fs.writeFileSync(path.join(outDir, `${tag}.png`), Buffer.from(s.data, 'base64'))
}

await shot('before')
const r = await evalJs(`(()=>{ const e=window.__fastvfx_getEngine(); const bs=(e.quarks&&e.quarks.batches)||[]; const drop=${JSON.stringify(drop)}; let hit=0;
  for(const b of bs){ const m=b.material; if(!m||!m.defines) continue; for(const k of drop){ if(k in m.defines){ delete m.defines[k]; hit++ } } m.needsUpdate=true }
  return { batches: bs.length, hit } })()`)
console.log('摘 define', JSON.stringify(r))
await sleep(1500)
await shot('after')
ws.close(); child.kill(); await sleep(400)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
