#!/usr/bin/env node
// r45 · 缺口 27 深挖：读 Quarks startLife 生成器与逐粒子 life/memory，
// 判定「我方稳态粒子数 90 vs Unity 76」是否来自寿命分布偏向上限。
// 用法: T=2.8 IDX=20 node tools/qa-r45-life-probe.mjs rock_pulsing_wall
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const preset = process.argv[2] || 'rock_pulsing_wall'
const T = Number(process.env.T || 2.8)
const IDX = Number(process.env.IDX || 20)
const OUT = path.resolve(process.env.OUT || 'tmp-r45')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_life_' + Date.now())
const extra = process.env.EXTRA_QUERY ? `&${process.env.EXTRA_QUERY.replace(/^\?/, '')}` : ''
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1100,1100',
  `${process.env.BASE_URL || 'http://127.0.0.1:5275/'}?seed=1234${extra}`], { stdio: 'ignore' })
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

const s = await ev(`(()=>{
  const {S}=window.__fastvfx_store; S.playing=false; S.time=${T};
  const e=window.__fastvfx_getEngine(); e.renderFrame(${T});
  const rt=Array.from(e.runtimes.values())[${IDX}];
  const qs=rt.qs, p=rt.particle;
  const n=qs?qs.particleNum:0;
  const pl=qs?qs.particles.slice(0,n):[];
  const life=pl.map(q=>q.life);
  const mem=pl.slice(0,12).map(q=>Array.from(q.memory||[]).map(x=>+(Number(x)||0).toFixed(4)));
  const sl=qs?qs.startLife:null;
  const hist={};
  for(const v of life){ const k=(Math.floor(v*10)/10).toFixed(1); hist[k]=(hist[k]||0)+1; }
  return JSON.stringify({t:${T}, n,
    startLife: sl?{type:sl.type,a:sl.a,b:sl.b,indexCount:sl.indexCount,ctor:sl.constructor?.name}:null,
    startSpeed: qs&&qs.startSpeed?{type:qs.startSpeed.type,a:qs.startSpeed.a,b:qs.startSpeed.b,indexCount:qs.startSpeed.indexCount}:null,
    duration:qs?qs.duration:null, looping:qs?qs.looping:null,
    emissionOverTime: qs&&qs.emissionOverTime?{type:qs.emissionOverTime.type,value:qs.emissionOverTime.value}:null,
    bursts: qs?qs.emissionBursts.map(b=>({time:b.time,interval:b.interval,probability:b.probability,countType:b.count?.type,countCtor:b.count?.constructor?.name})):null,
    lifeMin:life.length?Math.min(...life):null, lifeMax:life.length?Math.max(...life):null,
    lifeMean:life.length?life.reduce((x,y)=>x+y,0)/life.length:null,
    hist, mem,
    cpuCount:p?p.count:null,
    docLife:[S.doc.objects[${IDX}].emission?.lifetimeMin,S.doc.objects[${IDX}].emission?.lifetimeMax]
  });
})()`)
console.log(s)
fs.writeFileSync(path.join(OUT, 'life-probe.json'), s)
console.log('-> ', path.join(OUT, 'life-probe.json'))
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
