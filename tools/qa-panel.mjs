// 面板探针：载入 Unity 预设，逐一切换 11 层，收集渲染异常 / api 标注数 / 关闭徽标数，截图存盘。
// 用法: node tools/qa-panel.mjs <url> <presetId> <outPng>
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5275/'
const presetId = process.argv[3] || 'character_speed_buff_loop'
const outPng = path.resolve(process.argv[4] || 'docs/cmp-csb-r10-inspector.png')
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9300 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_panel_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1400,900', url], { stdio: 'ignore' })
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
  if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails).slice(0, 300) }
  return r.result?.value
}
await send('Runtime.enable')
await send('Page.enable')
for (let i = 0; i < 40 && !await evalJs('!!window.__fastvfx_engine'); i++) await sleep(500)
await sleep(1000)

// 异常收集器
await evalJs(`(()=>{ window.__errs=[]; window.addEventListener('error',e=>window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection',e=>window.__errs.push('rej:'+String(e.reason))); const oe=console.error; console.error=(...a)=>{window.__errs.push(a.map(String).join(' ')); oe(...a)}; return 1 })()`)

await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); return 1 })()`)
await sleep(1500)

const rows = await evalJs(`(async()=>{
  const {S}=window.__fastvfx_store; const out=[]
  for(const o of S.doc.objects){
    S.selectedId=o.id; S.version++
    await new Promise(r=>setTimeout(r,180))
    out.push({
      name:o.name,
      head:document.querySelectorAll('.up-head').length,
      api:document.querySelectorAll('.api-line').length,
      badges:document.querySelectorAll('.badge.off').length
    })
  }
  await new Promise(r=>setTimeout(r,200))
  const probe={
    hasText:document.body.innerText.includes('Unity 属性'),
    unityProps:document.querySelectorAll('.unity-props').length,
    upHead:document.querySelectorAll('.up-head').length,
    apiLine:document.querySelectorAll('.api-line').length,
    badgeOff:document.querySelectorAll('.badge.off').length,
    panelText:(document.querySelector('.panel.right')||{}).innerText?.slice(0,160)
  }
  return {n:S.doc.objects.length, rows:out, probe, errs:window.__errs}
})()`)
console.log(JSON.stringify(rows, null, 1))

// 选中第一层，滚动面板到底部，全视口截图
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.selectedId=S.doc.objects[0].id; S.version++; return 1 })()`)
await sleep(400)
await evalJs(`(()=>{ const b=document.querySelector('.panel-body'); if(b) b.scrollTop=b.scrollHeight; return b?b.scrollTop:0 })()`)
await sleep(300)
const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
fs.mkdirSync(path.dirname(outPng), { recursive: true })
fs.writeFileSync(outPng, Buffer.from(shot.data, 'base64'))
console.log('saved', outPng, fs.statSync(outPng).size)

ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
