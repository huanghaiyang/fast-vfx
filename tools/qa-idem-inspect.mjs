// 同进程同 t 两次 renderFrame 前后的内部状态快照比对：定位每次递增/漂移的状态。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.argv[2] || 'http://127.0.0.1:5273'
const presetId = process.argv[3] || 'character_speed_buff_loop'
const size = 1024
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_insp_' + Date.now())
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
const evalJs = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result?.value }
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

const SNAP = `(()=>{
  const e=window.__fastvfx_engine; const out=[];
  for (const [id, rt] of e.runtimes) {
    const qs=rt.qs; if (!qs) continue;
    const beh=qs.behaviors.map(b=>({t:b.type, el:Math.round((b.elapsed||0)*1e6)/1e6, du:Math.round((b.duration||0)*1e6)/1e6, tm:Math.round((b.time||0)*1e6)/1e6}));
    let trailLen=0, alive=0, h=0;
    for (const p of qs.particles) { if (p.dead) continue; alive++; if (p.previous) trailLen+=p.previous.length;
      h=(h*31+(p.position.x*1e3|0)+(p.position.y*1e3|0)+(p.position.z*1e3|0)+(p.age*1e3|0)+(p.life*1e3|0))>>>0; }
    const map=qs.material&&qs.material.uniforms&&qs.material.uniforms.map&&qs.material.uniforms.map.value;
    out.push({id, n:qs.particleNum, alive, trailLen, h, beh, off:map?[map.offset.x,map.offset.y]:null});
  }
  return out
})()`

const t = 5.005
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${t}; return 1 })()`)
await evalJs(`window.__fastvfx_engine.renderFrame(${t})`)
const s1 = await evalJs(SNAP)
await evalJs(`window.__fastvfx_engine.renderFrame(${t})`)
const s2 = await evalJs(SNAP)

const img = await evalJs(`(()=>{ const e=window.__fastvfx_engine; const c=e.viewCanvas; const g=document.createElement('canvas'); g.width=c.width; g.height=c.height; const x=g.getContext('2d',{willReadFrequently:true}); x.drawImage(c,0,0); return Array.from(x.getImageData(0,0,g.width,g.height).data) })()`)

console.log('=== 快照比对 (round1 vs round2) ===')
for (let i = 0; i < s1.length; i++) {
  const a = s1[i], b = s2[i]
  const drift = []
  if (a.n !== b.n) drift.push(`particleNum ${a.n}→${b.n}`)
  if (a.alive !== b.alive) drift.push(`alive ${a.alive}→${b.alive}`)
  if (a.trailLen !== b.trailLen) drift.push(`trailLen ${a.trailLen}→${b.trailLen}`)
  if (a.h !== b.h) drift.push(`posHash ${a.h}→${b.h}`)
  if (JSON.stringify(a.beh) !== JSON.stringify(b.beh)) drift.push(`beh ${JSON.stringify(a.beh)}→${JSON.stringify(b.beh)}`)
  if (JSON.stringify(a.off) !== JSON.stringify(b.off)) drift.push(`off ${JSON.stringify(a.off)}→${JSON.stringify(b.off)}`)
  console.log(`${a.id} alive=${a.alive}/${b.alive} trail=${a.trailLen}/${b.trailLen} hash=${a.h}/${b.h} ${drift.length ? 'DRIFT: ' + drift.join(' | ') : 'OK'}`)
}

// 第二次抓帧的像素差（与 round1 画面重取需要 round1 图，这里只报 round2 内部哈希）
console.log('readback px:', img.length / 4)
ws.close(); child.kill(); await sleep(300)
process.exit(0)
