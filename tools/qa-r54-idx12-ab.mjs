#!/usr/bin/env node
// r54 / ROADMAP P1-7 · idx12 残余决定性 A/B（在 r53 已修正的 Unity 真值几何基线上）
//
// 口径：与 tmp-r52/silver/r53fix-product_idx12/frame09 逐位一致（base 验证）。
//       同一会话 / 同一 t=2.0 / solo idx12 / 1024x1024 holder；只替换运行时
//       uniform / texture / geometry / particleNum / blending，不改产品代码、不注入拟合系数。
//
// 待分离候选（P1-7 DoD）：
//   A. _AlphaOverride `ChannelPickerAdd` 的 [1,1,1,0] → saturate(3L) 饱和      : aoR / aoMask / aoWhite
//   B. 主贴图 RGB 灰度 / alpha 通道                                            : mapMask / mapWhite
//   C. 11 个粒子位置重合导致 NormalBlending 多层 alpha 累积                     : oneParticle
//   D. 混合模式                                                               : additive
//   E. Custom1.x 颜色亮度乘子                                                  : noCustom1
//   F. mesh 朝向                                                              : rotY / rotX
//   G. 组合上界                                                               : combo
//
// 输出：每变体 PNG + ab-probe.json（运行时状态 dump）+ 由 Python 量化。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const IDX = 12
const T = 2.0
const OUT = path.resolve(process.env.OUT || 'tmp-r54/idx12-ab')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_r54_ab_' + Date.now())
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
const found = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const bs=e.quarks?.batches||[]; let B=-1, hits=[];
  bs.forEach((b,i)=>{ const m=b.material; const g=b.geometry;
    const hasAo=!!(m&&m.uniforms&&m.uniforms.uAlphaMap&&m.uniforms.uAlphaMap.value);
    const cnt=g&&g.attributes&&g.attributes.position?g.attributes.position.count:0;
    if(hasAo && cnt>4 && cnt<2000){ B=i; hits.push({i,cnt,type:b.constructor&&b.constructor.name}); }
  });
  return JSON.stringify({B,hits});
})()`)
console.log('target', found)
const F = JSON.parse(found || '{}')
if (!(F.B >= 0)) { console.error('未找到 idx12 batch'); ws.close(); child.kill(); process.exit(2) }
const BI = F.B

// 运行时状态 dump + 准备纹理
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
  const stat=async(url)=>{ const bm=await load(url); const cv=document.createElement('canvas');
    cv.width=bm.width;cv.height=bm.height;const ctx=cv.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bm,0,0); const d=ctx.getImageData(0,0,cv.width,cv.height).data;
    let r=0,g=0,bb=0,a=0,n=d.length/4, sat3=0, sat1=0;
    for(let i=0;i<d.length;i+=4){ r+=d[i];g+=d[i+1];bb+=d[i+2];a+=d[i+3];
      if(d[i]+d[i+1]+d[i+2]>=250)sat3++; if(d[i]>=250)sat1++; }
    return {size:[bm.width,bm.height], mean:[+(r/n).toFixed(1),+(g/n).toFixed(1),+(bb/n).toFixed(1),+(a/n).toFixed(1)],
      sat3:+(sat3/n).toFixed(3), satR:+(sat1/n).toFixed(3)};
  };
  // 所有 uniform 摘要
  const uni={};
  for(const k of Object.keys(u)){
    const v=u[k]&&u[k].value;
    if(v==null){uni[k]=null;continue;}
    if(typeof v==='number')uni[k]=v;
    else if(typeof v==='boolean')uni[k]=v;
    else if(v.isTexture||v.isCanvasTexture)uni[k]='Texture:'+(v.image?(v.image.width+'x'+v.image.height):'?');
    else if(v.toArray)uni[k]=Array.from(v.toArray()).slice(0,6);
    else uni[k]=String(v).slice(0,60);
  }
  // 找 ParticleSystem 对象（含 particles / particleNum / uberfxCustom1）
  let sys=null;
  const walk=(o,d)=>{ if(!o||d>4||sys)return;
    if(o.particleNum!==undefined&&o.particles){sys=o;return;}
    for(const k of Object.keys(o)){if(k.startsWith('_')||k==='parent')continue;
      const v=o[k]; if(v&&typeof v==='object')walk(v,d+1); if(sys)return;} };
  try{walk(e.quarks,0)}catch(err){}
  let sysInfo=null;
  if(sys){
    const ps=sys.particles.slice(0,sys.particleNum);
    const rng=(f)=>({min:Math.min(...ps.map(f)),max:Math.max(...ps.map(f))});
    sysInfo={num:sys.particleNum, worldSpace:sys.worldSpace,
      px:rng(p=>p.position.x),py:rng(p=>p.position.y),pz:rng(p=>p.position.z),
      sx:rng(p=>p.size.x),sy:rng(p=>p.size.y),sz:rng(p=>p.size.z),
      color0:ps[0]&&ps[0].color?Array.from(ps[0].color.toArray?ps[0].color.toArray():[]):null,
      c1:!!sys.uberfxCustom1,
      c1x:sys.uberfxCustom1?Array.from(sys.uberfxCustom1.xTable).slice(0,8):null};
  }
  // doc 的 brightness / startColor / gradient
  const {S}=window.__fastvfx_store; const o=S.doc.objects[${IDX}];
  const g=b.geometry; g.computeBoundingBox&&g.computeBoundingBox();
  const uv=g&&g.attributes&&g.attributes.uv; let uvRange=null;
  if(uv){const arr=uv.array;let mn=[1e9,1e9],mx=[-1e9,-1e9];
    for(let i=0;i<arr.length;i+=uv.itemSize){mn[0]=Math.min(mn[0],arr[i]);mn[1]=Math.min(mn[1],arr[i+1]);
      mx[0]=Math.max(mx[0],arr[i]);mx[1]=Math.max(mx[1],arr[i+1]);} uvRange={min:mn,max:mx,count:uv.count};}
  window.__fvx={origMap,origAo,white,aoMask,mapMask,origGeo:g,geoClone:null,
    origAlphaCh:u.uAlphaCh&&u.uAlphaCh.value?Array.from(u.uAlphaCh.value):null,
    origAlphaOv:u.uAlphaOv&&u.uAlphaOv.value?Array.from(u.uAlphaOv.value):null,
    origChannel:u.uChannel&&u.uChannel.value?Array.from(u.uChannel.value):null,
    origBlending:{mode:m.blending,src:m.blendSrc,dst:m.blendDst,premul:m.premultipliedAlpha,
      depthTest:m.depthTest,depthWrite:m.depthWrite,transparent:m.transparent,opacity:m.opacity},
    sys, origC1:sys?sys.uberfxCustom1:null, origNum:sys?sys.particleNum:null};
  return JSON.stringify({B:${BI}, uni, blending:window.__fvx.origBlending, sysInfo, uvRange,
    geoBB:g.boundingBox?{min:g.boundingBox.min.toArray(),max:g.boundingBox.max.toArray()}:null,
    doc:{brightness:o.brightness,startColor:o.startColor,gradient:o.gradient,colorLife:o.colorLife,
      custom1:o.custom1,blend:o.render&&o.render.blend},
    mainStat:await stat('/unity-presets/textures/Tx_Mask_02_Rotated_Clamp.png'),
    aoStat:await stat('/unity-presets/textures/Gradient_topsidecut_Line_tappered.png'),
    aoMaskStat:await stat('/unity-presets/textures/Gradient_topsidecut_Line_tappered_mask.png'),
    mapMaskStat:await stat('/unity-presets/textures/Tx_Mask_02_Rotated_Clamp_mask.png')},null,1);
})()`)
console.log('prep', prep)
fs.writeFileSync(path.join(OUT, 'ab-probe.json'), prep || '{}')

// 变体应用 / 恢复（每次先全部恢复，再单独打开目标开关）
const apply = async (name) => ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const b=e.quarks.batches[${BI}]; const m=b.material; const u=m.uniforms;
  const F=window.__fvx; const name=${JSON.stringify(name)};
  // restore all
  u.map.value=F.origMap; u.uAlphaMap.value=F.origAo;
  if(u.uAlphaCh&&u.uAlphaCh.value&&u.uAlphaCh.value.set&&F.origAlphaCh) u.uAlphaCh.value.set(...F.origAlphaCh);
  if(u.uAlphaOv&&u.uAlphaOv.value&&u.uAlphaOv.value.set&&F.origAlphaOv) u.uAlphaOv.value.set(...F.origAlphaOv);
  if(u.uChannel&&u.uChannel.value&&u.uChannel.value.set&&F.origChannel) u.uChannel.value.set(...F.origChannel);
  if(F.geoClone){ b.geometry=F.origGeo; F.geoClone=null; }
  m.blending=F.origBlending.mode; m.blendSrc=F.origBlending.src; m.blendDst=F.origBlending.dst;
  m.depthTest=F.origBlending.depthTest; m.depthWrite=F.origBlending.depthWrite;
  m.transparent=F.origBlending.transparent; m.opacity=F.origBlending.opacity;
  if(F.sys){ F.sys.particleNum=F.origNum; F.sys.uberfxCustom1=F.origC1; }
  // apply
  if(name==='aoR') u.uAlphaOv.value.set(1,0,0,0);
  if(name==='aoMask'){ u.uAlphaMap.value=F.aoMask; u.uAlphaOv.value.set(0,0,0,1); }
  if(name==='aoWhite') u.uAlphaMap.value=F.white;
  if(name==='mapMask'){ u.map.value=F.mapMask; u.uAlphaCh.value.set(0,0,0,1); }
  if(name==='mapWhite') u.map.value=F.white;
  if(name==='additive') m.blending=2; // THREE.AdditiveBlending
  if(name==='noCustom1' && F.sys) F.sys.uberfxCustom1=null;
  if(name==='rotY'){ const g=F.origGeo.clone(); g.rotateY(Math.PI/2); b.geometry=g; F.geoClone=g; }
  if(name==='rotX'){ const g=F.origGeo.clone(); g.rotateX(Math.PI/2); b.geometry=g; F.geoClone=g; }
  if(name==='combo'){ u.uAlphaOv.value.set(1,0,0,0); if(F.sys) F.sys.uberfxCustom1=null; }
  m.uniformsNeedUpdate=true; m.needsUpdate=true;
  return name;
})()`)

const shot = async (name) => {
  await apply(name)
  await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const {S}=window.__fastvfx_store;
    S.playing=false; S.time=${T}; e.renderFrame(${T}); return 1 })()`)
  // oneParticle：renderFrame 内 seek 会重算模拟，故在渲染后改 particleNum 再刷 batch + 重绘
  if (name === 'oneParticle') {
    const r = await ev(`(()=>{
      const e=window.__fastvfx_getEngine(); const F=window.__fvx;
      if(!F.sys) return 'no sys';
      F.sys.particleNum=1;
      for(const b of e.quarks.batches) b.update&&b.update();
      e.renderer.render(e.scene,e.camera);
      return 'num='+F.sys.particleNum;
    })()`)
    console.log('oneParticle post', r)
  }
  await sleep(320)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const r = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(r.data, 'base64'))
  console.log('saved', name, fs.statSync(f).size)
}
for (const n of ['base', 'aoR', 'aoMask', 'aoWhite', 'mapMask', 'mapWhite', 'oneParticle',
                 'additive', 'noCustom1', 'rotY', 'rotX', 'combo']) await shot(n)

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
