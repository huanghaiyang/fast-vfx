// seed 可复现性验收（跨进程）：同 seed 两次逐像素一致；异 seed 明显不同；不传 seed 仍随机。
// 用法：node tools/qa-seed.mjs [url] [presetId] [time] [w,h]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const urlBase = process.argv[2] || 'http://127.0.0.1:5275/'
const presetId = process.argv[3] || 'character_speed_buff_loop'
const time = Number(process.argv[4] || 0.93)
const [W, H] = (process.argv[5] || '1024,1024').split(',').map(Number)
const OUT = path.resolve('.vfx/tmp/evidence-seed')
fs.mkdirSync(OUT, { recursive: true })

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function runVariant(label, seed) {
  const url = seed == null ? urlBase : `${urlBase}?seed=${seed}`
  const PORT = 9800 + Math.floor(Math.random() * 150)
  const profile = path.join(process.env.TEMP || '.', 'fvx_seed_' + Date.now() + '_' + label)
  const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
    '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
    `--window-size=${W},${H}`, url], { stdio: 'ignore' })

  let page
  for (let i = 0; i < 40 && !page; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      page = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl)
    } catch {}
    if (!page) await sleep(500)
  }
  if (!page) { console.error('chrome 未就绪', label); process.exit(1) }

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
    if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300))
    return r.result?.value
  }

  await send('Runtime.enable')
  for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_engine')) break; await sleep(500) }
  await sleep(1000)

  await evalJs(`(async()=>{ const {A} = window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); })()`)
  await sleep(1500)

  // 确定性 seek 到指定帧，同任务内立刻采像素（避免 back buffer 被清）。
  const sample = await evalJs(`(()=>{
    const eng = window.__fastvfx_engine
    const {S} = window.__fastvfx_store
    S.playing = false; S.time = ${time}
    eng.renderFrame(${time})
    const c = eng.viewCanvas
    const g = document.createElement('canvas'); g.width = 160; g.height = 160
    const ctx = g.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(c, 0, 0, 160, 160)
    const d = ctx.getImageData(0, 0, 160, 160).data
    const lum = new Array(160 * 160)
    for (let i = 0; i < lum.length; i++) {
      lum[i] = Math.round(0.2126 * d[i*4] + 0.7152 * d[i*4+1] + 0.0722 * d[i*4+2])
    }
    return lum
  })()`)

  const shot = await send('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(path.join(OUT, `${label}.png`), Buffer.from(shot.data, 'base64'))

  ws.close(); child.kill(); await sleep(300)
  try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
  return sample
}

function compare(a, b, name) {
  const n = Math.min(a.length, b.length)
  let sum = 0, diff = 0, near = 0, max = 0
  for (let i = 0; i < n; i++) {
    const d = Math.abs(a[i] - b[i])
    sum += d; if (d > max) max = d
    if (d > 2) diff++
    if (d <= 2) near++
  }
  const mae = +(sum / n / 255).toFixed(4)
  return { name, pixels: n, mae, maxDiff: max, differFrac: +(diff / n).toFixed(4), nearIdenticalFrac: +(near / n).toFixed(4) }
}

const a = await runVariant('seed1234_a', 1234)
const b = await runVariant('seed1234_b', 1234)
const c = await runVariant('seed5678', 5678)
const d1 = await runVariant('noseed_a', null)
const d2 = await runVariant('noseed_b', null)

const report = {
  sameSeed: compare(a, b, 'seed=1234 两次'),
  diffSeed: compare(a, c, 'seed=1234 vs 5678'),
  noSeed: compare(d1, d2, '不传 seed 两次'),
}
fs.writeFileSync(path.join(OUT, 'seed-report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
process.exit(0)
