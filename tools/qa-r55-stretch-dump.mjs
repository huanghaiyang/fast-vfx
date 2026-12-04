#!/usr/bin/env node
// r55 / P2-2 · rpw Stretch 批次运行时取证（只读，不改产品代码）。
// 对照 Unity QuadProbe 真值（r42-quadprobe-rpw.log）：
//   idx19 t=0.625 particles=51 / t=1.875 38 / t=3.125 30，vel=(0,0,0)，
//   quadEdge=(8.743,3.493)/(8.459,3.791)/(8.347,3.455)，curSize=2.078/3.681/1.446，
//   startXY=(2,5)，lengthScale=-1.5。
//   idx21 startSpeed=TwoConstants 0.01~1，velocityOL y=0~2，lengthScale=-1。
// dump：每 Stretch 批次的 particleNum / velocity.xyz 模长分布（interleaved 正确读法）/
//       velocity.w(=lengthFactor) / size.x/y / 粒子位置 / speedFactor / behaviors。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const OUT = path.resolve('tmp-r55')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_r55_dump_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1124,1124',
  `${process.env.BASE_URL || 'http://127.0.0.1:5275/'}?seed=1234${process.env.EXTRA_QUERY ? '&' + process.env.EXTRA_QUERY : ''}`], { stdio: 'ignore' })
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
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset('rock_pulsing_wall'); return 1 })()`)
for (let w = 0; w < 40; w++) {
  const n = await ev(`(()=>{const {S}=window.__fastvfx_store;return (S.doc?.objects||[]).length})()`)
  if (n === 24) break
  await sleep(400)
}
await sleep(1800)
await ev(`(()=>{ const {S}=window.__fastvfx_store;
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach(e=>e.style.display='none');
  document.querySelectorAll('vite-error-overlay').forEach(e=>e.remove()); return 1 })()`)

// Stretch 批次索引 + doc 对应（按 __docName / renderMode）
const hits = await ev(`(()=>{
  const e=window.__fastvfx_getEngine(); const bs=e.quarks?.batches||[];
  const out=[];
  bs.forEach((b,i)=>{
    const st=(b.settings&&b.settings.rendererEmitterSettings)||{};
    const rm=b.settings?String(b.settings.renderMode):null;
    if(rm==='StretchedBillBoard'||rm==='1'){
      const g=b.geometry; const n=g?g.instanceCount:0;
      out.push({i, docName:null, rm, speedFactor:st.speedFactor, lengthFactor:st.lengthFactor,
                cap:n, defines:Object.keys(b.material?.defines||{})});
    }
  });
  return JSON.stringify(out);
})()`)
console.log('stretch batches:', hits)
fs.writeFileSync(path.join(OUT, 'stretch-batches.json'), hits || '[]')
const SB = JSON.parse(hits || '[]')
if (!SB.length) { console.error('无 Stretch 批次'); ws.close(); child.kill(); process.exit(2) }

// doc 侧 idx19/21 字段（速度来源链）
const docInfo = await ev(`(()=>{
  const {S}=window.__fastvfx_store; const d=S.doc;
  const pick=(i)=>{ const o=d.objects[i]; return {name:o.name, startSpeed:o.startSpeed, motion:o.motion,
    velocityOL:o.velocityOL, size3D:o.size3D, sizeBase:o.sizeBase, sizeOL:o.sizeOL,
    render:{...o.render}, spin:o.spin}; };
  return JSON.stringify({idx19:pick(19), idx21:pick(21)});
})()`)
fs.writeFileSync(path.join(OUT, 'stretch-doc.json'), docInfo || '{}')

// 逐时刻 dump（QuadProbe 同刻 + 2.0）
const TIMES = [0.625, 1.875, 2.0, 3.125]
const frames = {}
for (const t of TIMES) {
  for (const w of [0, t * 0.35, t * 0.7]) await ev(`(()=>{window.__fastvfx_getEngine().renderFrame(${w});return 1})()`)
  const d = await ev(`(()=>{
    const e=window.__fastvfx_getEngine(); const bs=e.quarks.batches;
    const out={};
    ${JSON.stringify(SB.map(x => x.i))}.forEach((bi)=>{
      const b=bs[bi]; const g=b.geometry;
      const n=g?g.instanceCount:0;
      const rec={n, velW:null, vel:null, pos:null, sz:null};
      const va=g&&g.attributes&&g.attributes.velocity;
      if(va&&va.array&&n>0){
        const a=va.array;
        const stride=(va.data&&va.data.stride)||va.itemSize||4;
        const off=va.offset||0;
        let mx=0,sum=0,zs=0,cnt=0; const ws=[];
        for(let k=0;k<n;k++){
          const base=off+k*stride;
          if(base+3>=a.length) break;
          const L=Math.hypot(a[base],a[base+1],a[base+2]);
          if(L>mx)mx=L; sum+=L; if(L<5e-3)zs++; cnt++;
          if(ws.length<12) ws.push(+(a[base+3]).toFixed(3));
        }
        rec.vel={max:+mx.toFixed(5), mean:+(sum/Math.max(1,cnt)).toFixed(5), under5e3:zs, cnt};
        rec.velW=ws;
      }
      const pa=g&&g.attributes&&g.attributes.position;
      if(pa&&pa.array&&n>0){
        const a=pa.array; const stride=(pa.data&&pa.data.stride)||4; const off=pa.offset||0;
        const ps=[];
        for(let k=0;k<Math.min(n,60);k++){
          const base=off+k*stride;
          if(base+2>=a.length)break;
          ps.push([+a[base].toFixed(3),+a[base+1].toFixed(3),+a[base+2].toFixed(3)]);
        }
        rec.pos=ps;
      }
      const sa=g&&g.attributes&&g.attributes.size;
      if(sa&&sa.array&&n>0){
        const a=sa.array; const stride=(sa.data&&sa.data.stride)||4; const off=sa.offset||0;
        let sxmin=1e9,sxmax=-1e9,symin=1e9,symax=-1e9;
        const head=[];
        for(let k=0;k<n;k++){
          const base=off+k*stride;
          if(base+2>=a.length)break;
          sxmin=Math.min(sxmin,a[base]);sxmax=Math.max(sxmax,a[base]);
          symin=Math.min(symin,a[base+1]);symax=Math.max(symax,a[base+1]);
          if(head.length<8)head.push([+a[base].toFixed(3),+a[base+1].toFixed(3)]);
        }
        rec.sz={x:[+sxmin.toFixed(3),+sxmax.toFixed(3)], y:[+symin.toFixed(3),+symax.toFixed(3)], head};
      }
      out[bi]=rec;
    });
    return JSON.stringify(out);
  })()`)
  frames[t] = JSON.parse(d || '{}')
  console.log(`t=${t}:`, Object.entries(frames[t]).map(([bi, r]) => `b${bi} n=${r.n} vel[max=${r.vel?.max} mean=${r.vel?.mean} <5e-3:${r.vel?.under5e3}/${r.vel?.cnt}] w0=${r.velW?.[0]} sz.x=[${r.sz?.x}] sz.y=[${r.sz?.y}]`).join(' | '))
}
fs.writeFileSync(path.join(OUT, 'stretch-frames.json'), JSON.stringify({ times: TIMES, frames }, null, 1))

// behaviors 列表（velocityOL 消费链）
const beh = await ev(`(()=>{ return JSON.stringify({note:'batches 无 system 引用（引擎重构后），velocityOL 消费链见 quarksBridge.ts'}); })()`)
console.log('behaviors:', beh)
fs.writeFileSync(path.join(OUT, 'stretch-behaviors.json'), beh || '[]')

ws.close(); child.kill(); await sleep(300)
process.exit(0)
