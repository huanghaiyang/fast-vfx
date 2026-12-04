// 证据 preset 运行时 A/B：同一 Chrome 会话、同一机位，先抓 AFTER（新曲线行为生效），
// 再在运行时摘除本轮新增 behavior 作为 BEFORE 近似，逐帧比亮度数组。
// 用法: node tools/qa-evidence-ab.mjs <presetId> <objIndex> <label> [size] [frames]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const PRESET = process.argv[2]
const OBJ = Number(process.argv[3])
const LABEL = process.argv[4]
const S = Number(process.argv[5] || 1024)
const FRAMES = Number(process.argv[6] || 8)
const TIMES = process.argv[7] ? process.argv[7].split(',').map(Number) : null
const OUT = path.resolve('.vfx/tmp/evidence-ab')
fs.mkdirSync(OUT, { recursive: true })

const NEW_TYPES = ['ForceOverLifeTracks', 'LimitVelocityTracks', 'RotationOverLifeTracks',
  'SizeBySpeedTracks', 'ColorBySpeedTracks', 'RotationBySpeedTracks', 'TasFrameOverTime']

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9600 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || `.fvx_evab_${Date.now()}`)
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

// solo 目标对象
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc; const idx=${OBJ};
  d.objects.forEach((o,j)=>{ o.visible = j===idx }); S.playing=false; S.version++; })()`)
await sleep(900)

const probe = await evalJs(`(async()=>{
  const eng = window.__fastvfx_getEngine()
  const {S} = window.__fastvfx_store
  const batches = (eng.quarks && eng.quarks.batches) || []
  const out = { behaviors: [], alive: 0, total: 0, systems: 0 }
  const wantId = S.doc.objects[${OBJ}].id
  const wantName = String(S.doc.objects[${OBJ}].name)
  const ok = (sys) => String(sys.__docId||'')===String(wantId) || String(sys.__docName||'')===wantName
  for (const bt of batches) for (const sys of (bt.systems||[])) {
    if (ok(sys)) {
      out.systems++
      out.behaviors = (sys.behaviors||[]).map(x=>x.type)
      out.total = (sys.particles||[]).length
      out.alive = (sys.particles||[]).filter(p=>p.color && p.color.w>0).length
    }
  }
  return out
})()`)
console.log('TARGET', JSON.stringify(probe))

const times = TIMES || Array.from({ length: FRAMES }, (_, f) => f / (FRAMES - 1))
async function capture(tag) {
  const frames = []
  const stats = []
  for (let f = 0; f < times.length; f++) {
    const t = times[f]
    await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${t}; window.__fastvfx_getEngine().renderFrame(${t}); })()`)
    await sleep(250)
    const st = await evalJs(`(()=>{
      const eng=window.__fastvfx_getEngine(); const {S}=window.__fastvfx_store
      const wantId=S.doc.objects[${OBJ}].id
      const wantName=String(S.doc.objects[${OBJ}].name)
      const ok=(sys)=>String(sys.__docId||'')===String(wantId)||String(sys.__docName||'')===wantName
      let alive=0,total=0
      const batches=(eng.quarks&&eng.quarks.batches)||[]
      for (const bt of batches) for (const sys of (bt.systems||[])) {
        if (ok(sys)) {
          total+=(sys.particles||[]).length
          alive+=(sys.particles||[]).filter(p=>p.color&&p.color.w>0).length
        }
      }
      return {alive,total}
    })()`)
    const lum = await evalJs(`(()=>{
      const c=window.__fastvfx_getEngine().viewCanvas
      const g=document.createElement('canvas'); g.width=${S}; g.height=${S}
      const x=g.getContext('2d',{willReadFrequently:true}); x.drawImage(c,0,0,${S},${S})
      const d=x.getImageData(0,0,${S},${S}).data
      const a=new Array(${S}*${S})
      for(let k=0;k<a.length;k++) a[k]=Math.round(0.2126*d[k*4]+0.7152*d[k*4+1]+0.0722*d[k*4+2])
      return a
    })()`)
    frames.push(lum); stats.push(st)
  }
  return { frames, stats }
}

const after = await capture('after')

// BEFORE 近似：摘除本轮新增 behavior，重启系统清空已被新行为改写的粒子
await evalJs(`(()=>{
  const eng=window.__fastvfx_getEngine()
  const {S}=window.__fastvfx_store
  const drop=new Set(${JSON.stringify(NEW_TYPES)})
  const wantId=S.doc.objects[${OBJ}].id
  const wantName=String(S.doc.objects[${OBJ}].name)
  const ok=(sys)=>String(sys.__docId||'')===String(wantId)||String(sys.__docName||'')===wantName
  const batches=(eng.quarks&&eng.quarks.batches)||[]
  for (const bt of batches) for (const sys of (bt.systems||[])) {
    if (ok(sys)) {
      sys.behaviors=(sys.behaviors||[]).filter(b=>!drop.has(b.type))
    }
  }
  eng.resetEmittersPublic && eng.resetEmittersPublic()
})()`)
await sleep(900)
const before = await capture('before')

function compare(A, B) {
  const rows = []
  let sum = 0, max = 0, diff = 0, n = 0
  for (let i = 0; i < A.length; i++) {
    const a = A[i], b = B[i]
    let s = 0, mx = 0, d = 0
    for (let k = 0; k < a.length; k++) {
      const dd = Math.abs(a[k] - b[k]); s += dd; if (dd > mx) mx = dd; if (dd > 2) d++
    }
    sum += s; max = Math.max(max, mx); diff += d; n += a.length
    rows.push({ frame: i, mae: +(s / a.length / 255).toFixed(6), maxDiff: mx, diffPx: d, diffFrac: +(d / a.length).toFixed(6) })
  }
  return { perFrame: rows, totalMae: +(sum / n / 255).toFixed(6), maxDiff: max, diffPx: diff, diffFrac: +(diff / n).toFixed(6) }
}
const cmp = compare(before.frames, after.frames)
const result = { preset: PRESET, objIndex: OBJ, label: LABEL, size: S, times, target: probe,
  afterStats: after.stats, beforeStats: before.stats, compare: cmp }
fs.writeFileSync(path.join(OUT, `${LABEL}.json`), JSON.stringify(result, null, 2))
console.log('COMPARE', JSON.stringify(cmp, null, 2))
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
