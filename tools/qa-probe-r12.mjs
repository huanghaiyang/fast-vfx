// 第十二轮 C 线探针：#2 Radial / #10 Smoke 逐粒子位置/尺寸/色/龄期/速度 + 屏幕投影与两两重叠。
// 用法：node tools/qa-probe-r12.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const PRESET = 'character_speed_buff_loop'
const TARGETS = ['Radial_Flare2_add', 'Smoke_loop_flipbook_thingy_Clean_alpha_soft']

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9700 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_probe_r12_' + Date.now())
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
  const docByName = {}
  for (const obj of store.S.doc.objects) docByName[obj.name] = obj
  const targets = ${JSON.stringify(TARGETS)}
  const cam = eng.camera
  const mv = cam.matrixWorldInverse.elements
  const pm = cam.projectionMatrix.elements
  function project(x, y, z) {
    const ex = mv[0]*x+mv[1]*y+mv[2]*z+mv[3]
    const ey = mv[4]*x+mv[5]*y+mv[6]*z+mv[7]
    const ez = mv[8]*x+mv[9]*y+mv[10]*z+mv[11]
    const ew = mv[12]*x+mv[13]*y+mv[14]*z+mv[15]
    const cx = pm[0]*ex+pm[1]*ey+pm[2]*ez+pm[3]*ew
    const cy = pm[4]*ex+pm[5]*ey+pm[6]*ez+pm[7]*ew
    const cw = pm[12]*ex+pm[13]*ey+pm[14]*ez+pm[15]*ew
    const nx = cx/cw, ny = cy/cw, nz = ez/ew
    return { x: +((nx*0.5+0.5)*1024).toFixed(1), y: +((1-ny*0.5)*1024).toFixed(1), z: +nz.toFixed(3) }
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
      const stat = { name, count: parts.length, alive: alive.length, behaviors: (sys.behaviors||[]).map(x=>x.type) }
      if (doc) {
        stat.doc = {
          emission: doc.emission,
          size: doc.size, size3D: doc.size3D, sizeY: doc.sizeY, sizeZ: doc.sizeZ, sizeBase: doc.sizeBase,
          sizeOL: doc.sizeOL, gradient: doc.gradient, startColor: doc.startColor?.max,
          velocityOL: doc.velocityOL ? { enabled: doc.velocityOL.enabled, radial: doc.velocityOL.radial, speedModifier: doc.velocityOL.speedModifier, x: doc.velocityOL.x, y: doc.velocityOL.y, z: doc.velocityOL.z, orbitalY: doc.velocityOL.orbitalY } : null,
          motion: doc.motion, localScale: doc.transform?.scale, blend: doc.render?.blend, uvScale: doc.render?.uvScale
        }
      }
      if (alive.length) {
        const arr = []
        let cm=[0,0,0,0], sm=[0,0,0], vm=[0,0,0], pm=[0,0,0], tm=0, lifeSum=0
        const v3 = (v) => [+v.x.toFixed(4),+v.y.toFixed(4),+v.z.toFixed(4)]
        for (const p of alive) {
          const t = Math.min(1, Math.max(0, p.age / Math.max(1e-4, p.life)))
          const v = project(p.position.x, p.position.y, p.position.z)
          const sx = v.x, sy = v.y, sz = v.z
          arr.push({
            pos: v3(p.position), size: v3(p.size), vel: p.velocity ? v3(p.velocity) : null,
            color: [+p.color.x.toFixed(3),+p.color.y.toFixed(3),+p.color.z.toFixed(3),+p.color.w.toFixed(3)],
            age: +p.age.toFixed(3), life: +p.life.toFixed(3), tNorm: +t.toFixed(3),
            screen: [sx, sy, +sz.toFixed(3)]
          })
          cm[0]+=p.color.x;cm[1]+=p.color.y;cm[2]+=p.color.z;cm[3]+=p.color.w
          sm[0]+=p.size.x;sm[1]+=p.size.y;sm[2]+=p.size.z
          if(p.velocity){vm[0]+=p.velocity.x;vm[1]+=p.velocity.y;vm[2]+=p.velocity.z}
          pm[0]+=p.position.x;pm[1]+=p.position.y;pm[2]+=p.position.z
          tm+=t; lifeSum+=p.life
        }
        const n=alive.length
        stat.colorMean=cm.map(v=>+(v/n).toFixed(3))
        stat.sizeMean=sm.map(v=>+(v/n).toFixed(3))
        stat.velMean=vm.map(v=>+(v/n).toFixed(3))
        stat.posMean=pm.map(v=>+(v/n).toFixed(3))
        stat.tNorm=+(tm/n).toFixed(3)
        stat.lifeMean=+(lifeSum/n).toFixed(3)
        let mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9], smn=[1e9,1e9], smx=[-1e9,-1e9]
        for (const q of arr){ for(let k=0;k<3;k++){ const v=q.pos[k]; if(v<mn[k])mn[k]=v; if(v>mx[k])mx[k]=v }
          for(let k=0;k<2;k++){ const v=q.screen[k]; if(v<smn[k])smn[k]=v; if(v>smx[k])smx[k]=v } }
        stat.posBBox={ mn:mn.map(x=>+x.toFixed(3)), mx:mx.map(x=>+x.toFixed(3)), size:mn.map((x,k)=>+(mx[k]-x).toFixed(3)) }
        stat.screenBBox={ mn:smn.map(x=>+x.toFixed(1)), mx:smx.map(x=>+x.toFixed(1)), size:smn.map((x,k)=>+(smx[k]-x).toFixed(1)) }
        // 两两：世界距离 / 屏幕距离 / 屏幕半径和（世界尺寸按 z 投影粗估）
        let minW=1e9, minS=1e9, overlapPairs=0, pairs=0
        for(let i=0;i<arr.length;i++) for(let j=i+1;j<arr.length;j++){
          const a=arr[i], b=arr[j]; pairs++
          const dw=Math.hypot(a.pos[0]-b.pos[0],a.pos[1]-b.pos[1],a.pos[2]-b.pos[2])
          const ds=Math.hypot(a.screen[0]-b.screen[0],a.screen[1]-b.screen[1])
          if(dw<minW)minW=dw; if(ds<minS)minS=ds
          const ra=(a.size[0]+a.size[1])/4, rb=(b.size[0]+b.size[1])/4
          // 屏幕像素半径粗估：世界半径 / 距离 × 焦距（1024/(2tan(fov/2))）
          const f=1024/(2*Math.tan(cam.fov*Math.PI/360))
          const dza=Math.max(1e-3,a.screen[2]), dzb=Math.max(1e-3,b.screen[2])
          const pra=ra/dza*f, prb=rb/dzb*f
          if(ds < pra+prb) overlapPairs++
        }
        stat.pairwise={ pairs, minWorld: +minW.toFixed(3), minScreen: +minS.toFixed(1), overlapPairs }
        stat.particles = arr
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
  rep.camera = { fov: cam.fov, position: [cam.position.x,cam.position.y,cam.position.z], aspect: cam.aspect }
  return rep
})()`)

console.log(JSON.stringify(report, null, 2))
fs.writeFileSync(path.join(process.cwd(), 'tmp-probe-r12.json'), JSON.stringify(report, null, 2))
ws.close(); child.kill(); await sleep(400)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
