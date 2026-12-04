#!/usr/bin/env node
// r47 · 坐实坐标系手性错误：Unity 左手系相机/世界坐标导入 three 右手系时 X 未取反。
// 数学：Unity LookRotation right = cross(up, forward)，three lookAt right = cross(forward, up)，
//       二者恰好反号、up 同向 → 画面 X 镜像、Y 不变。实测 centroidDx≈+0.096 / centroidDy≈0。
// 单会话两态：A=现状（camera.x=+9.09），B=相机 X 取反（camera.x=-9.09）。
// 输出全幅两帧 PNG + 双边相机真值 JSON。用法: T=2.0 node tools/qa-r47-cam-hand.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const preset = 'holy_trail'
const T = Number(process.env.T || 2.0)
const OUT = path.resolve(process.env.OUT || 'tmp-r47/cam-hand')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_camhand_' + Date.now())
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

// 隐藏 UI + 正方形画布（同 qa-square / c1-ab 口径）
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

const camTruth = async () => ev(`(()=>{ const {S}=window.__fastvfx_store; const e=window.__fastvfx_getEngine();
  const c=e.camera; const V=c.position.constructor;
  const proj=(p)=>{const v=new V(p[0],p[1],p[2]).project(c);return [+((v.x+1)/2).toFixed(4),+((1-v.y)/2).toFixed(4)]};
  return JSON.stringify({ docCam:JSON.parse(JSON.stringify(S.doc.camera)),
    camPos:c.position.toArray().map(v=>+v.toFixed(4)), target:e.controls.target.toArray().map(v=>+v.toFixed(4)),
    fov:c.fov, aspect:+c.aspect.toFixed(4),
    projAtZ0:proj([0,0,0]), projAtZminus1:proj([0,0,-1.01]), projAtZ10:proj([0,0,10.64]),
    rotY:+c.rotation.y.toFixed(4) }); })()`)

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

const A = await camTruth()
console.log('A 相机真值:', A)
fs.writeFileSync(path.join(OUT, 'A-cam.json'), A)
await shot('A-current')

// B 态：Unity 左手系 → three 右手系，X 取反（相机与目标同源，物体 x 多为 0）
const B = await ev(`(()=>{
  const {S}=window.__fastvfx_store; const e=window.__fastvfx_getEngine();
  const old=S.doc.camera.position[0];
  S.doc.camera.position[0]=-old;
  e.controls.enableDamping=false;
  e.applyCamera(true);
  return JSON.stringify({changedFrom:old,changedTo:-old});
})()`)
console.log('注入 B:', B)
await sleep(300)
const Bcam = await camTruth()
console.log('B 相机真值:', Bcam)
fs.writeFileSync(path.join(OUT, 'B-cam.json'), Bcam)
await shot('B-mirror-x')

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
