// 第十轮 A 线探针：#9/#2/#10 三层运行时色链、尺寸链、贴图通道均值、mesh 几何包围盒。
// 用法：node tools/qa-probe-r10.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const PRESET = 'character_speed_buff_loop'
const TARGETS = ['Radial_Flare2_add', 'CS_Trail_Wind_soft', 'Smoke_loop_flipbook_thingy_Clean_alpha_soft']

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9700 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_probe_r10_' + Date.now())
const baseUrl = 'http://127.0.0.1:5275/?seed=1234'
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  '--window-size=1024,1024', baseUrl], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let page
for (let i = 0; i < 40 && !page; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
    page = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl)
  } catch {}
  if (!page) await sleep(500)
}
if (!page) { console.error('chrome 未就绪'); process.exit(1) }

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id); pending.delete(m.id)
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)
  }
}
const send = (method, params = {}) => new Promise((res, rej) => {
  const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params }))
})
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 400))
  return r.result?.value
}

await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_store')) break; await sleep(500) }
await sleep(1200)
await evalJs(`(async()=>{ const {A} = window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(PRESET)}); })()`)
await sleep(2500)

const report = await evalJs(`(async()=>{
  const eng = window.__fastvfx_engine || window.__fastvfx_getEngine()
  const store = window.__fastvfx_store
  const rep = { samples: {} }
  const batches = (eng.quarks && eng.quarks.batches) || []
  const systems = []
  const sysBatch = new Map()
  for (const bt of batches) for (const sys of (bt.systems || [])) { systems.push(sys); sysBatch.set(sys, bt) }
  const sysState = store.S
  const docByName = {}
  for (const obj of sysState.doc.objects) docByName[obj.name] = obj
  const targets = ${JSON.stringify(TARGETS)}

  function texInfo(tex) {
    if (!tex || !tex.image) return null
    const img = tex.image
    const w = img.width || 0, h = img.height || 0
    if (!w || !h) return { w, h, note: 'no image' }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h
    const g2 = cv.getContext('2d', { willReadFrequently: true })
    try { g2.drawImage(img, 0, 0) } catch (e) { return { w, h, err: String(e) } }
    let px
    try { px = g2.getImageData(0, 0, w, h).data } catch (e) { return { w, h, err: String(e) } }
    let rr=0,gg=0,bb=0,aa=0,n=px.length/4
    for (let i=0;i<px.length;i+=4){ rr+=px[i]; gg+=px[i+1]; bb+=px[i+2]; aa+=px[i+3] }
    return { w, h, meanRGB:[rr/n/255,gg/n/255,bb/n/255].map(x=>+x.toFixed(3)), meanA:+(aa/n/255).toFixed(3), cs:JSON.stringify(tex.colorSpace) }
  }

  function snap() {
    const rows = []
    for (const sys of systems) {
      const name = sys.__docName || ''
      if (!targets.some(t => name.includes(t))) continue
      const parts = sys.particles || []
      const alive = parts.filter(p => p.color && p.color.w > 0)
      const doc = docByName[name]
      const bt = sysBatch.get(sys)
      const mat = bt && bt.material
      const stat = { name, count: parts.length, alive: alive.length, behaviors: (sys.behaviors||[]).map(x=>x.type) }
      try {
        stat.materialColor = mat && mat.color ? [mat.color.r, mat.color.g, mat.color.b].map(x=>+x.toFixed(3)) : null
        stat.blending = mat ? mat.blending : null
        const un = mat && mat.uniforms
        const v4=(k)=>{ const x=un&&un[k]&&un[k].value; return x&&x.isVector4?[x.x,x.y,x.z,x.w].map(z=>+z.toFixed(3)):null }
        stat.uChannel=v4('uChannel'); stat.uAlphaCh=v4('uAlphaCh'); stat.uAlphaOv=v4('uAlphaOv')
        stat.uAlpha=un&&un.uAlpha&&un.uAlpha.value!=null?+un.uAlpha.value.toFixed(3):null
        stat.texMap = un&&un.map&&un.map.value ? texInfo(un.map.value) : null
        stat.texAlpha = un&&un.uAlphaMap&&un.uAlphaMap.value ? texInfo(un.uAlphaMap.value) : null
        stat.texDistort = un&&un.uDistortMap&&un.uDistortMap.value ? texInfo(un.uDistortMap.value) : null
        const mp = un&&un.map&&un.map.value
        if (mp) stat.mapRepeat = [mp.repeat.x, mp.repeat.y].map(z=>+z.toFixed(3)), stat.mapWrap = [mp.wrapS, mp.wrapT]
        stat.defines = mat && mat.defines ? [...mat.defines] : null
      } catch(e){ stat.matErr=String(e) }
      if (alive.length) {
        const cm=[0,0,0,0], sc=[0,0,0,0], sm=[0,0,0], pm=[0,0,0]; let tm=0
        for (const p of alive) {
          const cc=p.color; cm[0]+=cc.x;cm[1]+=cc.y;cm[2]+=cc.z;cm[3]+=cc.w
          const st=p.startColor; if(st){sc[0]+=st.x;sc[1]+=st.y;sc[2]+=st.z;sc[3]+=st.w}
          const sz=p.size; sm[0]+=sz.x;sm[1]+=sz.y;sm[2]+=sz.z
          const pp=p.position; pm[0]+=pp.x;pm[1]+=pp.y;pm[2]+=pp.z
          tm += Math.max(1e-4,p.age||0)/Math.max(1e-4,p.life||1)
        }
        const n=alive.length
        stat.colorMean=cm.map(v=>+(v/n).toFixed(3))
        stat.startColorMean=sc.map(v=>+(v/n).toFixed(3))
        stat.sizeMean=sm.map(v=>+(v/n).toFixed(3))
        stat.posMean=pm.map(v=>+(v/n).toFixed(3))
        stat.tNorm=+(tm/n).toFixed(3)
        let mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9]
        for (const p of alive){ for(let k=0;k<3;k++){ const v=[p.position.x,p.position.y,p.position.z][k]; if(v<mn[k])mn[k]=v; if(v>mx[k])mx[k]=v } }
        stat.posBBox= { mn:mn.map(x=>+x.toFixed(3)), mx:mx.map(x=>+x.toFixed(3)), size:mn.map((x,k)=>+(mx[k]-x).toFixed(3)) }
      }
      try {
        const geo = sys.rendererSettings && sys.rendererSettings.instancingGeometry
        if (geo) {
          geo.computeBoundingSphere()
          const bs=geo.boundingSphere
          stat.geo = { radius: +(bs?bs.radius:0).toFixed(3), center: bs?[bs.center.x,bs.center.y,bs.center.z].map(x=>+x.toFixed(3)):null, verts: geo.attributes.position?geo.attributes.position.count:0 }
          const pos=geo.attributes.position
          if(pos){ let gmn=[1e9,1e9,1e9], gmx=[-1e9,-1e9,-1e9]
            for(let i=0;i<pos.count;i++){ for(let k=0;k<3;k++){ const v=pos.getComponent(i,k); if(v<gmn[k])gmn[k]=v; if(v>gmx[k])gmx[k]=v } }
            stat.geoBBox={ mn:gmn.map(x=>+x.toFixed(3)), mx:gmx.map(x=>+x.toFixed(3)), size:gmn.map((x,k)=>+(gmx[k]-x).toFixed(3)) } }
        }
        const em = sys.emitter
        if (em && em.matrixWorld) {
          em.updateMatrixWorld(true)
          const wq=new THREE.Quaternion(), ws2=new THREE.Vector3(), wsc=new THREE.Vector3()
          em.matrixWorld.decompose(wq, ws2, wsc)
          stat.emitterWorldScale=[wsc.x,wsc.y,wsc.z].map(x=>+x.toFixed(3))
        }
      } catch(e){ stat.geoErr=String(e) }
      if (doc) {
        stat.doc = { size3D: doc.size3D, size: doc.size, sizeY: doc.sizeY, sizeZ: doc.sizeZ,
          sizeBase: doc.sizeBase, lengthScale: doc.render?.lengthScale,
          meshBounds: doc.render?.meshBounds ? doc.render.meshBounds.worldSize || doc.render.meshBounds.size : null,
          startColor: doc.startColor?.max, colorLife: doc.colorLife,
          uvScale: doc.render?.uvScale, blend: doc.render?.blend }
      }
      rows.push(stat)
    }
    return rows
  }

  for (const t of [0.2, 0.5, 0.9]) {
    eng.renderFrame(t)
    await new Promise(r=>setTimeout(r,200))
    rep.samples[t] = snap()
  }
  return rep
})()`)

console.log(JSON.stringify(report, null, 2))
fs.writeFileSync(path.join(process.cwd(), 'tmp-probe-r10.json'), JSON.stringify(report, null, 2))
ws.close(); child.kill(); await sleep(400)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
