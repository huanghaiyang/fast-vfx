#!/usr/bin/env node
// r46 · 坐实 idx17 灰白亮晕根因：Custom1 侧表同名桶配对错位 → x=250 曲线被 clamp 复用。
// 单会话做两态：A=product（现状），B=运行时把 idx17 的 uberfxCustom1.xTable 清零（等价 Custom1.x=0）。
// 输出 solo idx17 两帧 PNG + 运行时真值 JSON（doc.custom1 / xTable / GPU attribute）。
// 用法: T=2.0 node tools/qa-r46-c1-ab.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const preset = 'holy_trail'
const IDX = 17
const T = Number(process.env.T || 2.0)
const OUT = path.resolve(process.env.OUT || 'tmp-r46/c1-ab')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_c1ab_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1124,1124',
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 500))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1200)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(preset)}); return 1 })()`)
for (let w = 0; w < 40; w++) {
  const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`)
  if (n === 19) break
  await sleep(400)
}
await sleep(1500)

// 隐藏 UI + 正方形画布（同 qa-square 口径）
await ev(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false;S.rightOpen=false;S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach(e=>e.style.display='none');
  document.querySelectorAll('vite-error-overlay').forEach(e=>e.remove()); return 1 })()`)
const rect = await ev(`(()=>{ const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas');
  const h=c.parentElement; h.style.cssText='position:fixed;left:0;top:0;width:1024px;height:1024px;z-index:99999;background:#000';
  e.resize&&e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()`)
console.log('画布', JSON.stringify(rect))
await sleep(400)
for (const wt of [0, 0.35, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)

// solo idx17
const solo = await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
  d.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++;
  return {kept:1,name:d.objects[${IDX}].name,total:d.objects.length} })()`)
console.log('solo', JSON.stringify(solo))
await sleep(300)

const shot = async (name) => {
  await ev(`(()=>{const {S}=window.__fastvfx_store;S.playing=false;S.time=${T};window.__fastvfx_getEngine().renderFrame(${T});return 1})()`)
  await sleep(350)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const r = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(r.data, 'base64'))
  console.log('saved', f, fs.statSync(f).size)
}

// 读运行时真值（A 态）
const truth = await ev(`(()=>{
  const {S}=window.__fastvfx_store; const e=window.__fastvfx_getEngine();
  const rt=Array.from(e.runtimes.values())[${IDX}]; const qs=rt.qs;
  const c1=qs&&qs.uberfxCustom1;
  const xt=c1?Array.from(c1.xTable):null; const yt=c1?Array.from(c1.yTable):null;
  const docC1=S.doc.objects[${IDX}].custom1||null;
  return JSON.stringify({preset:'${preset}',idx:${IDX},name:S.doc.objects[${IDX}].name,
    docCustom1:docC1, xTableLen:xt?xt.length:0,
    xTableSample:xt?[xt[0],xt[8],xt[16],xt[24],xt[xt.length-1]].map(v=>+v.toFixed(4)):null,
    xTableMax:xt?+Math.max(...xt).toFixed(4):null,
    yTableMax:yt?+Math.max(...yt).toFixed(4):null,
    particleNum:qs?qs.particleNum:0});
})()`)
console.log('运行时真值 A:', truth)
fs.writeFileSync(path.join(OUT, 'truth.json'), truth)

await shot('A-product')

// B 态：把 idx17 的 xTable 清零（Custom1.x=0 → ×(0+1)=1，暗蓝应还原）
const clearR = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const rt=Array.from(e.runtimes.values())[${IDX}]; const qs=rt.qs;
  if(!qs||!qs.uberfxCustom1) return 'no c1';
  qs.uberfxCustom1.xTable.fill(0);
  return 'cleared len='+qs.uberfxCustom1.xTable.length;
})()`)
console.log('清零 xTable:', clearR)
await shot('B-no-custom1')

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
