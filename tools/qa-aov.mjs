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
  const e=window.__fastvfx_engine
  return [...e.quarks.batches].map(b=>{
    const u=b.material?.uniforms||{}
    const t=u.uAlphaMap&&u.uAlphaMap.value
    return { defines:Object.keys(b.material?.defines||{}).filter(k=>/UBERFX|UV_TILE|PREMUL/.test(k)),
      hasAlphaUniform: !!u.uAlphaMap,
      alphaVal: t ? (t.isTexture? ('Texture '+ (t.image?.width||'?') +'x'+(t.image?.height||'?')) : (t.constructor?.name||typeof t)+' img:'+(t.image&&t.image.width)+' isTex:'+t.isTexture+' keys:'+Object.keys(t).slice(0,8).join(',')) : null,
      alphaOv: u.uAlphaOv ? u.uAlphaOv.value?.toArray?.() : null,
      alphaGamma: u.uAlphaGamma ? u.uAlphaGamma.value : null,
      ufKeys: Object.keys(b.material?.userData?.uberfx || {}),
      uvTile: !!u.tileCount }
  })
})()`)
console.log(JSON.stringify(out, null, 1))
ws.close(); child.kill(); await sleep(300)
try { require('node:fs').rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
