// 主 preset 逐层 A/B 回归：同一 Chrome 会话内，先抓 AFTER（新曲线行为生效），
// 再运行时摘除本轮新增 behavior 作为 BEFORE 近似，逐层算 peak/bbox/meanLum/brightFrac。
// 用法: node tools/qa-layer-ab.mjs [preset] [outJson] [size]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const PRESET = process.argv[2] || 'character_speed_buff_loop'
const OUT = process.argv[3] || path.join('docs', 'unity-probe/layer-ab.json')
const S = Number(process.argv[4] || 1024)
const TIMES = [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6]
const NEW_TYPES = ['ForceOverLifeTracks', 'LimitVelocityTracks', 'RotationOverLifeTracks',
  'SizeBySpeedTracks', 'ColorBySpeedTracks', 'RotationBySpeedTracks', 'TasFrameOverTime']

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || `.fvx_lab_${Date.now()}`)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  `--window-size=${S + 200},${S + 200}`, `http://127.0.0.1:5275/?seed=1234`], { stdio: 'ignore' })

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
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) }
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
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(PRESET)}); })()`)
await sleep(2500)

const report = await evalJs(`(async()=>{
  const eng = window.__fastvfx_getEngine()
  const {S} = window.__fastvfx_store
  const doc = S.doc
  const N = doc.objects.length
  const NEW = new Set(${JSON.stringify(NEW_TYPES)})

  function liveKeys(obj) {
    return (obj.tracks||[]).filter(t=>t && t.source==='api' && t.enabled!==false).map(t=>t.key)
  }
  function matchSys(sys, obj) {
    return String(sys.__docId||'')===String(obj.id) || String(sys.__docName||'')===String(obj.name)
  }
  function measure() {
    const c = eng.viewCanvas
    const g = document.createElement('canvas'); g.width=${S}; g.height=${S}
    const ctx = g.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(c, 0, 0, ${S}, ${S})
    const d = ctx.getImageData(0,0,${S},${S}).data
    let peak=0, sum=0, bright=0, n=${S}*${S}
    let mnx=${S}, mny=${S}, mxx=-1, mxy=-1
    for (let y=0;y<${S};y++) for (let x=0;x<${S};x++){
      const k=(y*${S}+x)*4
      const lum=Math.round(0.2126*d[k]+0.7152*d[k+1]+0.0722*d[k+2])
      sum+=lum
      if (lum>peak) peak=lum
      if (lum>60){ bright++; if(x<mnx)mnx=x; if(x>mxx)mxx=x; if(y<mny)mny=y; if(y>mxy)mxy=y }
    }
    const bbox = bright>0 ? { w: +((mxx-mnx+1)/${S}).toFixed(3), h: +((mxy-mny+1)/${S}).toFixed(3) } : {w:0,h:0}
    return { peak: +(peak/255).toFixed(4), meanLum: +(sum/n/255).toFixed(4), brightFrac: +(bright/n).toFixed(5), bbox }
  }
  function agg(frames) {
    const a = frames.reduce((p,f)=>{
      p.peak=Math.max(p.peak,f.peak)
      p.bbox.w=Math.max(p.bbox.w,f.bbox.w); p.bbox.h=Math.max(p.bbox.h,f.bbox.h)
      p.meanLum+=f.meanLum; p.brightFrac+=f.brightFrac
      return p
    },{peak:0,bbox:{w:0,h:0},meanLum:0,brightFrac:0})
    a.meanLum=+(a.meanLum/frames.length).toFixed(4)
    a.brightFrac=+(a.brightFrac/frames.length).toFixed(5)
    return a
  }
  async function capture(){
    const frames=[]
    for (const t of ${JSON.stringify(TIMES)}) {
      S.playing=false; S.time=t
      eng.renderFrame(t)
      await new Promise(r=>setTimeout(r,200))
      frames.push(measure())
    }
    return agg(frames)
  }
  function sysInfo(obj){
    let alive=0, behaviors=[]
    for (const bt of (eng.quarks&&eng.quarks.batches)||[]) for (const sys of (bt.systems||[])) {
      if (matchSys(sys,obj)) {
        alive+=(sys.particles||[]).filter(p=>p.color&&p.color.w>0).length
        behaviors=(sys.behaviors||[]).map(x=>x.type)
      }
    }
    return { alive, behaviors }
  }

  const rows=[]
  // 先逐层抓 AFTER
  for (let idx=0; idx<N; idx++) {
    const obj=doc.objects[idx]
    for (let j=0;j<N;j++) doc.objects[j].visible=(j===idx)
    S.version++
    await new Promise(r=>setTimeout(r,900))
    const info=sysInfo(obj)
    const after=await capture()
    rows.push({ idx, id: obj.id, name: obj.name, liveKeys: liveKeys(obj), info, after })
  }
  // BEFORE 近似：摘除所有新 behavior，重启发射
  for (const bt of (eng.quarks&&eng.quarks.batches)||[]) for (const sys of (bt.systems||[])) {
    sys.behaviors=(sys.behaviors||[]).filter(b=>!NEW.has(b.type))
  }
  eng.resetEmittersPublic && eng.resetEmittersPublic()
  await new Promise(r=>setTimeout(r,900))
  for (let idx=0; idx<N; idx++) {
    const obj=doc.objects[idx]
    for (let j=0;j<N;j++) doc.objects[j].visible=(j===idx)
    S.version++
    await new Promise(r=>setTimeout(r,900))
    const before=await capture()
    rows[idx].before=before
  }
  return { preset: ${JSON.stringify(PRESET)}, size: ${S}, times: ${JSON.stringify(TIMES)}, rows }
})()`)

fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true })
fs.writeFileSync(path.resolve(OUT), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ out: OUT, rows: report.rows.length }))
for (const r of report.rows) {
  const d = (a,b)=> b==null?'—':(+(a-b).toFixed(4))
  console.log(`#${r.idx} ${r.name} | after peak=${r.after.peak} bbox=${r.after.bbox.w}x${r.after.bbox.h} | before peak=${r.before.peak} bbox=${r.before.bbox.w}x${r.before.bbox.h} | alive=${r.info.alive} [${r.info.behaviors.join(',')}]`)
}
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
