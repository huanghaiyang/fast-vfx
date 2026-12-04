#!/usr/bin/env node
// r54 / P1-7 · 第二轮：粒子 startRotation 语义 A/B
// Unity api: systems[12].startRotation = TwoConstants [6.283185, 0] ⇒ 每粒子随机 0~2π。
// doc: spin.angleMin=360 / angleMax=0。11 个粒子位置重合，靠旋转分布拼成圆环线圈；
//      若 Web 没铺开旋转就会叠成横 S 带（r54 第一轮视觉所见）。
// 本脚本只读 dump 运行时 particle.rotation，并做「按 Unity 语义均匀铺开 0~2π」的 A/B，
// 不改产品代码、不注入拟合系数（均匀分布是 Unity TwoConstants 的语义上界，不是调参）。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const IDX = 12, T = 2.0
const OUT = path.resolve('tmp-r54/idx12-rot')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_r54_rot_' + Date.now())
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
for (let w = 0; w < 40; w++) { const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`); if (n === 14) break; await sleep(400) }
await sleep(1800)
await ev(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc; d.objects.forEach((o,i)=>o.visible=(i===${IDX})); S.version++; return 1 })()`)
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

// 找 ParticleSystem 对象（particles / particleNum / uberfxCustom1）与 batch
const prep = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); let sys=null;
  const walk=(o,d)=>{ if(!o||d>4||sys)return;
    if(o.particleNum!==undefined&&o.particles){sys=o;return;}
    for(const k of Object.keys(o)){if(k.startsWith('_')||k==='parent')continue;
      const v=o[k]; if(v&&typeof v==='object')walk(v,d+1); if(sys)return;} };
  try{walk(e.quarks,0)}catch(err){}
  window.__fvx={sys, origC1:sys?sys.uberfxCustom1:null, origNum:sys?sys.particleNum:null};
  if(!sys) return JSON.stringify({err:'no sys'});
  const ps=sys.particles.slice(0,sys.particleNum);
  const rots=ps.map(p=>{
    const r=p.rotation;
    if(r==null)return null;
    if(typeof r==='number')return {type:'number',v:+r.toFixed(4)};
    if(r.toArray)return {type:'vec',v:r.toArray().map(x=>+x.toFixed(4))};
    return {type:typeof r, v:String(r)};
  });
  return JSON.stringify({num:sys.particleNum, rotations:rots,
    sizes:ps.map(p=>+p.size.x.toFixed(3)),
    ages:ps.map(p=>+(p.age||0).toFixed(3)),
    c1:!!sys.uberfxCustom1,
    batches:(e.quarks.batches||[]).length},null,1);
})()`)
console.log('prep', prep)
fs.writeFileSync(path.join(OUT, 'rot-probe.json'), prep || '{}')

// A/B：renderFrame 后改粒子 rotation 再刷 batch + 重绘
const shot = async (name) => {
  await ev(`(()=>{ const e=window.__fastvfx_getEngine(); const {S}=window.__fastvfx_store;
    S.playing=false; S.time=${T}; e.renderFrame(${T}); return 1 })()`)
  const r = await ev(`(()=>{
    const e=window.__fastvfx_getEngine(); const F=window.__fvx; const sys=F.sys;
    const name=${JSON.stringify(name)};
    if(!sys) return 'no sys';
    sys.particleNum=F.origNum; sys.uberfxCustom1=F.origC1;
    if(name==='noC1') sys.uberfxCustom1=null;
    if(name==='rotSpread'||name==='rotSpread_noC1'||name==='rotSpread_aoR'){
      const n=sys.particleNum;
      for(let i=0;i<n;i++){
        const p=sys.particles[i]; const a=2*Math.PI*i/n;
        if(typeof p.rotation==='number') p.rotation=a;
        else if(p.rotation&&p.rotation.set) p.rotation.set(0,0,a);
        else if(p.rotation&&p.rotation.toArray) { /* vec3: set z */ p.rotation.z=a; }
      }
      if(name==='rotSpread_noC1') sys.uberfxCustom1=null;
    }
    for(const b of e.quarks.batches) b.update&&b.update();
    if(name==='rotSpread_aoR'){
      for(const b of e.quarks.batches){ const m=b.material;
        if(m&&m.uniforms&&m.uniforms.uAlphaOv&&m.uniforms.uAlphaOv.value&&m.uniforms.uAlphaOv.value.set)
          m.uniforms.uAlphaOv.value.set(1,0,0,0); }
    }
    e.renderer.render(e.scene,e.camera);
    return 'ok n='+sys.particleNum;
  })()`)
  console.log(name, 'post', r)
  await sleep(320)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const cap = await send('Page.captureScreenshot', opts)
  const f = path.join(OUT, name + '.png')
  fs.writeFileSync(f, Buffer.from(cap.data, 'base64'))
  console.log('saved', name, fs.statSync(f).size)
}
for (const n of ['base', 'noC1', 'rotSpread', 'rotSpread_noC1', 'rotSpread_aoR']) await shot(n)
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
