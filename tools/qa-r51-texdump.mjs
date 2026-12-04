#!/usr/bin/env node
// r51 / ROADMAP P1-1 · 决定性收敛：归一 dissolve/uAlpha 后，dump 运行时 map.image 真实 RGB/A 并重扫幂次
//
// 背景：alpha-scan 里 rgb_p1(RGB=α,A=α) 与 Unity 逐格吻合(gt12=0, radialL2=0.00082)，
//   但产品 base 在 alpha-chain(18624B/bbox 0.12598) 与 alpha-scan(29880B/bbox 0.22266) 两次运行不一致。
//   两份探针都未归一 UBERFX_DISSOLVE / uAlpha（quad-projection 归一过）。
// 本探针：
//   ① 归一 uDisolveRange=(0,0) 与 uAlpha=1（与 qa-r51-quad-projection.mjs 完全一致）
//   ② dump 运行时 orig.image 的 ctor / 尺寸 / 中心行 RGB,A / premultiplyAlpha / colorSpace
//   ③ dump uDisolveRange 原始结构、vCustom1.x/y、blending
//   ④ 同一会话、同一归一条件下抓 base / rgb_p1(重建原图) / rgb_p0(白) / a_p2
// 判据：若归一后 base 与 rgb_p1 逐位一致 ⇒ 产品贴图语义正确，差异来自 dissolve 未归一；
//       若仍不一致 ⇒ 运行时 image 的 RGB 被改写，是真根因。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const T = Number(process.env.T || 0.4)
const IDX = Number(process.env.IDX || 17)
const OUT = path.resolve(process.env.OUT || 'tmp-r51/texdump')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_texdump_' + Date.now())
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
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset('holy_trail'); return 1 })()`)
for (let w = 0; w < 40; w++) {
  const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`)
  if (n === 19) break
  await sleep(400)
}
await sleep(1500)
await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
  d.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++; return 1 })()`)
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

const B = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const bs=e.quarks?.batches||[]; let B=-1;
  bs.forEach((b,i)=>{ let sz=null; try{const ib=b.instanceBuffers&&b.instanceBuffers[0]; const ly=b.fullLayout||b.layout;
    if(ib&&ib.array&&ly&&ly.size) sz=+ib.array[ly.size.offset].toFixed(4)}catch(e){}
    if(sz!=null && Math.abs(sz-9.34)<0.01) B=i; });
  return B;
})()`)
console.log('目标 batch', B)
if (!(B >= 0)) { console.error('未找到目标 batch'); ws.close(); child.kill(); process.exit(2) }

// ① 归一 dissolve / uAlpha（与 quad-projection 一致），并缓存 orig
const prep = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${B}]; const m=b.material;
  const u=m.uniforms;
  window.__fvx_norm={};
  if(u.uDisolveRange){
    const v=u.uDisolveRange.value;
    window.__fvx_norm.disolveRaw=(()=>{try{return JSON.stringify(v)}catch(e){return 'unserializable'}})();
    window.__fvx_norm.disolveCtor=v&&v.constructor?v.constructor.name:'null';
    if(v&&typeof v.set==='function'){ window.__fvx_norm.disolveBefore=[v.x,v.y]; v.set(0,0); }
    else { u.uDisolveRange.value={x:0,y:0}; }
  }
  if(u.uAlpha){ window.__fvx_norm.uAlphaBefore=u.uAlpha.value; u.uAlpha.value=1; }
  const orig=u.map.value; window.__fvx_origMap=orig;
  return JSON.stringify(window.__fvx_norm);
})()`)
console.log('归一', prep)

// ② dump 运行时 image 的真实 RGB/A（用 canvas 读回，不做任何派生）
const dump = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${B}]; const m=b.material; const g=b.geometry;
  const orig=m.uniforms.map.value;
  const img=orig.image;
  const cv=document.createElement('canvas'); cv.width=64; cv.height=64;
  const cx=cv.getContext('2d',{willReadFrequently:true}); cx.drawImage(img,0,0,64,64);
  const d=cx.getImageData(0,0,64,64).data;
  const row=[]; for(const x of [0,8,16,24,28,32,36,40,48,56,63]){const i=(32*64+x)*4;row.push([x,d[i],d[i+1],d[i+2],d[i+3]])}
  // 统计 rgb 与 a 的关系
  let n=0,sAbs=0,sR=0,sA=0,sRA=0,sR2=0,sA2=0;
  for(let i=0;i<64*64;i++){const R=d[i*4],A=d[i*4+3];
    n++;sAbs+=Math.abs(R-A);sR+=R;sA+=A;sRA+=R*A;sR2+=R*R;sA2+=A*A;}
  const corr=(n*sRA-sR*sA)/Math.sqrt((n*sR2-sR*sR)*(n*sA2-sA*sA)+1e-9);
  // vCustom1 从 instanceBuffer 读（layout 里找 custom1 / uv0z）
  const ib=b.instanceBuffers&&b.instanceBuffers[0]; const ly=b.fullLayout||b.layout;
  let custom={};
  if(ib&&ib.array&&ly){ for(const k of Object.keys(ly)){ if(/custom|uv0|Custom/i.test(k)) custom[k]=ly[k].offset; } }
  return JSON.stringify({
    image:{ctor:img&&img.constructor&&img.constructor.name, w:img&&img.width, h:img&&img.height,
      colorSpace:orig.colorSpace, premultiplyAlpha:orig.premultiplyAlpha, flipY:orig.flipY,
      format:orig.format, internalFormat:orig.internalFormat},
    centerRow:row,
    rgbVsA:{meanAbsDiff:+(sAbs/n).toFixed(3), corr:+corr.toFixed(6), meanR:+(sR/n).toFixed(2), meanA:+(sA/n).toFixed(2)},
    blend:{mode:m.blending, src:m.blendSrc, dst:m.blendDst, premul:m.premultipliedAlpha},
    defines:Object.keys(m.defines||{}).filter(k=>m.defines[k]!==false),
    uAlphaCh:m.uniforms.uAlphaCh&&m.uniforms.uAlphaCh.value?[m.uniforms.uAlphaCh.value.x,m.uniforms.uAlphaCh.value.y,m.uniforms.uAlphaCh.value.z,m.uniforms.uAlphaCh.value.w]:null,
    uChannel:m.uniforms.uChannel&&m.uniforms.uChannel.value?[m.uniforms.uChannel.value.x,m.uniforms.uChannel.value.y,m.uniforms.uChannel.value.z,m.uniforms.uChannel.value.w]:null,
    customLayout:custom,
    disolve:window.__fvx_norm
  },null,1)
})()`)
console.log('=== 运行时 dump ===\n' + dump)
fs.writeFileSync(path.join(OUT, 'dump.json'), dump || '{}')

// ③ 造图：从「运行时 image 真实读回」的 A 通道重建 RGB=α^p
const mk = await ev(`(()=>{
  const orig=window.__fvx_origMap; const img=orig.image;
  const cv0=document.createElement('canvas'); cv0.width=64; cv0.height=64;
  cv0.getContext('2d').drawImage(img,0,0,64,64);
  const d=cv0.getContext('2d').getImageData(0,0,64,64).data;
  window.__fvx_A=Array.from(d.filter((_,i)=>i%4===3));
  window.__fvx_cache={};
  return 'A[4096] center='+window.__fvx_A[32*64+32];
})()`)
console.log('读 A', mk)

const mkTex = async (mode, p) => ev(`(()=>{
  const key='${mode}_${String(p).replace('.','_')}';
  if(window.__fvx_cache[key]) return key+' cached';
  const A=window.__fvx_A, orig=window.__fvx_origMap;
  const cv=document.createElement('canvas'); cv.width=64; cv.height=64;
  const g=cv.getContext('2d'); const out=g.createImageData(64,64); const p=${p};
  for(let i=0;i<64*64;i++){
    const a=A[i]/255;
    if('${mode}'==='rgb'){ const v=Math.round(255*Math.pow(a,p));
      out.data[i*4]=v;out.data[i*4+1]=v;out.data[i*4+2]=v;out.data[i*4+3]=A[i]; }
    else { out.data[i*4]=255;out.data[i*4+1]=255;out.data[i*4+2]=255;
      out.data[i*4+3]=Math.round(255*Math.pow(a,p)); }
  }
  g.putImageData(out,0,0);
  const C=orig.constructor; const t=new C(cv);
  ['colorSpace','flipY','wrapS','wrapT','minFilter','magFilter','unpackAlignment'].forEach(k=>{try{if(orig[k]!==undefined)t[k]=orig[k]}catch(e){}});
  try{t.generateMipmaps=false}catch(e){} t.needsUpdate=true;
  window.__fvx_cache[key]=t; return key;
})()`)
const setMap = async (mode, p) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const m=e.quarks.batches[${B}].material;
  m.uniforms.map.value=window.__fvx_cache['${mode}_${String(p).replace('.','_')}']||window.__fvx_origMap;
  return 'ok';
})()`)
const setOrig = async () => ev(`(()=>{const e=window.__fastvfx_getEngine();e.quarks.batches[${B}].material.uniforms.map.value=window.__fvx_origMap;return 'orig'})()`)

const shot = async (name) => {
  await ev(`(()=>{const {S}=window.__fastvfx_store;S.playing=false;S.time=${T};window.__fastvfx_getEngine().renderFrame(${T});return 1})()`)
  await sleep(360)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const cap = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(cap.data, 'base64'))
  console.log('  shot', name, fs.statSync(f).size + 'B')
}

await setOrig(); await shot('base')
for (const [mode, p, n] of [['rgb', 1, 'rgb_p1'], ['rgb', 0, 'rgb_p0'], ['a', 2, 'a_p2']]) {
  console.log('  mk', await mkTex(mode, p)); await setMap(mode, p); await shot(n)
}
fs.writeFileSync(path.join(OUT, 'cases.json'), JSON.stringify({ T, IDX, B, rect }, null, 1))

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
