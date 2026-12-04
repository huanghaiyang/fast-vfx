// 运行时探针 2：逐系统在 t=0.2/0.5/0.9 采样 currentColor RGBA、currentSize、startColor/startSize、
// behaviors 类型，供与 Unity GetParticles 真值对拍；另附批次材质 defines/uniforms。
// 用法：node tools/qa-probe2.mjs [layerName]   （不传层名则全量输出）
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const PRESET = 'character_speed_buff_loop'
const TARGET = process.argv[2] || ''

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9700 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_probe2_' + Date.now())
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
  const E = window.__fastvfx_engine || window.__fastvfx_getEngine()
  const out = { target: ${JSON.stringify(TARGET)}, samples: {}, materials: [], docCheck: [] }
  const S = window.__fastvfx_store.S
  const batches = (E.quarks && E.quarks.batches) || []
  const systems = []
  const qsBatch = new Map()
  for (const b of batches) for (const qs of (b.systems || [])) { systems.push(qs); qsBatch.set(qs, b) }
  const target = ${JSON.stringify(TARGET)}
  const docByName = {}
  for (const o of S.doc.objects) docByName[o.name] = o

  function snapshot() {
    const rows = []
    for (const qs of systems) {
      const name = qs.__docName || ''
      if (target && !name.includes(target)) continue
      const parts = qs.particles || []
      const stat = { name, count: parts.length, behaviors: (qs.behaviors||[]).map(x=>x.type) }
      const doc = docByName[name]
      stat.docVisible = doc ? doc.visible : null
      const batch = qsBatch.get(qs)
      const mat = batch && batch.material
      try {
        const u = mat && mat.uniforms
        const tx=(k)=>{ const v=u&&u[k]&&u[k].value; if(!v||!v.isTexture) return null
          return { cs: JSON.stringify(v.colorSpace), img: v.image ? ((v.image.src||'').split('/').pop()||(v.image.width+'x'+v.image.height)) : 'canvas', uuid:(v.uuid||'').slice(0,8) } }
        const u4=(k)=>{ const v=u&&u[k]&&u[k].value; return v&&v.isVector4?[v.x,v.y,v.z,v.w].map(x=>+x.toFixed(3)):null }
        stat.matUuid=mat?mat.uuid.slice(0,8):null
        stat.blending=mat?mat.blending:null
        stat.transparent=mat?mat.transparent:null
        stat.depthTest=mat?mat.depthTest:null
        stat.depthWrite=mat?mat.depthWrite:null
        stat.alphaTest=mat?mat.alphaTest:null
        stat.defines=mat?Object.keys(mat.defines||{}):null
        stat.uChannel=u4('uChannel'); stat.uAlphaCh=u4('uAlphaCh'); stat.uAlphaOv=u4('uAlphaOv')
        stat.uAlpha=u&&u.uAlpha&&u.uAlpha.value!=null?+u.uAlpha.value.toFixed(3):null
        stat.texMap=tx('map'); stat.texAlphaMap=tx('uAlphaMap'); stat.texDistortMap=tx('uDistortMap'); stat.texDisolveMap=tx('uDisolveMap')
        if (doc) { stat.flipbook=doc.render?.flipbook||null; stat.uvScale=doc.render?.uvScale||null; stat.uvOffset=doc.render?.uvOffset||null; stat.blend=doc.render?.blend||null }
      } catch(e){ stat.matErr=String(e) }
      try {
        const col=(qs.behaviors||[]).find(b=>b.type==='ColorOverLife')
        if (col && col.color && col.color.alpha) stat.alphaKeys=col.color.alpha.keys.map(k=>[+k[0].toFixed(3),+k[1].toFixed(3)])
      } catch(e){ stat.alphaKeys='?' }
      try { stat.emit = qs.emissionOverTime?.genValue ? qs.emissionOverTime.genValue(qs.memory, 0.5) : null } catch(e){ stat.emit='?' }
      stat.bursts = (qs.emissionBursts||[]).length
      const alive = parts.filter(p=>p.color && p.color.w > 0)
      stat.alive = alive.length
      if (alive.length) {
        const cm=[0,0,0,0], sm=[0,0]; let sl=0
        let am=0, tm=0, agm=0, lm=0
        for (const p of alive) {
          const c=p.color; cm[0]+=c.x; cm[1]+=c.y; cm[2]+=c.z; cm[3]+=c.w
          const s=p.size; sm[0]+=s.x; sm[1]+=s.y
          sl += Math.sqrt(s.x*s.x+s.y*s.y+s.z*s.z)
          const sa=p.startColor?p.startColor.w:1
          am += sa>1e-4 ? c.w/sa : c.w
          const life=Math.max(1e-4,p.life||1); tm += (p.age||0)/life; agm+=p.age||0; lm+=p.life||0
        }
        const n=alive.length
        stat.colorMean=cm.map(v=>+(v/n).toFixed(3))
        stat.sizeMeanX=+(sm[0]/n).toFixed(3)
        stat.sizeMeanY=+(sm[1]/n).toFixed(3)
        stat.sizeMeanLen=+(sl/n).toFixed(3)
        stat.aOverStart=+(am/n).toFixed(3)
        stat.tNorm=+(tm/n).toFixed(3)
        stat.ageMean=+(agm/n).toFixed(3)
        stat.lifeMean=+(lm/n).toFixed(3)
      }
      const sc=parts[0]&&parts[0].startColor
      stat.startColor=sc?[sc.x,sc.y,sc.z,sc.w].map(v=>+v.toFixed(3)):null
      const ss=parts[0]&&parts[0].startSize
      stat.startSize=ss?[ss.x,ss.y,ss.z].map(v=>+v.toFixed(3)):null
      rows.push(stat)
    }
    return rows
  }

  for (const t of [0.2, 0.5, 0.9]) {
    E.renderFrame(t)
    await new Promise(r=>setTimeout(r,200))
    out.samples[t] = snapshot()
  }

  const seen = new Set()
  E.scene.traverse(o=>{
    const m = o.material
    if (!m || !m.uniforms || seen.has(m.uuid)) return
    seen.add(m.uuid)
    const u=m.uniforms
    const pick=(k)=>{ if(!u[k]) return null; const v=u[k].value
      if(v&&v.isVector4) return [v.x,v.y,v.z,v.w].map(x=>+x.toFixed(3))
      if(v&&v.isVector2) return [v.x,v.y].map(x=>+x.toFixed(3))
      if(typeof v==='number') return +v.toFixed(3)
      if(v&&v.image) return 'tex:'+(v.image.width||'?')+'x'+(v.image.height||'?')
      return String(v).slice(0,30) }
    const tex=(k)=>{ const v=u[k]&&u[k].value; if(!v||!v.isTexture) return null
      return { rawCS: JSON.stringify(v.colorSpace), name: v.name||'', uuid: (v.uuid||'').slice(0,8),
        img: v.image ? ((v.image.src||'').split('/').pop()||(v.image.width+'x'+v.image.height)) : 'canvas' } }
    out.materials.push({ uuid:m.uuid.slice(0,8), defines:Object.keys(m.defines||{}), blending:m.blending,
      uAlpha:pick('uAlpha'), uChannel:pick('uChannel'), uAlphaCh:pick('uAlphaCh'), uAlphaOv:pick('uAlphaOv'),
      uGammaSpace:pick('uGammaSpace'), map: (u.map&&u.map.value&&u.map.value.image) ? (u.map.value.image.src||'').split('/').pop() : (m.map?'tex':'null'),
      alphaMap: u.uAlphaMap&&u.uAlphaMap.value&&u.uAlphaMap.value.image ? (u.uAlphaMap.value.image.src||'').split('/').pop() : null,
      texMap: tex('map'), texAlphaMap: tex('uAlphaMap'), texDistortMap: tex('uDistortMap'), texDisolveMap: tex('uDisolveMap') })
  })
  out.docCheck = S.doc.objects.filter(o=>o.kind==='particles').map(o=>({name:o.name, mod:o.modules?{emission:!!o.modules.emission,shape:!!o.modules.shape,colorOL:!!o.modules.colorOverLifetime,sizeOL:!!o.modules.sizeOverLifetime,rotOL:!!o.modules.rotationOverLifetime}:null}))
  try { out.pipeline = E.pipelineState ? E.pipelineState() : null } catch(e){ out.pipeline = String(e) }
  try { out.renderer = { outputColorSpace: E.renderer.outputColorSpace, toneMapping: E.renderer.toneMapping, cm: (globalThis.THREE&&THREE.ColorManagement&&THREE.ColorManagement.enabled) } } catch(e){ out.renderer = String(e) }
  try {
    const it = S.unityLib.effects.find(e=>e.id===${JSON.stringify(PRESET)})
    const raw = await fetch('/unity-presets/'+it.file, {cache:'no-store'}).then(r=>r.json())
    const ro = raw.objects.find(o=>o.name===${JSON.stringify('FuzzAlpha')})
    out.rawModules = ro ? ro.modules : null
  } catch(e) { out.rawModules = String(e) }
  return out
})()`)

console.log(JSON.stringify(report, null, 2))

ws.close(); child.kill(); await sleep(400)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
