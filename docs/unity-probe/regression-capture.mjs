// ③ 回归基线 · 我方专用抓帧（口径同 tools/qa-square.mjs：1024²、预热三帧、隐藏整层编辑器 UI、显式 renderFrame）
// 与 qa-square 的差别：载入后轮询 S.doc.objects 达到预期数量且 !busy 才开始截图；solo 命中数回读校验。
// URL 必须显式带 ?seed=1234（不带种子会回落原生随机，跨进程十万级 diffPx）。
// 用法：node docs/unity-probe/regression-capture.mjs <slug> <outDir> [soloName]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const slug = process.argv[2]
const outDir = path.resolve(process.argv[3])
const soloName = process.argv[4] || null
const frames = 8
const size = 1024
// 200ms 绝对时间网格：TIMES="0.2,0.4,..." 与 Unity -vfxTimes 共用同一列表，逐时刻同刻比对。
// 不传时保持原 8 帧相位口径（spanSec*(i+1)/8），既有回归基线逐像素不变。
const TIMES = process.env.TIMES
  ? process.env.TIMES.split(',').map((x) => Number(x.trim())).filter((x) => Number.isFinite(x) && x >= 0)
  : null
const EXPECTED = {
  embers: 2, deathice_tripleconefrezing: 91, aoe_spear_sword_blue: 276,
  mini_shock_nova_buff: 8, curse_debuff: 5,
  simple_flames: 4, vortex: 23, holy_buff_crystals_aoe: 281,
}
// 允许脚本外的 preset 复用同一套抓帧口径：EXPECTED_OBJECTS=<n> node ...（否则只认上表）
const expected = Number(process.env.EXPECTED_OBJECTS) || EXPECTED[slug]
if (!slug || !outDir) { console.error('usage: node regression-capture.mjs <slug> <outDir> [soloName]'); process.exit(1) }

fs.mkdirSync(outDir, { recursive: true })
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_reg_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, `--window-size=${size + 200},${size + 200}`,
  // BASE_URL / EXTRA_QUERY 可换端口与追加对照开关（如 legacyCustomData=1 做 A/B），默认口径不变
  `${process.env.BASE_URL || 'http://127.0.0.1:5277/'}?seed=1234${process.env.EXTRA_QUERY ? '&' + process.env.EXTRA_QUERY : ''}`], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl) } catch {}
  if (!page) await sleep(500)
}
if (!page) { console.error('chrome 未就绪'); process.exit(1) }

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
const logs = []
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) }
  if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map(x => x.value ?? x.description ?? '').join(' '))
}
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300))
  return r.result?.value
}

await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_engine')) break; await sleep(500) }
await sleep(1500)

// 载入并轮询就绪：对象数达到预期且 busy 结束；未达预期重试一次。
let docInfo = null
for (let attempt = 0; attempt < 2; attempt++) {
  await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(slug)}) })()`)
  for (let w = 0; w < 40; w++) {
    await sleep(500)
    docInfo = await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc||{}; return { objects:(d.objects||[]).length, duration:d.duration, busy:S.busy } })()`)
    if (docInfo && docInfo.objects === expected && !docInfo.busy) break
  }
  if (docInfo && docInfo.objects === expected && !docInfo.busy) break
  console.log(`  载入未就绪（attempt ${attempt + 1}）:`, JSON.stringify(docInfo))
}
console.log('载入', JSON.stringify(docInfo), '预期对象', expected)
if (!docInfo || docInfo.objects !== expected) { console.error('载入失败：对象数不符，中止本次'); ws.close(); child.kill(); process.exit(2) }

const spanSec = Math.max(0.3, Math.min(6, docInfo.duration || 3))

// SOLO_INDEX=4,5：按 doc.objects 下标 solo（同名层无法用名字区分时，与 Unity -vfxSoloIndex 同序对照）
const soloIdx = process.env.SOLO_INDEX
  ? process.env.SOLO_INDEX.split(',').map((x) => Number(x.trim())).filter((x) => Number.isFinite(x))
  : null
if (soloIdx && soloIdx.length) {
  const r = await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc; const keep=${JSON.stringify(soloIdx)};
    const names=[]; d.objects.forEach((o,i)=>{ const k=keep.indexOf(i)>=0; if(k) names.push(i+':'+o.name); o.visible=k });
    S.version++; return { kept: names.length, names, total: d.objects.length } })()`)
  console.log('soloIndex', JSON.stringify(r))
  await sleep(400)
} else if (soloName) {
  const r = await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc; let n=0;
    for (const o of d.objects) { const keep = String(o.name).indexOf(${JSON.stringify(soloName)}) >= 0; if (keep) n++; o.visible = keep }
    S.version++; return { kept: n, total: d.objects.length } })()`)
  console.log('solo', JSON.stringify(r), '层名', soloName)
  if (!r || r.kept === 0) console.error('  警告：solo 未命中任何层')
  await sleep(400)
}

// 隐藏整层编辑器 UI（同 qa-square 口径）
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.leftOpen=false; S.rightOpen=false; S.toast='';
  const sel=['.topbar','.timeline','.panel.left','.panel.right','.toast','.vp-overlay'];
  document.querySelectorAll(sel.join(',')).forEach((el)=>{ el.style.display='none' });
  document.querySelectorAll('vite-error-overlay').forEach((el)=>el.remove()); return 1 })()`)
await sleep(300)

const rect = await evalJs(`(()=>{ const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas');
  const holder=c.parentElement; holder.style.cssText='position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999;background:#000';
  holder.setAttribute('data-qa','1'); document.querySelectorAll('.vp-overlay').forEach((el)=>{ el.style.display='none' });
  e.resize && e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height} })()`)
console.log('画布', JSON.stringify(rect))
await sleep(500)

// 预热：编译 shader、上传贴图/缓冲
for (const wt of [0, 0.35, 0.7]) {
  await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.time=${wt}; window.__fastvfx_getEngine().renderFrame(${wt}); return 1 })()`)
}
await sleep(500)

const times = TIMES && TIMES.length
  ? TIMES
  : Array.from({ length: frames }, (_, i) => +(((i + 1) / frames) * spanSec).toFixed(4))
// 时间表落盘，与 Unity outDir/times.json 逐项校验，保证双边严格同刻。
fs.writeFileSync(path.join(outDir, 'times.json'), JSON.stringify({
  count: times.length, times,
  note: 'absolute seconds; Unity Simulate(t,true,true) / Web seek(t) share this list'
}, null, 2))
console.log('时间网格', TIMES
  ? `${times.length} 点 t=[${times[0]}..${times[times.length - 1]}]`
  : `默认 ${frames} 帧 spanSec=${spanSec}`)

for (let i = 0; i < times.length; i++) {
  const t = times[i]
  await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${t}; window.__fastvfx_getEngine().renderFrame(${t}); return S.time })()`)
  await sleep(300)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const shot = await send('Page.captureScreenshot', opts)
  const f = path.join(outDir, `${slug}_${String(i).padStart(2, '0')}.png`)
  fs.writeFileSync(f, Buffer.from(shot.data, 'base64'))
  console.log('saved', f, fs.statSync(f).size)
}

const errs = logs.filter(l => /error|exception|uncaught/i.test(l))
if (errs.length) console.log('页面错误(' + errs.length + '):', errs.slice(0, 3).join(' | '))
ws.close(); child.kill(); await sleep(500)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
