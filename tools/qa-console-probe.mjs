import { spawn } from 'node:child_process'
import path from 'node:path'
const PRESET = 'character_speed_buff_loop'
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9700 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_dbg_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  '--window-size=1024,1024', 'http://127.0.0.1:5275/?seed=1234'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page') } catch {}
  if (!page) await sleep(500)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0; const pending = new Map(); const logs = []; const netUrls = []
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(m.error) : res(m.result) }
  if (m.method === 'Runtime.consoleAPICalled') {
    const a = m.params.args.map(x => x.value ?? x.description ?? '').join(' ')
    logs.push(m.params.type + ': ' + a)
  }
  if (m.method === 'Log.entryAdded') logs.push('log: ' + m.params.entry.text)
  if (m.method === 'Network.requestWillBeSent') netUrls.push(m.params.request.url)
}
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const evalJs = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.value
await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_store')) break; await sleep(500) }
await sleep(1000)
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(PRESET)}); })()`)
await sleep(2500)
await evalJs('window.__fastvfx_store.S.playing=false')
const info = await evalJs(`(()=>{
  const E = window.__fastvfx_getEngine()
  E.renderFrame(0.35)
  const out = []
  const batches = E.quarks?.batches || []
  for (const b of batches) {
    const x = b.material
    const u = x.uniforms || {}
    const dm = u.uDistortMap?.value
    out.push({
      defines: Object.keys(x.defines||{}),
      hasMap: !!u.map,
      mapImg: u.map?.value?.image ? u.map.value.image.width + 'x' + u.map.value.image.height : null,
      hasDistortMap: !!dm,
      distortImg: dm ? (dm.image ? (dm.image.width + 'x' + dm.image.height) : 'no-image') : null,
      intensity: u.uDistortIntensity?.value,
      st: u.uDistortST?.value && [+u.uDistortST.value.x.toFixed(3), +u.uDistortST.value.y.toFixed(3)],
      pan: u.uDistortPan?.value && [+u.uDistortPan.value.x.toFixed(3), +u.uDistortPan.value.y.toFixed(3)],
      prog: !!x.program
    })
  }
  return { batchCount: batches.length, out }
})()`)

const shaderLogs = await evalJs(`(()=>{
  const E = window.__fastvfx_getEngine()
  const gl = E.renderer.getContext()
  const res = []
  for (const b of E.quarks.batches || []) {
    const m = b.material
    if (!m?.defines?.UBERFX_DISTORT) continue
    const pre = Object.keys(m.defines).map(k=>'#define '+k).join('\n')
    for (const [kind, src] of [['frag', m.fragmentShader], ['vert', m.vertexShader]]) {
      if (!src) continue
      const sh = gl.createShader(kind==='frag'?gl.FRAGMENT_SHADER:gl.VERTEX_SHADER)
      gl.shaderSource(sh, pre + '\n' + src)
      gl.compileShader(sh)
      res.push({ kind, ok: gl.getShaderParameter(sh, gl.COMPILE_STATUS), log: gl.getShaderInfoLog(sh) })
    }
  }
  return res
})()`)
console.log(JSON.stringify(info, null, 1))
console.log('--- shader logs ---')
console.log(JSON.stringify(shaderLogs, null, 1))
console.log('--- console ---')
console.log(logs.join('\n') || '(none)')
console.log('--- network ---')
console.log(netUrls.join('\n'))
ws.close(); child.kill(); process.exit(0)
