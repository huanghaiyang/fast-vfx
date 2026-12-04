// 验证三态：export-missing 红字 / off 灰显 / legacy 回退；TwoCurves、TwoGradients 双轨并排。
import { spawn } from 'node:child_process'
const URL = 'http://127.0.0.1:5275/'
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const PORT = 9500 + Math.floor(Math.random() * 80)
const profile = process.env.TEMP + '\\fvx_st_' + Date.now()
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1600,1000', URL], { stdio: 'ignore' })
let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl) } catch {}
  if (!page) await sleep(500)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0; const pending = new Map()
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) } }
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const evalJs = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails).slice(0, 500) }; return r.result?.value }
await send('Runtime.enable')
for (let i = 0; i < 40 && !await evalJs('!!window.__fastvfx_store'); i++) await sleep(500)
await sleep(1000)
await evalJs(`(() => { window.__errs=[]; const oe=console.error; console.error=(...a)=>{ const m=a.map(String).join(' '); if(!m.startsWith('THREE.')) window.__errs.push(m); oe(...a)}; return 1 })()`)

async function load(id) {
  await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(id)}); return 1 })()`)
  await sleep(1200)
}
async function inspect(selExpr) {
  await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const objs=S.doc.objects; let best=0,bi=0; objs.forEach((o,i)=>{const n=${selExpr}; if(n>best){best=n;bi=i}}); S.selectedId=objs[bi].id; S.version++; return bi })()`)
  await sleep(200)
  await evalJs(`(()=>{ document.querySelectorAll('.panel-body .sec.collapsed header').forEach(h=>h.click()); return 1 })()`)
  await sleep(200)
  return await evalJs(`(()=>({
    blocks: document.querySelectorAll('.track-block').length,
    off: document.querySelectorAll('.track-block .badge.off').length,
    missing: document.querySelectorAll('.track-block .src-missing').length,
    missingNotes: document.querySelectorAll('.missing-note').length,
    pairs: document.querySelectorAll('.track-block .curve-pair').length,
    pairCols: document.querySelectorAll('.track-block .curve-col').length,
    kfTables: document.querySelectorAll('.kf-table').length,
    gradTables: document.querySelectorAll('.grad-table').length,
    legacyNotes: document.querySelectorAll('.legacy-note').length,
    errs: window.__errs.length
  }))()`)
}

await load('water_slash')
console.log('water_slash missing-track object:', JSON.stringify(await inspect('(o.tracks||[]).filter(t=>t.source==="export-missing").length')))
{
  const h = await evalJs(`Math.min((document.querySelector('.panel-body')?.scrollHeight || 2000) + 180, 16000)`)
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: h, deviceScaleFactor: 1, mobile: false })
  await sleep(150)
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  const fs = await import('node:fs')
  fs.writeFileSync('D:/sgames/fast-vfx/docs/cmp-r11-curves-missing-water_slash.png', Buffer.from(shot.data, 'base64'))
  console.log('saved missing-state shot')
}

// legacy 回退：删掉第一个对象的 tracks，应出现 legacy-note 且不崩
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const o=S.doc.objects[0]; delete o.tracks; S.version++; return 1 })()`)
await sleep(200)
console.log('legacy after delete:', JSON.stringify(await inspect('0')))

await load('arpg_arcane_spiral_explosion')
console.log('spiral TwoCurves:', JSON.stringify(await inspect('(o.tracks||[]).filter(t=>t.min&&t.max&&t.min.keys&&t.max.keys).length')))

await load('arpg_arcane_charged_slam')
console.log('charged_slam TwoGradients:', JSON.stringify(await inspect('(o.tracks||[]).filter(t=>t.gradientMin&&t.gradientMax).length')))

ws.close(); child.kill(); process.exit(0)
