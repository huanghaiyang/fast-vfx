#!/usr/bin/env node
// r46 · 修复验收：① 逐系统参数级精确比对（运行时 doc.custom1 vs Unity 全量真值）
// ② 同会话像素 A/B：product（idx 精确配对，暗蓝）↔ 运行时注入旧 x=250 曲线（复现灰白）
// ③ solo idx17 抓帧 + 全幅 t=2.0 抓帧。
// 用法: node tools/qa-r46-verify.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const preset = 'holy_trail'
const IDX = 17
const T = 2.0
const OUT = path.resolve('tmp-r46/verify')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_r46v_' + Date.now())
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

const shot = async (name, t) => {
  await ev(`(()=>{const {S}=window.__fastvfx_store;S.playing=false;S.time=${t};window.__fastvfx_getEngine().renderFrame(${t});return 1})()`)
  await sleep(350)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const r = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(r.data, 'base64'))
  console.log('saved', f, fs.statSync(f).size)
}

// ① 逐系统参数真值（19 系统）：doc.custom1.x.multiplier + qs.uberfxCustom1.xTableMax
const truth = await ev(`(()=>{
  const {S}=window.__fastvfx_store; const e=window.__fastvfx_getEngine();
  const rts=Array.from(e.runtimes.values());
  return JSON.stringify(S.doc.objects.map((o,i)=>{
    const c1=o.custom1||null; const qs=rts[i]&&rts[i].qs; const xt=qs&&qs.uberfxCustom1?qs.uberfxCustom1.xTable:null;
    return {idx:i,name:o.name,size:o.sizeBase,
      docXMode:c1&&c1.x?c1.x.mode:null, docXMult:c1&&c1.x?c1.x.multiplier:null,
      docXKeys:c1&&c1.x?c1.x.keys:null, enabled:c1?c1.enabled:false,
      xTableMax:xt?+Math.max(...xt).toFixed(4):null, xTableMin:xt?+Math.min(...xt).toFixed(4):null};
  }));
})()`)
fs.writeFileSync(path.join(OUT, 'systems-truth.json'), truth)
console.log('逐系统真值 ->', path.join(OUT, 'systems-truth.json'))

// ② 全幅 t=2.0（product）
await shot('full-product-t2', T)

// ③ solo idx17：A=product，B=注入旧 x=250 曲线（复现 r46 修复前）
await ev(`(()=>{ const {S}=window.__fastvfx_store; S.doc.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++; return 1 })()`)
await sleep(300)
await shot('idx17-A-fixed', T)

const inject = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const rt=Array.from(e.runtimes.values())[${IDX}]; const qs=rt.qs;
  if(!qs) return 'no qs';
  // 修复后 idx17 已无 Custom1 表（Unity 语义 x=0）。同会话构造一份旧侧表误配的
  // Curve(mult=250, 1→0) 表挂上，复现 r46 修复前的 ×(250+1) 灰白亮晕。
  const was = qs.uberfxCustom1 ? 'present' : 'absent';
  const n=33, xt=new Float32Array(n), yt=new Float32Array(n);
  for(let i=0;i<n;i++) xt[i]=250*(1-i/(n-1));
  qs.uberfxCustom1={xTable:xt,yTable:yt};
  return 'injected x=250..0 len='+n+' (before='+was+')';
})()`)
console.log('注入旧 x=250:', inject)
await shot('idx17-B-legacy', T)

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
