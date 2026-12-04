// 跨进程逐帧对比 quarks 系统粒子状态（数量/位置/速度/年龄/颜色哈希），定位非确定性来源。
// 用法: node tools/qa-seed-state.mjs [seed]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const seed = process.argv[2] == null ? 1234 : Number(process.argv[2])
const BASE = process.argv[3] || 'http://127.0.0.1:5273'
const PRESET = process.argv[4] || 'character_speed_buff_loop'
const SPAN = Number(process.argv[5] || 1)
const OUT = path.resolve('.vfx/tmp/evidence-seed-state')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const FRAMES = 8

async function run(label) {
  const url = `${BASE}/?seed=${seed}`
  const PORT = 9800 + Math.floor(Math.random() * 150)
  const profile = path.join(process.env.TEMP || '.', `fvx_ss_${Date.now()}_${label}`)
  const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
    '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
    '--window-size=512,512', url], { stdio: 'ignore' })
  let page
  for (let i = 0; i < 40 && !page; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      page = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl)
    } catch {}
    if (!page) await sleep(500)
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let id = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) }
  }
  const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
    return r.result?.value
  }
  await send('Runtime.enable')
  for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_store')) break; await sleep(500) }
  await sleep(1500)
  await evalJs(`(async()=>{ const {A} = window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(PRESET)}); })()`)
  await sleep(2000)
  await evalJs(`window.__fastvfx_store.S.playing = false`)
  await evalJs(`(()=>{
    const {S}=window.__fastvfx_store;
    S.leftOpen=false; S.rightOpen=false; S.toast='';
    document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach((el)=>{ el.style.display='none' });
    document.querySelectorAll('vite-error-overlay').forEach((el)=>el.remove());
    return 1
  })()`)
  for (const wt of [0.35, 0.7]) await evalJs(`window.__fastvfx_store.S.time=${wt}; window.__fastvfx_getEngine().renderFrame(${wt})`)
  await sleep(400)

  const frames = []
  for (let f = 0; f < FRAMES; f++) {
    const t = SPAN > 0 ? +(((f + 1) / FRAMES) * SPAN).toFixed(4) : f / (FRAMES - 1)
    const state = await evalJs(`(()=>{
      const eng = window.__fastvfx_getEngine()
      window.__fastvfx_store.S.time = ${t}
      eng.renderFrame(${t})
      const out = []
      for (const rt of eng.runtimes.values()) {
        const q = rt.qs
        if (!q) continue
        const parts = []
        let h = 0
        for (const p of q.particles) {
          const pos = p.position.toArray().map(v=>+v.toFixed(6))
          const vel = p.velocity.toArray().map(v=>+v.toFixed(6))
          const col = p.color ? p.color.toArray().map(v=>+v.toFixed(4)) : []
          const siz = p.size ? p.size.toArray().map(v=>+v.toFixed(5)) : []
          const rot = typeof p.rotation === 'number' ? +p.rotation.toFixed(5)
            : p.rotation && p.rotation.toArray ? p.rotation.toArray().map(v=>+v.toFixed(5)) : null
          const tile = p.uvTile
          const age = +p.age.toFixed(6), life = +p.life.toFixed(6)
          h = (h*31 + (pos.join(',')+vel.join(',')+col.join(',')+siz.join(',')+JSON.stringify(rot)+tile+age+life)) >>> 0
          parts.push({ pos, vel, col, siz, rot, tile, age, life })
        }
        out.push({ id: rt.id, name: rt.group.name || rt.id, n: q.particleNum, hash: h, parts: parts.slice(0, 3) })
      }
      return out
    })()`)
    frames.push(state)
  }
  ws.close(); child.kill(); await sleep(300)
  try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
  return frames
}

const A = await run('a')
const B = await run('b')
fs.writeFileSync(path.join(OUT, 'state.json'), JSON.stringify({ A, B }, null, 1))
let diffFrames = 0
for (let f = 0; f < FRAMES; f++) {
  const a = new Map((A[f] || []).map((x) => [x.id, x]))
  const b = new Map((B[f] || []).map((x) => [x.id, x]))
  const ids = new Set([...a.keys(), ...b.keys()])
  let line = `frame ${f}: `
  let diff = 0
  for (const id of ids) {
    const x = a.get(id), y = b.get(id)
    const ok = x && y && x.n === y.n && x.hash === y.hash
    if (!ok) { diff++; diffFrames++ }
    line += `${x?.name || y?.name || '?'} n=${x?.n}/${y?.n} ${ok ? 'OK' : 'DIFF'} | `
  }
  console.log(line)
  if (diff) {
    for (const id of ids) {
      const x = a.get(id), y = b.get(id)
      if (!(x && y && x.n === y.n && x.hash === y.hash)) {
        console.log('  A', JSON.stringify(x?.parts))
        console.log('  B', JSON.stringify(y?.parts))
      }
    }
  }
}
console.log(`TOTAL system-frame diffs=${diffFrames}`)
process.exit(0)
