// 诊断：打印每个 quarks 批次的 uAlphaMap 实际绑定（uniform 是否存在 / value 是不是 Texture / 尺寸）
import { spawn } from 'node:child_process'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5273/'
const presetId = process.argv[3]
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9700 + Math.floor(Math.random() * 90)
const profile = path.join(process.env.TEMP || '.', 'fvx_aov_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=900,900', url], { stdio: 'ignore' })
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
    const { res, rej } = pending.get(m.id)
    pending.delete(m.id)
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)
  }
}
const send = (method, params = {}) => new Promise((res, rej) => {
  const mid = ++id; pending.set(mid, { res, rej })
  ws.send(JSON.stringify({ id: mid, method, params }))
})
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_engine')) break; await sleep(500) }
await sleep(1200)
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); return 1 })()`)
await sleep(1500)
const out = await evalJs(`(()=>{
  const S=window.__fastvfx_store.S
  const e=window.__fastvfx_engine
  const list = []
  for (const [id, rt] of (e.runtimes || new Map())) {
    const o = (S.doc.objects||[]).find((x) => x.id === id)
    list.push({
      name: o ? o.name : id,
      visible: o ? o.visible : null,
      hasQs: !!rt.qs,
      particleN: rt.particle && rt.particle.count ? rt.particle.count() : (rt.particle && rt.particle.n) || null,
      emitRate: o && o.emission ? o.emission.rate : null,
      sizeBase: o ? o.sizeBase : null
    })
  }
  return {
    docName: S.doc && S.doc.name,
    docObjects: (S.doc.objects || []).length,
    docNames: (S.doc.objects || []).map((o) => o.name + ':' + o.kind + ':' + (o.visible ? 1 : 0)),
    runtimes: (e.runtimes || new Map()).size,
    batches: e.quarks && e.quarks.batches ? e.quarks.batches.size : -1,
    list
  }
})()`)
console.log(JSON.stringify(out, null, 1))
const mesh = await evalJs(`(async()=>{
  try {
    const m = await import('/src/core/unityMeshes.ts')
    const st = m.meshLoadState()
    const names = ['ringwind_angled_45c1c5.bin','spiral_e6a480.bin','uv_distorted_polarcords_cd60a1.bin']
    return { state: st, hits: names.map(n=>[n, !!m.getMesh(n)]) }
  } catch (e) { return { err: String(e) } }
})()`)
console.log('MESH', JSON.stringify(mesh))
ws.close(); child.kill(); await sleep(300)
try { require('node:fs').rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
