#!/usr/bin/env node
// r53 / ROADMAP P1-5 · idx12 `Clair_Coaster_Offset` 运行时状态 dump
//
// 背景：Unity solo = 暗青白细线 twirl 线圈；Web = 明亮白色宽带飘带面片（O/U cover 16.3×）。
// 候选语义假设（只取证，不改产品代码）：
//   H1 Mesh 资产未加载 / 退化成 quad  → geometry 顶点数 / boundingBox / batch 类型
//   H2 alpha 通道取错：材质 c_MainAlphaChannel=[1,0,0,0]（取 R），
//      主贴图 A 恒 255、R 有形状；若 uAlphaCh=[0,0,0,1] 则整面铺满
//   H3 texelAlpha / useMaskAsMain 决策把主贴图换成了 _mask
//   H4 startColor 青绿 [0.75,1,0.9945] 未被消费 → cyanPx=0
//
// 只读取证：遍历 batches、dump geometry / uniforms / blending / defines / doc 侧字段。
// 用法: node tools/qa-r53-idx12-probe.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const IDX = 12
const T = Number(process.env.T || 2.0)
const OUT = path.resolve(process.env.OUT || 'tmp-r53/idx12-probe')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_r53_probe_' + Date.now())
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
await sleep(400)
for (const wt of [0, 0.35, 0.7]) await ev(`(()=>{const {S}=window.__fastvfx_store;S.time=${wt};window.__fastvfx_getEngine().renderFrame(${wt});return 1})()`)
await sleep(300)

// (1) doc 侧字段（产品实际得到的输入）
const docInfo = await ev(`(()=>{
  const {S}=window.__fastvfx_store; const o=S.doc.objects[${IDX}];
  return JSON.stringify({name:o.name, startColor:o.startColor, gradient:o.gradient,
    colorLife:o.colorLife, brightness:o.brightness, sizeBase:o.sizeBase,
    render:{mode:o.render&&o.render.mode, blend:o.render&&o.render.blend,
      mesh:o.render&&o.render.mesh, meshGeo:o.render&&o.render.meshGeo,
      meshGuid:o.render&&o.render.meshGuid, unityMode:o.render&&o.render.unityMode,
      align:o.render&&o.render.align, textureId:o.render&&o.render.textureId,
      meshBounds:o.render&&o.render.meshBounds},
    mat:{channel:o.mat&&o.mat.channel, alphaCh:o.mat&&o.mat.alphaCh,
      alphaOv:o.mat&&o.mat.alphaOv, alphaTexId:o.mat&&o.mat.alphaTexId,
      textureId:o.mat&&o.mat.textureId, kw:o.mat&&o.mat.kw,
      softFade:o.mat&&o.mat.softFade, clip:o.mat&&o.mat.clip}},null,1)
})()`)
console.log('=== doc 侧 ===\n' + docInfo)
fs.writeFileSync(path.join(OUT, 'doc.json'), docInfo || '{}')

// (2) 遍历 batches：类型 / geometry / uniforms / blending / defines
const batches = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const bs=e.quarks?.batches||[];
  const arr=(v)=>{try{return v&&v.toArray?v.toArray():(v&&v.value!==undefined?arr(v.value):null)}catch(e){return null}};
  const pick=(m,k)=>{const u=m&&m.uniforms&&m.uniforms[k]; if(!u)return null;
    const v=u.value; if(v==null)return null;
    if(v.isVector4||v.isVector3||v.isVector2)return Array.from(v.toArray? v.toArray():[]);
    if(typeof v==='number'||typeof v==='boolean')return v;
    if(v.isTexture)return {tex:true,w:v.image&&v.image.width,h:v.image&&v.image.height,
      name:v.name,colorSpace:v.colorSpace};
    return String(v.constructor&&v.constructor.name);
  };
  return JSON.stringify(bs.map((b,i)=>{
    const m=b.material; const g=b.geometry||(b.mesh&&b.mesh.geometry);
    let gInfo=null;
    try{ if(g){const pos=g.attributes&&g.attributes.position;
      g.computeBoundingBox&&g.computeBoundingBox();
      const bb=g.boundingBox;
      gInfo={type:g.type,count:pos&&pos.count,itemSize:pos&&pos.itemSize,
        bb:bb?{min:bb.min.toArray().map(x=>+x.toFixed(4)),max:bb.max.toArray().map(x=>+x.toFixed(4))}:null,
        index:g.index&&g.index.count, groups:g.groups&&g.groups.length};}}catch(e){gInfo={err:String(e)}}
    let sz=null;
    try{const ib=b.instanceBuffers&&b.instanceBuffers[0]; const ly=b.fullLayout||b.layout;
      if(ib&&ib.array&&ly&&ly.size) sz=+ib.array[ly.size.offset].toFixed(4)}catch(e){}
    return {i, type:b.constructor&&b.constructor.name, sz, geometry:gInfo,
      renderMode:b.renderMode,
      blending:{mode:m&&m.blending, src:m&&m.blendSrc, dst:m&&m.blendDst,
        premul:m&&m.premultipliedAlpha, transparent:m&&m.transparent, depthWrite:m&&m.depthWrite,
        side:m&&m.side},
      defines:m&&m.defines?Object.keys(m.defines).filter(k=>m.defines[k]!==false):null,
      uniforms:{uAlphaCh:pick(m,'uAlphaCh'), uChannel:pick(m,'uChannel'),
        uAlpha:pick(m,'uAlpha'), uClip:pick(m,'uClip'),
        uAlphaOv:pick(m,'uAlphaOv'), uAlphaOverride:pick(m,'uAlphaOverride'),
        uAlphaMap:pick(m,'uAlphaMap'), map:pick(m,'map'),
        uDisolveRange:pick(m,'uDisolveRange'), uDetailNoise:pick(m,'uDetailNoise')},
      userData:b.userData||(m&&m.userData)||null};
  }),null,1)
})()`)
console.log('=== batches ===\n' + (batches || '').slice(0, 12000))
fs.writeFileSync(path.join(OUT, 'batches.json'), batches || '[]')

// (3) 相机 / 输出
const cam = await ev(`(()=>{const e=window.__fastvfx_getEngine();return JSON.stringify({fov:e.camera.fov,
  aspect:e.camera.aspect, projM00:+e.camera.projectionMatrix.elements[0].toFixed(6),
  projM11:+e.camera.projectionMatrix.elements[5].toFixed(6),
  outputColorSpace:e.renderer.outputColorSpace, toneMapping:e.renderer.toneMapping},null,1)})()`)
console.log('=== cam ===\n' + cam)
fs.writeFileSync(path.join(OUT, 'cam.json'), cam || '{}')

// (4) 当前 solo 帧存图（供后续 A/B 参照）
await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const {S}=window.__fastvfx_store;
  S.playing=false; S.time=${T}; e.renderFrame(${T}); return 1 })()`)
await sleep(350)
const opts = { format: 'png', captureBeyondViewport: false }
if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
const shot = await send('Page.captureScreenshot', opts)
fs.writeFileSync(path.join(OUT, 'base.png'), Buffer.from(shot.data, 'base64'))
console.log('saved base.png', fs.statSync(path.join(OUT, 'base.png')).size)

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
