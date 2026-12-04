#!/usr/bin/env node
// r53 / ROADMAP P1-5 · 决定性 A/B：分离 idx12「宽白飘带 vs Unity 细线」的 5 个候选
//
// 口径：与 tmp-r52/silver/r52fix-product_idx12/frame09 逐位一致（qa-r53-idx12-probe.mjs
//       的 base.png 已验证 maxDelta=0）。同一会话 / 同一 t=2.0 / 同一 solo 条件，
//       运行时只替换 uniform / texture / geometry，不改产品代码、不注入拟合系数。
//
// 变体：
//   base       原样
//   mapWhite   主贴图换纯白 alpha=1（关主贴图 RGB/R 形状）
//   aoWhite    uAlphaMap 换纯白（关 _AlphaOverride 遮罩）
//   aoR        uAlphaOv=[1,0,0,0]（去掉灰度 3L 饱和，只取 R）
//   aoMask     uAlphaMap 换 Gradient_topsidecut_Line_tappered_mask.png + uAlphaOv=[0,0,0,1]
//   mapMask    主贴图换 Tx_Mask_02_Rotated_Clamp_mask.png + uAlphaCh=[0,0,0,1]
//   geoHalf    geometry 本地 Z 缩放 0.5（抵消 lengthScale=2）
//   cyanColor  instance color 改青绿 [0.75,1,0.9945]
//   combo      mapWhite + aoMask + geoHalf（几何/遮罩组合，仅作归因上界）
//
// 输出：每变体 PNG + ab.json（运行时 uv / 顶点色 / 通道统计）+ 由 Python 量化。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const IDX = 12
const T = 2.0
const OUT = path.resolve(process.env.OUT || 'tmp-r53/idx12-ab')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_r53_ab_' + Date.now())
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

// 找 idx12 batch：真实 mesh 几何 + uAlphaMap + uAlphaOv
const B = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const bs=e.quarks?.batches||[]; let B=-1, hits=[];
  bs.forEach((b,i)=>{ const m=b.material; const g=b.geometry;
    const hasAo=!!(m&&m.uniforms&&m.uniforms.uAlphaMap&&m.uniforms.uAlphaMap.value);
    const cnt=g&&g.attributes&&g.attributes.position?g.attributes.position.count:0;
    if(hasAo && cnt>4 && cnt<2000){ B=i; hits.push({i,cnt,type:b.constructor&&b.constructor.name}); }
  });
  return JSON.stringify({B,hits});
})()`)
console.log('target', B)
const F = JSON.parse(B || '{}')
if (!(F.B >= 0)) { console.error('未找到 idx12 batch'); ws.close(); child.kill(); process.exit(2) }
const BI = F.B

// 准备纹理与诊断信息
const prep = await ev(`(async()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${BI}]; const m=b.material; const u=m.uniforms;
  const origMap=u.map.value, origAo=u.uAlphaMap.value;
  const Tex=origMap.constructor;
  const cloneTex=(src)=>{ const t=new Tex(src);
    t.colorSpace=origMap.colorSpace; t.flipY=origMap.flipY; t.wrapS=origMap.wrapS; t.wrapT=origMap.wrapT;
    t.minFilter=origMap.minFilter; t.magFilter=origMap.magFilter; t.generateMipmaps=origMap.generateMipmaps;
    t.needsUpdate=true; return t; };
  const mk=(w,h,fill)=>{ const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const ctx=cv.getContext('2d',{willReadFrequently:true}); fill(ctx,cv); return cv; };
  const white=cloneTex(mk(4,4,(ctx,cv)=>{ctx.fillStyle='rgba(255,255,255,1)';ctx.fillRect(0,0,cv.width,cv.height)}));
  const load=async(url)=>{ const r=await fetch(url); const bl=await r.blob();
    return await createImageBitmap(bl,{colorSpaceConversion:'none',imageOrientation:'none',premultiplyAlpha:'none'}); };
  const draw=async(url)=>{ const bm=await load(url); const cv=document.createElement('canvas');
    cv.width=bm.width;cv.height=bm.height; const ctx=cv.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bm,0,0); return cv; };
  const aoMask=cloneTex(await draw('/unity-presets/textures/Gradient_topsidecut_Line_tappered_mask.png'));
  const mapMask=cloneTex(await draw('/unity-presets/textures/Tx_Mask_02_Rotated_Clamp_mask.png'));
  // 通道统计：把原贴图/ao 画进 canvas 读回
  const stat=async(url)=>{ const bm=await load(url); const cv=document.createElement('canvas');
    cv.width=bm.width;cv.height=bm.height;const ctx=cv.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bm,0,0); const d=ctx.getImageData(0,0,cv.width,cv.height).data;
    let r=0,g=0,bb=0,a=0,n=d.length/4, sat3=0, sat1=0;
    for(let i=0;i<d.length;i+=4){ r+=d[i];g+=d[i+1];bb+=d[i+2];a+=d[i+3];
      if(d[i]+d[i+1]+d[i+2]>=250)sat3++; if(d[i]>=250)sat1++; }
    return {size:[bm.width,bm.height], mean:[+(r/n).toFixed(1),+(g/n).toFixed(1),+(bb/n).toFixed(1),+(a/n).toFixed(1)],
      sat3:+(sat3/n).toFixed(3), satR:+(sat1/n).toFixed(3)};
  };
  // geometry uv / instance color 诊断
  const g=b.geometry; const uv=g&&g.attributes&&g.attributes.uv;
  let uvRange=null;
  if(uv){ const arr=uv.array; let mn=[1e9,1e9],mx=[-1e9,-1e9];
    for(let i=0;i<arr.length;i+=uv.itemSize){mn[0]=Math.min(mn[0],arr[i]);mn[1]=Math.min(mn[1],arr[i+1]);
      mx[0]=Math.max(mx[0],arr[i]);mx[1]=Math.max(mx[1],arr[i+1]);} uvRange={min:mn,max:mx,count:uv.count}; }
  const ib=b.instanceBuffers&&b.instanceBuffers[0]; const ly=b.fullLayout||b.layout;
  let colorRange=null;
  if(ib&&ib.array&&ly&&ly.color){ const off=ly.color.offset, st=ib.array.length/(b.maxParticleCount||1);
    let mn=[1e9,1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9,-1e9],cnt=0;
    for(let k=0;k<Math.min(8,(b.maxParticleCount||1));k++){const base=k*st+off;
      for(let c=0;c<4;c++){const v=ib.array[base+c];mn[c]=Math.min(mn[c],v);mx[c]=Math.max(mx[c],v);}cnt++;}
    colorRange={min:mn.map(x=>+x.toFixed(3)),max:mx.map(x=>+x.toFixed(3)),samples:cnt,stride:st,offset:off}; }
  g.computeBoundingBox&&g.computeBoundingBox();
  window.__fvx={origMap,origAo,white,aoMask,mapMask,
    origAlphaCh:u.uAlphaCh&&u.uAlphaCh.value?Array.from(u.uAlphaCh.value):null,
    origAlphaOv:u.uAlphaOv&&u.uAlphaOv.value?Array.from(u.uAlphaOv.value):null,
    origGeo:g, geoClone:null, origColorArr:ib&&ib.array?Float32Array.from(ib.array):null};
  return JSON.stringify({B:${BI}, origAlphaCh:window.__fvx.origAlphaCh, origAlphaOv:window.__fvx.origAlphaOv,
    uvRange, colorRange, geoBB:g.boundingBox?{min:g.boundingBox.min.toArray(),max:g.boundingBox.max.toArray()}:null,
    mainStat:await stat('/unity-presets/textures/Tx_Mask_02_Rotated_Clamp.png'),
    aoStat:await stat('/unity-presets/textures/Gradient_topsidecut_Line_tappered.png'),
    aoMaskStat:await stat('/unity-presets/textures/Gradient_topsidecut_Line_tappered_mask.png'),
    mapMaskStat:await stat('/unity-presets/textures/Tx_Mask_02_Rotated_Clamp_mask.png')},null,1);
})()`)
console.log('prep', prep)
fs.writeFileSync(path.join(OUT, 'ab.json'), prep || '{}')

// 变体应用 / 恢复
const apply = async (name) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${BI}]; const m=b.material; const u=m.uniforms;
  const F=window.__fvx; const name=${JSON.stringify(name)};
  // 先全部恢复
  u.map.value=F.origMap; u.uAlphaMap.value=F.origAo;
  if(u.uAlphaCh&&u.uAlphaCh.value&&u.uAlphaCh.value.set&&F.origAlphaCh) u.uAlphaCh.value.set(...F.origAlphaCh);
  if(u.uAlphaOv&&u.uAlphaOv.value&&u.uAlphaOv.value.set&&F.origAlphaOv) u.uAlphaOv.value.set(...F.origAlphaOv);
  if(F.geoClone) { b.geometry=F.origGeo; F.geoClone=null; }
  if(F.origColorArr){ const ib=b.instanceBuffers&&b.instanceBuffers[0]; if(ib&&ib.array) ib.array.set(F.origColorArr); }
  if(name==='mapWhite') u.map.value=F.white;
  if(name==='aoWhite') u.uAlphaMap.value=F.white;
  if(name==='aoR') u.uAlphaOv.value.set(1,0,0,0);
  if(name==='aoMask'){ u.uAlphaMap.value=F.aoMask; u.uAlphaOv.value.set(0,0,0,1); }
  if(name==='mapMask'){ u.map.value=F.mapMask; u.uAlphaCh.value.set(0,0,0,1); }
  if(name==='geoHalf'){ const g=F.origGeo.clone(); g.scale(1,1,0.5); b.geometry=g; F.geoClone=g; }
  if(name==='cyanColor'){ const ib=b.instanceBuffers&&b.instanceBuffers[0]; const ly=b.fullLayout||b.layout;
    if(ib&&ib.array&&ly&&ly.color){ const off=ly.color.offset, st=ib.array.length/(b.maxParticleCount||1);
      for(let k=0;k<(b.maxParticleCount||1);k++){const base=k*st+off;
        ib.array[base+0]*=0.75; ib.array[base+2]*=0.9945;} } }
  if(name==='combo'){ u.map.value=F.white; u.uAlphaMap.value=F.aoMask; u.uAlphaOv.value.set(0,0,0,1);
    const g=F.origGeo.clone(); g.scale(1,1,0.5); b.geometry=g; F.geoClone=g; }
  m.uniformsNeedUpdate=true;
  return name;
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
for (const n of ['base', 'mapWhite', 'aoWhite', 'aoR', 'aoMask', 'mapMask', 'geoHalf', 'cyanColor', 'combo']) await shot(n)

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
