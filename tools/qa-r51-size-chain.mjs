#!/usr/bin/env node
// r51 / ROADMAP P1-1 · 逐层「单粒子 quad 尺寸链」运行时取证
// 目的：定位 200ms 同刻比对发现的 U/O 等效半径比 1.25 究竟落在哪一环。
// 只读 dump，不改产品代码、不注入系数。
// 用法: T=0.4 OUT=tmp-r51 node tools/qa-r51-size-chain.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const T = Number(process.env.T || 0.4)
const IDX = Number(process.env.IDX || 17)
const OUT = path.resolve(process.env.OUT || 'tmp-r51')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_chain_' + Date.now())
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 600))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1200)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset('holy_trail'); return 1 })()`)
for (let w = 0; w < 40; w++) {
  const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`)
  if (n === 19) break
  await sleep(400)
}
await sleep(1500)

// solo idx17 让 batch 只剩一个可见系统（便于定位对应 batch）
const solo = await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
  d.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++;
  return {kept:1,name:d.objects[${IDX}].name,total:d.objects.length} })()`)
console.log('solo', JSON.stringify(solo))
await sleep(400)
await ev(`(()=>{ const {S}=window.__fastvfx_store; S.time=${T}; window.__fastvfx_getEngine().renderFrame(${T}); return 1 })()`)
await sleep(400)

const dump = await ev(`(()=>{
  const {S}=window.__fastvfx_store; const e=window.__fastvfx_getEngine();
  S.playing=false; S.time=${T}; e.renderFrame(${T});
  const d=S.doc; const o=d.objects[${IDX}];
  const rt=Array.from(e.runtimes.values())[${IDX}];
  const qs=rt&&rt.qs;
  const cam=e.camera;
  const vec=(v)=>v&&typeof v==='object'&&'x'in v?[+v.x.toFixed(5),+v.y.toFixed(5),+v.z.toFixed(5)]:null;
  // 找出可见的 batch，并 dump 其 geometry position 范围 / instance buffer size / defines
  const bs=(e.quarks?.batches||[]);
  const batchInfo=bs.map((b,i)=>{
    const g=b.geometry;
    let posRange=null;
    try{ const p=g.getAttribute('position'); if(p){ let mn=1e9,mx=-1e9;
      for(let k=0;k<p.count;k++){const x=p.getX(k),y=p.getY(k); mn=Math.min(mn,x,y);mx=Math.max(mx,x,y);} posRange=[mn,mx,p.count]; } }catch(err){posRange='err:'+err.message}
    const def=b.material&&b.material.defines?Object.keys(b.material.defines):null;
    // instance buffer：找 size 槽
    let bufSize=null;
    try{
      const ib=b.instanceBuffers&&b.instanceBuffers[0];
      if(ib&&ib.array){ const layout=b.fullLayout||b.layout;
        const off=layout&&layout.size?layout.size.offset:null;
        if(off!=null){ const a=ib.array; bufSize=[+a[off].toFixed(5),+a[off+1].toFixed(5),+a[off+2].toFixed(5),'stride='+(layout.buffers?layout.buffers[0].stride:'?')]; }
      }
    }catch(err){bufSize='err:'+err.message}
    return {i, visible:!!b.visible, renderMode:b.settings&&b.settings.renderMode,
      type:b.constructor&&b.constructor.name, posRange, def, bufSize,
      tileCount:b.material&&b.material.uniforms&&b.material.uniforms.tileCount?(''+b.material.uniforms.tileCount.value.x+','+b.material.uniforms.tileCount.value.y):null,
      hasMap:b.material&&b.material.uniforms?!!b.material.uniforms.map:null};
  });
  return JSON.stringify({
    t:${T}, idx:${IDX},
    camera:{ fov:cam.fov, aspect:cam.aspect, position:[+cam.position.x.toFixed(5),+cam.position.y.toFixed(5),+cam.position.z.toFixed(5)],
      projM00:+cam.projectionMatrix.elements[0].toFixed(6), projM11:+cam.projectionMatrix.elements[5].toFixed(6),
      near:cam.near, far:cam.far },
    docCamera:d.camera,
    doc:{
      name:o.name, sizeBase:o.sizeBase, size:o.size, size3D:o.size3D,
      transform:o.transform||null, modules:o.modules||null,
      render:o.render||null, startColor:o.startColor||null,
      mat:o.mat?{kw:o.mat.kw,softFade:o.mat.softFade,alphaCh:o.mat.alphaCh,channel:o.mat.channel}:null,
      emission:o.emission||null, motion:o.motion||null
    },
    tracks:(d.tracks||[]).filter(tr=>tr.targetId===(rt&&rt.id)).map(tr=>({property:tr.property,keys:(tr.keys||[]).slice(0,4)})),
    runtime:{
      id:rt&&rt.id, kind:rt&&rt.kind,
      groupPos:rt&&rt.group?vec(rt.group.position):null,
      groupScale:rt&&rt.group?vec(rt.group.scale):null,
      groupWorldScale:(()=>{ if(!rt||!rt.group)return null; const v=new (window.THREE?window.THREE.Vector3:Object)(); return null })(),
      matrixWorldDiag:rt&&rt.group&&rt.group.matrixWorld?[
        +rt.group.matrixWorld.elements[0].toFixed(5),+rt.group.matrixWorld.elements[5].toFixed(5),+rt.group.matrixWorld.elements[10].toFixed(5)]:null,
      particleNum:qs?qs.particleNum:0,
      worldSpace:qs?qs.worldSpace:null,
      renderMode:qs?qs.renderMode:null,
      startSize:qs&&qs.startSize?(''+qs.startSize.type||'?'):null,
      samples:qs?qs.particles.slice(0,qs.particleNum).map(q=>({
        size:vec(q.size), startSize:vec(q.startSize),
        age:+(Number(q.age)||0).toFixed(4), life:+(Number(q.life)||0).toFixed(4),
        color:q.color?[+q.color.x.toFixed(4),+q.color.y.toFixed(4),+q.color.z.toFixed(4),+q.color.w.toFixed(4)]:null,
        parentMatrix:!!q.parentMatrix
      })):[]
    },
    batchCount:bs.length, batchInfo
  },null,1)
})()`)
console.log(dump)
fs.writeFileSync(path.join(OUT, `size-chain-idx${IDX}.json`), dump || '{}')

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
