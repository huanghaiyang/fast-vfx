// 探针：读 rpw 每个 quarks 系统的 renderMode / emitter 姿态 / uvScale / align
import { spawn } from 'node:child_process'
import fs from 'node:fs'
const preset = process.argv[2] || 'rock_pulsing_wall'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = process.env.TEMP + '/fvx_sys_' + Date.now()
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1200,1200',
  `${process.env.BASE_URL || 'http://127.0.0.1:5277/'}?seed=1234`], { stdio: 'ignore' })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl) } catch {}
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
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 400))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1000)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(preset)}); return 1 })()`)
await sleep(2500)
const EXPR = `(()=>{
  const e=window.__fastvfx_getEngine();
  const S=window.__fastvfx_store.S;
  const d=S.doc;
  // engine 内部 runtime 列表（私有 Map，运行时按属性名取）
  const map=e.runtimes||e._runtimes;
  const list=map&&typeof map.values==='function'?Array.from(map.values()):[];
  const out=list.map((r,i)=>{
    const sys=r.system||r.quarksSystem||r;
    const doc=(d.objects||[])[i]||{};
    const rd=doc.render||{};
    const em=sys.emitter;
    return {i, name:doc.name,
      renderMode:sys.renderMode,
      align:rd.align, unityMode:rd.unityMode,
      rot:(doc.transform&&doc.transform.rotation)||null,
      objRot:r.object?[r.object.rotation.x,r.object.rotation.y,r.object.rotation.z,r.object.rotation.order]:null,
      uvScale:rd.uvScale||null,
      hidden:rd.hidden||false,
      mesh:rd.mesh||null,
      flipbook:rd.flipbook?[rd.flipbook.cols,rd.flipbook.rows]:null};
  });
  return JSON.stringify({count:list.length, out});
})()`
const s = await ev(EXPR)
console.log(s)
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
