#!/usr/bin/env node
// r46 · 缺口 22 深挖：读指定层 Quarks 运行时粒子颜色 / behaviors / 材质状态，
// 判定 Unity colorOverLife 暗蓝色是否被消费（我方 idx17 呈纯白亮晕的真因）。
// 用法: T=2.0 IDX=17 EXTRA_QUERY=... node tools/qa-r46-color-probe.mjs holy_trail
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const preset = process.argv[2] || 'holy_trail'
const T = Number(process.env.T || 2.0)
const IDX = Number(process.env.IDX || 17)
const OUT = path.resolve(process.env.OUT || 'tmp-r46')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_color_' + Date.now())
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
  const qs=rt.qs;
  const n=qs?qs.particleNum:0;
  const pl=qs?qs.particles.slice(0,n):[];
  const cols=pl.slice(0,10).map(q=>({
    color:[q.color?.x,q.color?.y,q.color?.z,q.color?.w].map(v=>+(Number(v)||0).toFixed(4)),
    startColor:[q.startColor?.x,q.startColor?.y,q.startColor?.z,q.startColor?.w].map(v=>+(Number(v)||0).toFixed(4)),
    age:+(Number(q.age)||0).toFixed(3), life:+(Number(q.life)||0).toFixed(3)
  }));
  const bh=(qs?.behaviors||[]).map(b=>{
    const o={type:b.type};
    if(b.type==='ColorOverLife'&&b.color){
      const c=b.color;
      o.genType=c.type||c.constructor?.name||null;
      o.stops=c.stops?c.stops.map(k=>({t:k.t??k[0],c:(k.color||k.c||[]).map(v=>+(Number(v)||0).toFixed(4))})):null;
      o.keys=Object.keys(c).slice(0,14);
    }
    return o;
  });
  const m=qs?.material||qs?.rendererSettings?.material||null;
  const mat=m?{
    type:m.type, blending:m.blending, transparent:m.transparent, depthWrite:m.depthWrite,
    defines:m.defines?Object.keys(m.defines).filter(k=>/UBER|SOFT|ALPHA|COLOR|MAP|PREMUL/i.test(k)):null,
    uberfxKeys:m.userData?.uberfx?Object.keys(m.userData.uberfx):null,
    uAlpha:m.userData?.uberfx?.alpha??null,
    mapName:m.map?.name||m.userData?.uberfx?.map||null,
    mapSize:m.map?.image?[m.map.image.width,m.map.image.height]:null
  }:null;
  const o=S.doc.objects[${IDX}];
  const doc={
    name:o.name, startColor:o.startColor||null,
    colorLife:o.colorLife||null,
    gradientStops:o.gradient?.stops?.length||0,
    matKw:o.mat?.kw||null, matSoftFade:o.mat?.softFade??null,
    matAlphaCh:o.mat?.alphaCh||null, matChannel:o.mat?.channel||null,
    blend:[o.mat?.srcBlend,o.mat?.dstBlend,o.mat?.blend]||null,
    renderMode:o.render?.mode??null, sizeBase:o.sizeBase??null
  };
  return JSON.stringify({t:${T},idx:${IDX},n,colorSample:cols,behaviors:bh,mat,doc});
})()`)
console.log(s)
fs.writeFileSync(path.join(OUT, `color-probe-idx${IDX}.json`), s)
console.log('-> ', path.join(OUT, `color-probe-idx${IDX}.json`))
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
