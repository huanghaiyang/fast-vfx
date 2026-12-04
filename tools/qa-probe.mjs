// 探针：打印某个系统在 quarks 里的材质 define / uniform
// 用法: node tools/qa-probe.mjs <url> <presetId> <systemName>
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5273/'
const presetId = process.argv[3]
const sysName = process.argv[4]
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_probe_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  '--window-size=1000,1000', url], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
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
const logs = []
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.method === 'Runtime.consoleAPICalled') {
    logs.push((m.params.args || []).map((a) => a.value ?? a.description ?? '').join(' '))
  }
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) }
}
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 400))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_engine')) break; await sleep(500) }
await sleep(1000)
await evalJs('window.__vfxDebugMat = true')
await evalJs(`(async()=>{ const {A} = window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); })()`)
await sleep(1500)
console.log('CONSOLE:', logs.slice(0, 40).join('\n'))
const out = await evalJs(`(()=>{ const E=window.__fastvfx_engine; const sc=E.scene||E.three?.scene;
  const res=[]; sc.traverse(o=>{ const m=o.material; if(!m||!m.uniforms) return; const d=m.defines||{};
    if(!d.UBERFX_ALPHAMAP) return; const t=m.uniforms.uAlphaMap.value;
    res.push({ type:o.type, uuid:o.uuid, mapW: t&&t.image&&t.image.width, mapH: t&&t.image&&t.image.height,
      mapUuid: t&&t.uuid, mapSrc: t&&t.image&&t.image.src ? t.image.src.split('/').pop() : null,
      aOv: Array.prototype.slice.call(m.uniforms.uAlphaOv.value), ch: Array.prototype.slice.call(m.uniforms.uChannel.value),
      aCh: Array.prototype.slice.call(m.uniforms.uAlphaCh.value), mainMap: m.uniforms.map && m.uniforms.map.value ? (m.uniforms.map.value.image&&m.uniforms.map.value.image.src||'').split('/').pop() : null })
  }); return { count: res.length, list: res.slice(0,6) } })()`);
console.log(JSON.stringify(out, null, 1))
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
