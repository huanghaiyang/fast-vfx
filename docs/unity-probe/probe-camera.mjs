// 一次性诊断：回读载入 preset 后我方相机 position/target/fov，与 doc.camera 对照。
import { spawn } from 'node:child_process'
import path from 'node:path'
const PRESETS = ['embers', 'deathice_tripleconefrezing', 'aoe_spear_sword_blue', 'mini_shock_nova_buff', 'curse_debuff']
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9700 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_cam_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  '--window-size=1024,1024', 'http://127.0.0.1:5277/?seed=1234'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page') } catch {}
  if (!page) await sleep(500)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0; const pending = new Map()
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(m.error) : res(m.result) } }
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const evalJs = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.value
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_store')) break; await sleep(500) }
await sleep(1000)
for (const p of ['aoe_spear_sword_blue']) {
  await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(p)}) })()`)
  for (const wait of [500, 1500, 3000]) {
    await sleep(wait === 500 ? 500 : wait - (wait === 1500 ? 500 : 1500))
    const r = await evalJs(`(()=>{ try{ const E=window.__fastvfx_getEngine(); const c=E.camera; const t=E.controls&&E.controls.target; const d=window.__fastvfx_store.S.doc.camera;
      return { preset:${JSON.stringify(p)}, docCam:JSON.parse(JSON.stringify(d)), camPos:c?[+c.position.x.toFixed(3),+c.position.y.toFixed(3),+c.position.z.toFixed(3)]:null,
        camTarget:t?[+t.x.toFixed(3),+t.y.toFixed(3),+t.z.toFixed(3)]:null, fov:c?+c.fov.toFixed(1):null,
        damping:E.controls&&E.controls.enableDamping, lastKey:E.lastCameraKey, busy:window.__fastvfx_store.S.busy } }catch(e){ return { preset:${JSON.stringify(p)}, err:String(e&&e.stack||e) } } })()`)
    console.log(JSON.stringify(r))
  }
}
ws.close(); child.kill(); process.exit(0)
