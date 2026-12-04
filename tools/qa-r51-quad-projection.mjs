#!/usr/bin/env node
// r51 / ROADMAP P1-1 · 决定性判据：分离「Web quad 屏幕几何」与「贴图 alpha 轮廓」
//
// r51 首版失败原因：window.THREE 未暴露 → T3.Vector3 / T.DataTexture 抛异常，
//   整段投影 evaluate 返回 undefined、B=-1，四张图全退化成 18624B baseline。
// 本版不依赖任何 window.THREE：
//   · Vector3 从 cam.position.constructor 取得（three 的 Camera.position 必为 Vector3 实例）
//   · 纯白贴图从 m.uniforms.map.value.constructor + <canvas> 取得（Texture(image) 原生支持 canvas）
//   · 投影用 camera.projectionMatrix / matrixWorldInverse 的 V3.project(cam)，与抓帧口径同一相机
//
// 输出的 4 帧（统一关掉 UBERFX_DISSOLVE 的 alpha 调制，保证 white quad 边界=quad 边界）：
//   base         原贴图 + 原始 quad
//   base_k126    原贴图 + quad 顶点 ×1.26
//   white        纯白 alpha=1 贴图 + 原始 quad   ← 量「纯几何 quad」屏幕宽度
//   white_k126   纯白 alpha=1 贴图 + quad ×1.26
// 另 dump BakeMesh(t=2.25, idx17) 四个世界空间角点经同一相机投影的屏幕 bbox，
// 与 white 帧实测 bbox 对照，直接判定 Unity quad 与 Web quad 是否等大。
//
// 用法: T=0.4 OUT=tmp-r51/quad-proj node tools/qa-r51-quad-projection.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const T = Number(process.env.T || 0.4)
const IDX = Number(process.env.IDX || 17)
const K = Number(process.env.K || 1.26)
const OUT = path.resolve(process.env.OUT || 'tmp-r51/quad-proj')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_quadproj2_' + Date.now())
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 700))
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
const solo = await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
  d.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++; return d.objects[${IDX}].name })()`)
console.log('solo', solo)
await ev(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false;S.rightOpen=false;S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach(e=>e.style.display='none');
  document.querySelectorAll('vite-error-overlay').forEach(e=>e.remove()); return 1 })()`)
const rect = await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const c=e.canvas||document.querySelector('canvas');
  const h=c.parentElement; h.style.cssText='position:fixed;left:0;top:0;width:1024px;height:1024px;z-index:99999;background:#000';
  e.resize&&e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()`)
console.log('画布', JSON.stringify(rect))
await sleep(400)
for (const wt of [0, 0.35, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)
await sleep(300)

// (1) 找目标 batch + 纯矩阵/V3 投影真值（不依赖 window.THREE）
const proj = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const cam=e.camera; const bs=e.quarks?.batches||[];
  let B=-1;
  bs.forEach((b,i)=>{ let sz=null; try{const ib=b.instanceBuffers&&b.instanceBuffers[0]; const ly=b.fullLayout||b.layout;
    if(ib&&ib.array&&ly&&ly.size) sz=+ib.array[ly.size.offset].toFixed(4)}catch(e){}
    if(sz!=null && Math.abs(sz-9.34)<0.01) B=i; });
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const V3=cam.position.constructor;                 // three.Vector3
  const M=cam.matrixWorld.elements;                  // column-major: right=(0,1,2), up=(4,5,6)
  const R=[M[0],M[1],M[2]], U=[M[4],M[5],M[6]];
  const P0=[0,0,-1.01];
  const add=(a,b,s)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s];
  const p=(xyz)=>{ const v=new V3(xyz[0],xyz[1],xyz[2]).project(cam);
    return {ndc:[+v.x.toFixed(6),+v.y.toFixed(6)],px:[+((v.x+1)*512).toFixed(3),+((1-v.y)*512).toFixed(3)]}; };
  const p0=p(P0), pr=p(add(P0,R,4.67)), pu=p(add(P0,U,4.67));
  // BakeMesh t=2.25 idx17 的四个世界空间角点（Unity world space）
  const corners=[[4.2,4.6,-1.19],[-4.7,4.6,1.62],[-4.2,-4.6,3.21],[4.7,-4.6,0.4]];
  const cp=corners.map(c=>p(c));
  const xs=cp.map(q=>q.px[0]), ys=cp.map(q=>q.px[1]);
  const bakeBBox={x0:+Math.min(...xs).toFixed(2),x1:+Math.max(...xs).toFixed(2),
    y0:+Math.min(...ys).toFixed(2),y1:+Math.max(...ys).toFixed(2),
    w:+((Math.max(...xs)-Math.min(...xs))/1024).toFixed(5),
    h:+((Math.max(...ys)-Math.min(...ys))/1024).toFixed(5)};
  return JSON.stringify({B, fov:cam.fov, aspect:cam.aspect,
    projM00:+cam.projectionMatrix.elements[0].toFixed(6), projM11:+cam.projectionMatrix.elements[5].toFixed(6),
    camPos:[cam.position.x,cam.position.y,cam.position.z],
    camRight:R.map(x=>+x.toFixed(5)), camUp:U.map(x=>+x.toFixed(5)),
    p0, pr, pu,
    pxPerWorldX:+(Math.abs(pr.px[0]-p0.px[0])/4.67).toFixed(4),
    pxPerWorldY:+(Math.abs(pu.px[1]-p0.px[1])/4.67).toFixed(4),
    quadFullPx:+(9.34*Math.abs(pr.px[0]-p0.px[0])/4.67).toFixed(2),
    bakeCornersPx:cp, bakeBBox,
    depthToParticle:+(Math.hypot(cam.position.x-0,cam.position.y-0,cam.position.z-(-1.01))).toFixed(4),
    mapCtor: (()=>{try{const b=bs[B]; return b.material.uniforms.map.value.constructor.name}catch(e){return 'err:'+e.message}})()
  },null,1)
})()`)
console.log('投影真值', proj)
fs.writeFileSync(path.join(OUT, 'projection.json'), proj || '{}')
const P = JSON.parse(proj || '{}'); const B = P.B
if (!(B >= 0)) { console.error('未找到目标 batch，中止'); ws.close(); child.kill(); process.exit(2) }

// (2) 统一关掉 UBERFX_DISSOLVE 对 alpha 的调制（range=[0,0] ⇒ dM≡1），保证 white quad 边界即 quad 边界
const prep = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${B}]; const m=b.material;
  window.__fvx_orig={};
  if(m.uniforms.uDisolveRange && m.uniforms.uDisolveRange.value && m.uniforms.uDisolveRange.value.set){
    window.__fvx_orig.range=[m.uniforms.uDisolveRange.value.x,m.uniforms.uDisolveRange.value.y];
    m.uniforms.uDisolveRange.value.set(0,0);
  }
  if(m.uniforms.uAlpha) window.__fvx_orig.uAlpha=m.uniforms.uAlpha.value, m.uniforms.uAlpha.value=1;
  return JSON.stringify(window.__fvx_orig)
})()`)
console.log('dissolve/alpha 归一', prep)

// (3) quad 顶点 ×k（clone 一份 position attribute，不动产品代码）
const setK = async (k) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${B}]; const g=b.geometry;
  if(!window.__fvx_qp) window.__fvx_qp={};
  if(!window.__fvx_qp[${B}]) window.__fvx_qp[${B}]=g.getAttribute('position').clone();
  const base=window.__fvx_qp[${B}]; const np=base.clone();
  for(let i=0;i<np.count;i++){ np.setX(i, base.getX(i)*${k}); np.setY(i, base.getY(i)*${k}); }
  g.setAttribute('position',np); np.needsUpdate=true;
  return {k:${k}, x0:+np.getX(0).toFixed(4)};
})()`)

// (4) 纯白贴图：从现有 Texture 的构造器 + canvas 造，彻底不依赖 window.THREE
const setWhite = async (on) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${B}]; const m=b.material;
  const key='map${B}';
  if(!window.__fvx_mapOrig) window.__fvx_mapOrig={};
  if(${on ? 'true' : 'false'}){
    if(!window.__fvx_mapOrig[key]) window.__fvx_mapOrig[key]=m.uniforms.map.value;
    if(!window.__fvx_white){
      const orig=window.__fvx_mapOrig[key]; const C=orig.constructor; let tex;
      try{
        if(/DataTexture/.test(C.name || '')){ tex=new C(new Uint8Array([255,255,255,255]),1,1); }
        else {
          const cv=document.createElement('canvas'); cv.width=2; cv.height=2;
          const g=cv.getContext('2d'); g.fillStyle='#ffffff'; g.fillRect(0,0,2,2);
          tex=new C(cv);
        }
        ['colorSpace','flipY','wrapS','wrapT','minFilter','magFilter','unpackAlignment'].forEach(a=>{
          try{ if(orig[a]!==undefined) tex[a]=orig[a] }catch(e){}
        });
        try{ tex.generateMipmaps=false }catch(e){}
        tex.needsUpdate=true;
      }catch(err){ return 'ERR:'+err.message }
      window.__fvx_white=tex;
    }
    m.uniforms.map.value=window.__fvx_white;
  } else {
    if(window.__fvx_mapOrig[key]) m.uniforms.map.value=window.__fvx_mapOrig[key];
  }
  return 'map='+m.uniforms.map.value.constructor.name;
})()`)

const shot = async (name) => {
  const r = await ev(`(()=>{const {S}=window.__fastvfx_store;S.playing=false;S.time=${T};window.__fastvfx_getEngine().renderFrame(${T});return 1})()`)
  await sleep(360)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const cap = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(cap.data, 'base64'))
  console.log('  shot', name, r, fs.statSync(f).size + 'B')
}

const kTag = String(K).replace('.', '_')
console.log('setK/white 状态', await setK(1), await setWhite(false))
await shot('base')
console.log('setWhite(true) ->', await setWhite(true))
await shot('white')
console.log('setK(K) ->', await setK(K))
await shot('white_k' + kTag)
console.log('setWhite(false) ->', await setWhite(false))
await shot('base_k' + kTag)
fs.writeFileSync(path.join(OUT, 'rows.json'), JSON.stringify({ T, IDX, B, K, rect, projection: P }, null, 1))

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
