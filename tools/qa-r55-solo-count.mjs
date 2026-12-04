#!/usr/bin/env node
// r55 / P2-2 · solo 锁定 idx19/21 ↔ Stretch 批次对应 + 运行时粒子数 + emission 消费字段（只读）。
import { spawn } from 'node:child_process'
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9920 + Math.floor(Math.random() * 50)
const profile = (process.env.TEMP || '.') + '/fvx_sc_' + Date.now()
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=800,800',
  'http://127.0.0.1:5275/?seed=1234'], { stdio: 'ignore' })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl) } catch {}
  if (!page) await sleep(500)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0; const pending = new Map()
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res } = pending.get(m.id); pending.delete(m.id); res(m.result) } }
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, { res }); ws.send(JSON.stringify({ id: mid, method, params })) })
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.value }
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1000)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset('rock_pulsing_wall'); return 1 })()`)
for (let w = 0; w < 40; w++) { const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`); if (n === 24) break; await sleep(400) }
await sleep(1500)
const out = {}
for (const solo of [19, 21]) {
  await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
    d.objects.forEach((o,i)=>o.visible=(i===${solo})); S.version++; return 1 })()`)
  await ev(`(()=>{window.__fastvfx_getEngine().renderFrame(0);return 1})()`)
  await sleep(200)
  for (const t of [0.625, 1.875, 3.125]) {
    for (const w of [t * 0.35, t * 0.7]) await ev(`(()=>{window.__fastvfx_getEngine().renderFrame(${w});return 1})()`)
    const d = await ev(`(()=>{
      const e=window.__fastvfx_getEngine(); const bs=e.quarks.batches;
      const rec={};
      bs.forEach((b,i)=>{
        const st=(b.settings&&b.settings.rendererEmitterSettings)||{};
        const rm=b.settings?String(b.settings.renderMode):null;
        if(rm==='StretchedBillBoard'||rm==='1'){
          const g=b.geometry;
          rec['b'+i]={ls:st.lengthFactor, n:g?g.instanceCount:0};
        }
      });
      return JSON.stringify(rec);
    })()`)
    out[`solo${solo}_t${t}`] = JSON.parse(d || '{}')
  }
}
const emis = await ev(`(()=>{ const {S}=window.__fastvfx_store;
  return JSON.stringify([7,9,19,21].map(i=>{const o=S.doc.objects[i]; const e=o.emit||o.emission||{};
    return {i, name:o.name, rate:e.rate, maxCount:e.maxCount, maxParticles:e.maxParticles,
      burst:e.burst, burstCount:e.burstCount, burstInterval:e.burstInterval,
      lifeMin:e.lifetimeMin, lifeMax:e.lifetimeMax, duration:e.duration, loop:e.loop, delay:e.delay}; }));
})()`)
console.log('SOLO_COUNTS ' + JSON.stringify(out))
console.log('EMIS ' + emis)
ws.close(); child.kill(); await sleep(300); process.exit(0)
