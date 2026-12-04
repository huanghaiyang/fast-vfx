#!/usr/bin/env node
// r44 · 单会话逐层 solo：在【指定绝对时刻 T】上逐层只留一层并截图。
// 用途：200ms 网格定位到某时刻有差异后，把这个时刻摊成 24 层联系表，
// 直接看残留/点阵/竖块来自哪一层，而不必启动 24 次 Chrome。
// 用法: T=4.4 node tools/qa-r44-solo-tail.mjs rock_pulsing_wall
// env: T(绝对秒) OUT(输出目录) SIZE(默认512) BASE_URL EXPECTED_OBJECTS
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const preset = process.argv[2] || 'rock_pulsing_wall'
const T = Number(process.env.T || 4.4)
const OUT = path.resolve(process.env.OUT || 'tmp-r44/tail-solo')
const size = Number(process.env.SIZE || 512)
const expected = Number(process.env.EXPECTED_OBJECTS) || 0
fs.mkdirSync(OUT, { recursive: true })

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_solo_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, `--window-size=${size + 200},${size + 200}`,
  `${process.env.BASE_URL || 'http://127.0.0.1:5275/'}?seed=1234`], { stdio: 'ignore' })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl) } catch {}
  if (!page) await sleep(500)
}
if (!page) { console.error('chrome 未就绪'); process.exit(1) }
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) } }
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1200)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(preset)}); return 1 })()`)
await sleep(2500)

const N = Number(await ev(`(()=>window.__fastvfx_store.S.doc.objects.length)()`))
console.log('对象数', N, '时刻 T =', T)
if (expected && N !== expected) console.log('  警告：与 EXPECTED_OBJECTS 不符', expected)

await ev(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false; S.rightOpen=false; S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach(el=>el.style.display='none');
  const e=window.__fastvfx_getEngine(); const c=e.canvas||document.querySelector('canvas'); const h=c.parentElement;
  h.style.cssText='position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999;background:#000';
  e.resize&&e.resize(); window.dispatchEvent(new Event('resize')); return 1 })()`)
await sleep(500)
const rect = await ev(`(()=>{const c=window.__fastvfx_getEngine().canvas||document.querySelector('canvas');const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`)
for (const wt of [0, 0.35, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)
await sleep(400)

for (let i = 0; i < N; i++) {
  await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
    d.objects.forEach((o,j)=>{o.visible=(j===${i})}); S.version++;
    S.playing=false; S.time=${T}; window.__fastvfx_getEngine().renderFrame(${T}); return 1 })()`)
  await sleep(160)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const shot = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, `idx${String(i).padStart(2, '0')}.png`)
  fs.writeFileSync(f, Buffer.from(shot.data, 'base64'))
  if (i % 6 === 0) console.log('  saved', i, fs.statSync(f).size)
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ preset, T, N, size }, null, 2))
console.log('DONE', N, '层 ->', OUT)
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
