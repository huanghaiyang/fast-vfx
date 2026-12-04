// 临时诊断：载入预设后打印每个粒子系统的粒子数量与坐标包围盒（判断扁盘朝向/尺寸是否与 Unity 一致）
import { spawn } from 'node:child_process'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5273/'
const presetId = process.argv[3]
const atTime = Number(process.argv[4] || 2.4)

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9900 + Math.floor(Math.random() * 90)
const profile = path.join(process.env.TEMP || '.', 'fvx_box_' + Date.now())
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
  const mid = ++id
  pending.set(mid, { res, rej })
  ws.send(JSON.stringify({ id: mid, method, params }))
})
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 400))
  return r.result?.value
}

await send('Runtime.enable')
for (let i = 0; i < 40; i++) {
  if (await evalJs('!!window.__fastvfx_engine')) break
  await sleep(500)
}
await sleep(1600)
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); return 1 })()`)
await sleep(500)
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${atTime}; S.version++; return S.time })()`)
await sleep(700)

const out = await evalJs(`(()=>{
  const e=window.__fastvfx_engine; const rows=[];
  const list = e.runtimes ? Array.from(e.runtimes.values()) : [];
  for (const rt of list) {
    const sys = rt.qs; if (!sys) continue;
    const ps = sys.particles || [];
    let minx=1e9,maxx=-1e9,miny=1e9,maxy=-1e9,minz=1e9,maxz=-1e9; let n=0;
    for (const p of ps) { if (!p || !p.position) continue; n++;
      minx=Math.min(minx,p.position.x);maxx=Math.max(maxx,p.position.x);
      miny=Math.min(miny,p.position.y);maxy=Math.max(maxy,p.position.y);
      minz=Math.min(minz,p.position.z);maxz=Math.max(maxz,p.position.z);
    }
    const host = rt.group || {};
    rows.push({ name: rt.obj && rt.obj.name, n,
      mode: sys.rendererSettings && sys.rendererSettings.renderMode,
      bx:[+minx.toFixed(2),+maxx.toFixed(2)], by:[+miny.toFixed(2),+maxy.toFixed(2)], bz:[+minz.toFixed(2),+maxz.toFixed(2)],
      rot:[+(host.rotation.x*57.3).toFixed(1),+(host.rotation.y*57.3).toFixed(1),+(host.rotation.z*57.3).toFixed(1)],
      pos:[+host.position.x.toFixed(2),+host.position.y.toFixed(2),+host.position.z.toFixed(2)] });
  }
  return rows;
})()`)
console.log(JSON.stringify(out, null, 1))
ws.close(); child.kill(); await sleep(300)
try { require('node:fs').rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
