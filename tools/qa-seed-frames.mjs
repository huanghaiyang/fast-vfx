// 多帧 seed 确定性诊断：两个独立 Chrome 进程，同一 seek 序列 0..7，逐帧比亮度数组。
// 用法: node tools/qa-seed-frames.mjs [seed]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const seed = process.argv[2] == null ? 1234 : Number(process.argv[2])
const S = Number(process.argv[3] || 160)
const BASE = process.argv[4] || 'http://127.0.0.1:5273'
const PRESET = process.argv[5] || 'character_speed_buff_loop'
const FRAMES = 8
const OUT = path.resolve('.vfx/tmp/evidence-seed-frames')
fs.mkdirSync(OUT, { recursive: true })

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function run(label) {
  const url = `${BASE}/?seed=${seed}`
  const PORT = 9800 + Math.floor(Math.random() * 150)
  const profile = path.join(process.env.TEMP || '.', `fvx_sf_${Date.now()}_${label}`)
  const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
    '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
    `--window-size=${S},${S}`, url], { stdio: 'ignore' })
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
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) }
  }
  const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300))
    return r.result?.value
  }
  await send('Runtime.enable')
  for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_store')) break; await sleep(500) }
  await sleep(1000)
  await evalJs(`(async()=>{ const {A} = window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(PRESET)}); })()`)
  await sleep(2500)
  // 暂停后台 rAF 推进：否则两次采集之间的真实帧间隔会让粒子多走/少走几步，首帧状态随机器时序漂移。
  await evalJs(`window.__fastvfx_store.S.playing = false`)

  // 隐藏整层编辑器 UI（与 qa-square.mjs 同口径）：顶栏/左右面板/时间轴/提示条/视口 HUD，
  // 以及 Vite HMR 错误覆层；这些 DOM 覆层跨进程不稳定，混进亮度数组会造成与粒子无关的逐像素差。
  await evalJs(`(()=>{
    const {S}=window.__fastvfx_store;
    S.leftOpen=false; S.rightOpen=false; S.toast='';
    const sel=['.topbar','.timeline','.panel.left','.panel.right','.toast','.vp-overlay'];
    document.querySelectorAll(sel.join(',')).forEach((el)=>{ el.style.display='none' });
    document.querySelectorAll('vite-error-overlay').forEach((el)=>el.remove());
    return 1
  })()`)
  // 画布父容器钉成正方形并置顶，触发 resize → renderer/composer/camera.aspect 全部 1:1。
  await evalJs(`(()=>{
    const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas');
    const holder=c.parentElement; holder.style.cssText='position:fixed;left:0;top:0;width:${S}px;height:${S}px;z-index:99999;background:#000';
    holder.setAttribute('data-qa','1');
    document.querySelectorAll('.vp-overlay').forEach((el)=>{ el.style.display='none' });
    e.resize && e.resize(); window.dispatchEvent(new Event('resize'));
    return 1
  })()`)
  await sleep(300)

  // 预热：编译 shader、上传贴图/缓冲，避免首帧抓到未就绪的 GL 状态（采集侧，不改模拟）。
  for (const wt of [0, 0.35, 0.7]) await evalJs(`window.__fastvfx_store.S.time=${wt}; window.__fastvfx_getEngine().renderFrame(${wt})`)
  await sleep(500)

  const meta = await evalJs(`(()=>{ const c=window.__fastvfx_engine.viewCanvas; return { w:c.width, h:c.height, dpr:window.devicePixelRatio, iw:c.clientWidth, ih:c.clientHeight } })()`)
  const frames = []
  for (let i = 0; i < FRAMES; i++) {
    const t = i / (FRAMES - 1)
    const lum = await evalJs(`(()=>{
      window.__fastvfx_store.S.time = ${t}
      const eng = window.__fastvfx_getEngine()
      eng.renderFrame(${t})
      const c = eng.viewCanvas
      const g = document.createElement('canvas'); g.width=${S}; g.height=${S}
      const ctx = g.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(c,0,0,${S},${S})
      const d = ctx.getImageData(0,0,${S},${S}).data
      const lum = new Array(${S}*${S})
      for (let k=0;k<lum.length;k++) lum[k]=Math.round(0.2126*d[k*4]+0.7152*d[k*4+1]+0.0722*d[k*4+2])
      return lum
    })()`)
    frames.push(lum)
  }
  ws.close(); child.kill(); await sleep(300)
  try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
  return { frames, meta }
}

function compare(a, b) {
  const n = a.length * b.length
  let sum = 0, max = 0, diff = 0
  for (let i = 0; i < a.length; i++) {
    let s = 0, mx = 0, d = 0
    const A = a[i], B = b[i]
    for (let k = 0; k < A.length; k++) {
      const dd = Math.abs(A[k] - B[k]); s += dd; if (dd > mx) mx = dd; if (dd > 2) d++
    }
    sum += s; max = Math.max(max, mx); diff += d
    console.log(`frame ${i}: MAE=${(s / A.length / 255).toFixed(5)} maxDiff=${mx} diffPx(>2)=${d}`)
  }
  console.log(`TOTAL MAE=${(sum / n / 255).toFixed(5)} maxDiff=${max} diffPx=${diff}`)
}

const RA = await run('a')
const RB = await run('b')
const A = RA.frames, B = RB.frames
console.log('meta A', JSON.stringify(RA.meta), 'meta B', JSON.stringify(RB.meta))
compare(A, B)
fs.writeFileSync(path.join(OUT, `frames-${seed}.json`), JSON.stringify({ A, B, meta: { A: RA.meta, B: RB.meta } }))
process.exit(0)
