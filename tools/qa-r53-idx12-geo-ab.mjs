#!/usr/bin/env node
// r53 / ROADMAP P1-5 · 第二轮决定性 A/B：剥离 transformedMesh 的三层变换
//   cur = (aligned + (pivot-0.5)) * (u, u, u*ls)，u=meshBoundsMaxAxis=1.365735, ls=lengthScale=2
//   geoAligned = cur * (1/u,1/u,1/(u*ls)) + (-(pivot-0.5))
//   geoUnity   = aligned * (u,u,u)                     → Unity meshBounds 语义（无 ls、无 pivot）
//   geoUnityPv = (aligned + pivotShift) * (u,u,u)        → 保留 pivot，仅去掉 ls
// 同时 dump 粒子 position / size / rotation 与 batch 结构，定位 X 方向 2.5x 偏差。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const IDX = 12, T = 2.0
const OUT = path.resolve('tmp-r53/idx12-geo-ab')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_r53_geo_' + Date.now())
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
let id = 0; const pending = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) } }
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 900))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1200)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset('silver_shootingstar'); return 1 })()`)
for (let w = 0; w < 40; w++) {
  const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`)
  if (n === 14) break
  await sleep(400)
}
await sleep(1800)
await ev(`(()=>{ const {S}=window.__fastvfx_store; S.doc.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++; return 1 })()`)
await ev(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false;S.rightOpen=false;S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach(e=>e.style.display='none');
  document.querySelectorAll('vite-error-overlay').forEach(e=>e.remove()); return 1 })()`)
const rect = await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const c=e.canvas||document.querySelector('canvas');
  const h=c.parentElement; h.style.cssText='position:fixed;left:0;top:0;width:1024px;height:1024px;z-index:99999;background:#000';
  e.resize&&e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()`)
await sleep(400)
for (const wt of [0, 0.35, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)
await sleep(300)

const BI = 13
// dump 结构 + 构造几何变体
const prep = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${BI}]; const m=b.material;
  const {S}=window.__fastvfx_store; const o=S.doc.objects[${IDX}];
  const bs=o.render.meshBounds&&(o.render.meshBounds.size||o.render.meshBounds.worldSize);
  const u=bs?Math.max(...bs.map(Number)):1;
  const ls=Number(o.render.lengthScale)||1;
  const pv=o.render.pivot||[0,0,0]; const shift=[pv[0]-0.5,pv[1]-0.5,pv[2]-0.5];
  const cur=b.geometry;
  const aligned=cur.clone(); aligned.scale(1/u,1/u,1/(u*ls)); aligned.translate(-shift[0],-shift[1],-shift[2]);
  const unity=aligned.clone(); unity.scale(u,u,u);
  const unityPv=aligned.clone(); unityPv.translate(shift[0],shift[1],shift[2]); unityPv.scale(u,u,u);
  const noPv=cur.clone(); noPv.translate(-shift[0],-shift[1],-shift[2]);
  const rotX=unity.clone(); rotX.rotateX(Math.PI/2);
  const rotY=unity.clone(); rotY.rotateY(Math.PI/2);
  const rotZ=unity.clone(); rotZ.rotateZ(Math.PI/2);
  const rotXp=unityPv.clone(); rotXp.rotateX(Math.PI/2);
  window.__fvx={cur,aligned,unity,unityPv,noPv,rotX,rotY,rotZ,rotXp,u,ls,shift};
  const bb=(g)=>{g.computeBoundingBox();return {min:g.boundingBox.min.toArray().map(x=>+x.toFixed(4)),max:g.boundingBox.max.toArray().map(x=>+x.toFixed(4)),
    span:g.boundingBox.max.clone().sub(g.boundingBox.min).toArray().map(x=>+x.toFixed(4))}};
  // 找 system：quarks 里含 particles 的对象
  const sysInfo=[]; const seen=new Set();
  const walk=(o,d)=>{if(!o||d>4||typeof o!=='object'||seen.has(o))return;seen.add(o);
    if(Array.isArray(o.particles)&&typeof o.particleNum==='number'&&o.particleNum>0){
      const ps=o.particles.slice(0,o.particleNum);
      const rng=(f)=>({min:Math.min(...ps.map(f)),max:Math.max(...ps.map(f))});
      sysInfo.push({name:o.name||o.constructor?.name,num:o.particleNum,worldSpace:o.worldSpace,
        px:rng(p=>p.position.x),py:rng(p=>p.position.y),pz:rng(p=>p.position.z),
        sx:rng(p=>p.size.x),sy:rng(p=>p.size.y),sz:rng(p=>p.size.z),
        rot0:ps[0]&&ps[0].rotation?(ps[0].rotation.toArray?ps[0].rotation.toArray():ps[0].rotation):null,
        renderMode:o.rendererSettings&&o.rendererSettings.renderMode,
        instGeo:!!(o.rendererSettings&&o.rendererSettings.instancingGeometry)});
    }
    for(const k of Object.keys(o)){if(k.startsWith('_')||k==='parent')continue;const v=o[k];if(v&&typeof v==='object')walk(v,d+1)}};
  try{walk(e.quarks,0)}catch(err){sysInfo.push({err:String(err)})}
  return JSON.stringify({u,ls,shift,meshBounds:bs,curBB:bb(cur),alignedBB:bb(aligned),unityBB:bb(unity),
    docRender:{mode:o.render.mode,align:o.render.align,lengthScale:o.render.lengthScale,pivot:o.render.pivot,
      velocityScale:o.render.velocityScale,meshGuid:o.render.meshGuid},
    shaderHead:(m.vertexShader||'').slice(0,120),
    batchType:b.constructor&&b.constructor.name,
    sysInfo},null,1);
})()`)
console.log('prep', prep)
fs.writeFileSync(path.join(OUT, 'geo.json'), prep || '{}')

const apply = async (name) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${BI}]; const F=window.__fvx;
  const map={base:F.cur,geoAligned:F.aligned,geoUnity:F.unity,geoUnityPv:F.unityPv,
    geoNoPv:F.noPv,geoRotX:F.rotX,geoRotY:F.rotY,geoRotZ:F.rotZ,geoRotXp:F.rotXp};
  b.geometry=map[${JSON.stringify(name)}]||F.cur;
  return ${JSON.stringify(name)};
})()`)
const shot = async (name) => {
  await apply(name)
  await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const {S}=window.__fastvfx_store;
    S.playing=false; S.time=${T}; e.renderFrame(${T}); return 1 })()`)
  await sleep(320)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const r = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(r.data, 'base64'))
  console.log('saved', name, fs.statSync(f).size)
}
for (const n of ['base', 'geoAligned', 'geoUnity', 'geoUnityPv', 'geoNoPv', 'geoRotX', 'geoRotY', 'geoRotZ', 'geoRotXp']) await shot(n)
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
