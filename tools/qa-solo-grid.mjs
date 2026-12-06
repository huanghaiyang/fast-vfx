// 绝对时间网格 + 按对象下标 solo 的抓帧工具（P1-4 / 逐层回归用）。
//
// 与 qa-square.mjs 的差别：
//   1. 时间点来自 times.json（与 Unity `-vfxTimes` 共用同一份表），不是 frames/N 均分；
//   2. solo 按对象下标（Unity `-vfxSoloIndex` 的等价物），同名层（如多个 FuzzAdd_Soft）也能单独抓；
//   3. 每帧同时落一份粒子级快照（age/life/size/color），用于判「画面差」到底来自粒子数、
//      粒子年龄还是渲染链 —— 这是把 Unity `DumpParticles` 的对端。
//
// 用法：
//   node tools/qa-solo-grid.mjs <url> <presetId> <outDir> <timesJson> [size] [soloIndex] [--seed 1234]
//         [--cam "x,y,z"] [--target "x,y,z"] [--fov 46]     // 覆盖 doc.camera，对齐 Unity -vfxCam
//   例：node tools/qa-solo-grid.mjs http://127.0.0.1:5273/ holy_trail docs/out \
//         docs/unity-ref/holy_trail_solo_grid200/times.json 1024 17
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const seedIdx = process.argv.findIndex((a) => a === '--seed')
const seed = seedIdx >= 0 ? process.argv[seedIdx + 1] : '1234'
// --cam / --target / --fov：与 Unity `-vfxCam/-vfxTarget/-vfxFov` 同义，覆盖 doc.camera。
// 用于真值机位与 preset 自带机位不同的场景（silver / rpw 等）。不传时保持 preset 机位不变。
const pick = (name) => {
  const i = process.argv.findIndex((a) => a === name)
  return i >= 0 ? process.argv[i + 1] : null
}
const camArg = pick('--cam')
const targetArg = pick('--target')
const fovArg = pick('--fov')
const optTokens = new Set(['--seed', '--cam', '--target', '--fov', '--camNoMirror'])
const argv = []
for (let i = 2; i < process.argv.length; i++) {
  if (optTokens.has(process.argv[i])) { if (process.argv[i] !== '--camNoMirror') i++; continue }
  argv.push(process.argv[i])
}
// r89：--cam/--target 是 Unity 空间（左手系）机位，three.js 侧必须做 x 镜像，
// 否则整幅画面水平镜像、质心偏 100+ px（r82 起挂着的横向质心偏移真因）。
const camMirror = !process.argv.includes('--camNoMirror')
const mxv = (arr) => (arr ? arr.map((v, i) => (camMirror && i === 0 ? -v : v)) : null)
const camOverride = camArg || targetArg || fovArg
  ? { cam: mxv(camArg ? camArg.split(',').map(Number) : null), target: mxv(targetArg ? targetArg.split(',').map(Number) : null), fov: fovArg ? Number(fovArg) : null }
  : null
const appendSeed = (u) => (/[?&]seed=/.test(u) ? u : `${u}${u.includes('?') ? '&' : '?'}seed=${encodeURIComponent(seed)}`)
const url = appendSeed(argv[0] || 'http://127.0.0.1:5273/')
const presetId = argv[1]
const outDir = path.resolve(argv[2])
const timesPath = path.resolve(argv[3])
const size = Number(argv[4] || 1024)
const soloIndex = argv[5] !== undefined ? Number(argv[5]) : null

if (!presetId || !argv[2] || !timesPath) {
  console.error('用法: node tools/qa-solo-grid.mjs <url> <presetId> <outDir> <timesJson> [size] [soloIndex] [--seed 1234]')
  process.exit(1)
}
const times = JSON.parse(fs.readFileSync(timesPath, 'utf8')).times
fs.mkdirSync(outDir, { recursive: true })

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_grid_' + Date.now())
const child = spawn(
  CHROME,
  ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
   '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, `--window-size=${size + 200},${size + 200}`, url],
  { stdio: 'ignore' }
)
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
const send = (method, params = {}) =>
  new Promise((res, rej) => {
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
await sleep(1500)

const info = await evalJs(`(async()=>{
  const {A,S} = window.__fastvfx_store;
  await A.initUnityLibrary();
  const d = await A.loadUnityPreset(${JSON.stringify(presetId)});
  await new Promise(r=>setTimeout(r,400));
  const doc = S.doc || d;
  return { dur: doc && doc.duration, objects: (doc && doc.objects || []).map((o,k)=>({k, name:o.name, kind:o.kind})) };
})()`)
console.log('载入', JSON.stringify({ dur: info?.dur, objects: info?.objects?.length }))
if (!info?.objects?.length) { console.error('preset 未载入'); process.exit(1) }

// solo：只保留目标下标的对象可见（同名层无法用名字区分）
const solo = await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
  const keep = ${soloIndex === null ? 'null' : soloIndex};
  let kept=0;
  d.objects.forEach((o,k)=>{ o.visible = keep===null ? true : k===keep; if(o.visible) kept++ });
  S.version++; return { kept, name: keep===null?null:d.objects[keep] && d.objects[keep].name } })()`)
console.log('solo', JSON.stringify(solo))
await sleep(500)

// 机位覆盖：写 doc.camera 再 applyCamera，与 Unity -vfxCam/-vfxTarget/-vfxFov 对齐
if (camOverride) {
  const applied = await evalJs(`(()=>{
    const {S}=window.__fastvfx_store; const e=window.__fastvfx_getEngine();
    const c = S.doc.camera || (S.doc.camera = { position:[0,0,10], target:[0,0,0], fov:46 });
    ${camOverride.cam ? `c.position=[${camOverride.cam.join(',')}];` : ''}
    ${camOverride.target ? `c.target=[${camOverride.target.join(',')}];` : ''}
    ${camOverride.fov ? `c.fov=${camOverride.fov};` : ''}
    e.applyCamera(true);
    return { pos: c.position, target: c.target, fov: c.fov, camPos: e.camera.position.toArray().map(v=>+v.toFixed(4)), camFov: e.camera.fov }
  })()`)
  console.log('机位覆盖', JSON.stringify(applied))
  await sleep(400)
}

await evalJs(`(()=>{
  const {S}=window.__fastvfx_store;
  S.leftOpen=false; S.rightOpen=false; S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach((el)=>{ el.style.display='none' });
  document.querySelectorAll('vite-error-overlay').forEach((el)=>el.remove());
  return 1
})()`)
await sleep(300)

const rect = await evalJs(`(()=>{
  const e=window.__fastvfx_engine; const c=e.canvas||document.querySelector('canvas');
  const holder=c.parentElement; holder.style.cssText='position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:99999;background:#000';
  e.resize && e.resize(); window.dispatchEvent(new Event('resize'));
  const r=c.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,aspect:e.camera&&e.camera.aspect};
})()`)
console.log('画布', JSON.stringify(rect))
await sleep(500)

for (const wt of [0, 0.35, 0.7]) {
  await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.time=${wt}; window.__fastvfx_getEngine().renderFrame(${wt}); return 1 })()`)
}
await sleep(500)

const snap = []
for (let i = 0; i < times.length; i++) {
  const t = times[i]
  // 粒子级快照与渲染同刻：先 seek 再读 runtimes，最后截图（读操作不改状态）
  const stat = await evalJs(`(()=>{
    const {S}=window.__fastvfx_store; const e=window.__fastvfx_getEngine();
    S.playing=false; S.time=${t}; e.renderFrame(${t});
    const obj=(S.doc.objects||[])[${soloIndex ?? 0}];
    const rt=obj && e.runtimes && e.runtimes.get(obj.id);
    const qs=rt && rt.qs;
    const ps=(qs && qs.particles)||[];
    // 只数 [0, particleNum) 的有效段：quarks 的 particles 是复用数组，越界部分是上一轮残留的旧对象
    const n = qs && typeof qs.particleNum === 'number' ? qs.particleNum : ps.length;
    return {
      objects:(S.doc.objects||[]).length,
      count: n,
      particles: ps.slice(0, Math.min(8, n)).map(p=>({
        age:+((p.age||0).toFixed(4)), life:+((p.life||0).toFixed(4)),
        size:+(p.size && p.size.x ? p.size.x.toFixed(3) : 0),
        // 速度也是判据：Unity 零速层的 Stretch 走「零速分支」，我方若速度非零会走真拉伸分支，
        // 甚至把 quad 拉成 edge-on 斜楔（P2-8）。
        vel: p.velocity ? [ +p.velocity.x.toFixed(4), +p.velocity.y.toFixed(4), +p.velocity.z.toFixed(4) ] : null,
        lenScale: p.velocity ? +(p.velocity.w || 0).toFixed(4) : null,
        pos: p.position ? [ +p.position.x.toFixed(4), +p.position.y.toFixed(4), +p.position.z.toFixed(4) ] : null,
        color: p.color ? [ +p.color.x.toFixed(4), +p.color.y.toFixed(4), +p.color.z.toFixed(4), +p.color.w.toFixed(4) ] : null
      }))
    }
  })()`)
  await sleep(300)
  const opts = { format: 'png', captureBeyondViewport: false }
  if (rect && rect.w > 100) opts.clip = { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 }
  const shot = await send('Page.captureScreenshot', opts)
  const f = path.join(outDir, `${presetId}_${String(i).padStart(2, '0')}.png`)
  fs.writeFileSync(f, Buffer.from(shot.data, 'base64'))
  snap.push({ i, t, ...stat })
  console.log('saved', path.basename(f), 'count=', stat?.count, 'particles=', JSON.stringify(stat?.particles))
}

fs.writeFileSync(path.join(outDir, 'web-particles.json'), JSON.stringify({ presetId, soloIndex, seed, times, camOverride, frames: snap }, null, 1))
ws.close()
child.kill()
await sleep(500)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)