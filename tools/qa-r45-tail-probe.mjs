#!/usr/bin/env node
// r45 · 缺口 27 取证：逐 200ms 绝对时刻读我方 Quarks / 自研粒子的运行时状态。
//
// 目的：判定 t=4.4/4.6 Unity 空帧而我方 idx20 仍有烟雾，究竟是
//   ① 粒子仍存活（发射结束 / 寿命语义偏差），还是
//   ② 粒子已死但 alpha 淡出链没生效。
// 读 engine.runtimes -> rt.qs (Quarks ParticleSystem) / rt.particle (自研 CPU 粒子)。
// 与 qa-r44-solo-tail.mjs 一样：单会话、逐时刻 renderFrame(t) 后立刻取状态。
//
// 用法: TIMES=2.8,3.0,... node tools/qa-r45-tail-probe.mjs rock_pulsing_wall
// env: TIMES OUT IDX BASE_URL
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const preset = process.argv[2] || 'rock_pulsing_wall'
const OUT = path.resolve(process.env.OUT || 'tmp-r45')
const IDX = Number(process.env.IDX || 20)
const times = (process.env.TIMES || '2.8,3.0,3.2,3.4,3.6,3.8,4.0,4.2,4.4,4.6,4.8,5.0,5.2')
  .split(',').map(x => Number(x.trim())).filter(x => Number.isFinite(x))
fs.mkdirSync(OUT, { recursive: true })

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_tail_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1100,1100',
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 400))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1200)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(preset)}); return 1 })()`)
await sleep(2500)

const cfg = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const S=window.__fastvfx_store.S;
  const rts=Array.from(e.runtimes.values());
  const o=(S.doc.objects||[])[${IDX}]||{};
  return JSON.stringify({n:rts.length, useQuarks:S.useQuarks,
    docEmission:o.emission, docGradient:o.gradient,
    docColorLife:o.colorLife, docBursts:o.bursts, docMat:(o.render||{}).material,
    name:o.name});
})()`)
console.log('=== 运行时配置 ===')
console.log(cfg)

const rows = []
for (const t of times) {
  const s = await ev(`(()=>{
    const {S}=window.__fastvfx_store; S.playing=false; S.time=${t};
    const e=window.__fastvfx_getEngine(); e.renderFrame(${t});
    const rts=Array.from(e.runtimes.values());
    const stat=(a)=>a.length?{min:Math.min(...a),max:Math.max(...a),mean:a.reduce((x,y)=>x+y,0)/a.length}:null;
    const active=[];
    const systems=rts.map((rt,i)=>{
      const qs=rt.qs, p=rt.particle;
      // qs.particles 是【池数组】(长度恒定)，活跃数必须读 qs.particleNum
      const n=qs?qs.particleNum:0;
      const pn=p?p.count:0;
      if(n>0||pn>0) active.push({i,qs:n,cpu:pn});
      const st=qs?qs.emissionState:null;
      return {i,qs:n,cpu:pn,emitTime:st?st.time:null,
        duration:qs?qs.duration:null,looping:qs?qs.looping:null,
        emitEnded:qs?qs.emitEnded:null,waitEmiting:st?st.waitEmiting:null};
    });
    const rt=rts[${IDX}], qs=rt?rt.qs:null;
    const pl=qs?qs.particles.slice(0,qs.particleNum):[];
    const ages=[],lives=[],lts=[],alphas=[];
    for(const q of pl){ ages.push(q.age); lives.push(q.life);
      lts.push(q.life>0?q.age/q.life:0); alphas.push(q.color?q.color.w:null); }
    return JSON.stringify({t:${t},active,systems,
      focus:{n:pl.length,pool:qs?qs.particles.length:0,
        emitTime:qs?qs.emissionState.time:null, duration:qs?qs.duration:null,
        looping:qs?qs.looping:null, emitEnded:qs?qs.emitEnded:null,
        waitEmiting:qs?qs.emissionState.waitEmiting:null,
        age:stat(ages),life:stat(lives),lt:stat(lts),
        alpha:stat(alphas.filter(x=>typeof x==='number'))}});
  })()`)
  const row = JSON.parse(s)
  rows.push(row)
  const f = row.focus
  console.log(`t=${t.toFixed(1)}  focus: n=${f.n} emitTime=${f.emitTime} emitEnded=${f.emitEnded} ` +
    `life=[${f.life ? f.life.min.toFixed(2) + '..' + f.life.max.toFixed(2) : '-'}] ` +
    `lt=[${f.lt ? f.lt.min.toFixed(2) + '..' + f.lt.max.toFixed(2) : '-'}] ` +
    `alpha=[${f.alpha ? f.alpha.min.toFixed(3) + '..' + f.alpha.max.toFixed(3) : '-'}] ` +
    `active=${JSON.stringify(row.active)}`)
}
fs.writeFileSync(path.join(OUT, 'tail-probe.json'), JSON.stringify({ preset, IDX, cfg: JSON.parse(cfg), rows }, null, 2))
console.log('DONE ->', path.join(OUT, 'tail-probe.json'))
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
