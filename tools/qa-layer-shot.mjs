// r85 诊断：把 solo 对象里的「单个 batch（单个系统）」单独留下，其余 batch 隐藏后抓帧。
// 背景：solo idx18 的 Smoke_loop_flipbook_thingy_alpha_soft 不是一个系统，而是多个系统/
// 多个 batch（5×5 图集层、2×2 层、小粒子层…）。之前 maxParts=1 只保证「每 batch 第一片」，
// 仍然多片叠加，导致遮罩均值测量被污染。本脚本只留目标 batch，用于真正的单层 A/B。
//
// 用法：
//   node tools/qa-layer-shot.mjs <url> <presetId> <soloIndex> <outDir> <timesJson> [size]
//        [--batch N] [--list] [--cam "x,y,z"] [--target "x,y,z"] [--fov 46] [--seed 1234]
//   --list ：只列 batch，不抓帧
//   --batch N ：只保留第 N 个 batch（顺序同 --list 输出的 index）
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const pick = (name) => {
  const i = process.argv.findIndex((a) => a === name)
  return i >= 0 ? process.argv[i + 1] : null
}
const has = (name) => process.argv.includes(name)
const camArg = pick('--cam')
const targetArg = pick('--target')
const fovArg = pick('--fov')
const seed = pick('--seed') || '1234'
const batchArg = pick('--batch')
const instArg = pick('--inst')
const listOnly = has('--list')
const optTokens = new Set(['--cam', '--target', '--fov', '--seed', '--batch', '--list', '--inst', '--camNoMirror'])
const argv = []
for (let i = 2; i < process.argv.length; i++) {
  if (optTokens.has(process.argv[i])) { if (process.argv[i] !== '--list' && process.argv[i] !== '--camNoMirror') i++; continue }
  argv.push(process.argv[i])
}
const url0 = argv[0] || 'http://127.0.0.1:5273/'
const url = /[?&]seed=/.test(url0) ? url0 : `${url0}${url0.includes('?') ? '&' : '?'}seed=${seed}`
const presetId = argv[1]
const soloIndex = Number(argv[2])
const outDir = path.resolve(argv[3] || '.qa-p28\\layer')
const a4 = argv[4]
const timesPath = a4 && /\.json$/i.test(a4) ? path.resolve(a4) : null
const size = Number(a4 && !/\.json$/i.test(a4) ? a4 : (argv[5] || 1024))

const times = timesPath ? JSON.parse(fs.readFileSync(timesPath, 'utf8')).times : [0.8]
fs.mkdirSync(outDir, { recursive: true })

const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_layer_' + Date.now())
const child = spawn(
  CHROME,
  ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
   '--enable-unsafe-swiftshader', '--remote-debugging-port=' + PORT, '--window-size=' + (size + 200) + ',' + (size + 200), url],
  { stdio: 'ignore' }
)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let page
for (let i = 0; i < 40 && !page; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
    page = list.find((x) => x.type === 'page' && /5273/.test(x.url || ''))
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
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 500))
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
  return { dur: doc && doc.duration, objects:(doc.objects||[]).length };
})()`)
console.log('载入', JSON.stringify(info))
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const d=S.doc;
  d.objects.forEach((o,k)=>{ o.visible = k===${soloIndex} }); S.version++; return 1 })()`)
await sleep(600)

if (camArg || targetArg || fovArg) {
  // r89：--cam / --target 是 **Unity 空间（左手系）** 的机位参数（与 Tuanjie 的 -vfxCam 同一口径）。
  // 我方场景里的粒子位置是从 prefab 原样搬过来的 Unity 坐标，three.js 是右手系，所以相机必须
  // 做 x 镜像（x → -x）才能得到与 Unity 参考帧同向的画面。不镜像时同一组机位会渲出一张
  // 水平镜像的图，表现为「质心偏 100+ px」——r82 起一直挂着的横向质心偏移即此。
  // 传 --camNoMirror 可关闭镜像，复现旧口径。
  const mirror = !process.argv.includes('--camNoMirror')
  const mx = (s) => s.split(',').map(Number).map((v, i) => (mirror && i === 0 ? -v : v)).join(',')
  await evalJs(`(()=>{
    const {S}=window.__fastvfx_store; const e=window.__fastvfx_getEngine();
    const c = S.doc.camera || (S.doc.camera = { position:[0,0,10], target:[0,0,0], fov:46 });
    ${camArg ? `c.position=[${mx(camArg)}];` : ''}
    ${targetArg ? `c.target=[${mx(targetArg)}];` : ''}
    ${fovArg ? `c.fov=${Number(fovArg)};` : ''}
    e.applyCamera(true); return 1 })()`)
  await sleep(400)
}

await evalJs(`(()=>{ const {S}=window.__fastvfx_store;
  S.leftOpen=false; S.rightOpen=false; S.toast='';
  document.querySelectorAll('.topbar,.timeline,.panel.left,.panel.right,.toast,.vp-overlay').forEach((el)=>{ el.style.display='none' });
  document.querySelectorAll('vite-error-overlay').forEach((el)=>el.remove()); return 1 })()`)
await sleep(300)
// r103：__fastvfx_engine 可能是过期引用（preset 载入后视口会重建），必须每次走 getEngine()。
const eng = 'window.__fastvfx_getEngine ? window.__fastvfx_getEngine() : window.__fastvfx_engine'
// r103：不再依赖 DOM 布局，直接把引擎的 resize 目标钉成 size×size：
// 覆盖 parent/canvas 的 clientWidth/clientHeight，让 engine.resize() 自己算到方形，
// 之后从画布缓冲（renderFrame 后同一调用栈 toDataURL）取帧，完全不经过页面截图。
const engFn = '((window.__fastvfx_getEngine&&window.__fastvfx_getEngine())||window.__fastvfx_engine)'
await evalJs(`(()=>{ const e=${engFn}; const c=e.canvas||document.querySelector('canvas');
  const h=c.parentElement;
  for (const [o,dim,val] of [[h,'clientWidth',${size}],[h,'clientHeight',${size}],[c,'clientWidth',${size}],[c,'clientHeight',${size}]]) {
    if (!o) continue
    try { Object.defineProperty(o, dim, { get(){ return val }, configurable: true }) } catch (err) {}
  }
  e.resize(); return 1 })()`)
await sleep(300)
let rect = await evalJs(`(()=>{ const e=${engFn}; const c=e.canvas; return {x:0,y:0,w:c.width,h:c.height} })()`)
console.log('画布', JSON.stringify(rect))
await sleep(200)

// 列 batch：按「对象 → 系统 → batch」的顺序编号
const listing = await evalJs(`(()=>{
  const {S} = window.__fastvfx_store;
  const e = window.__fastvfx_getEngine();
  const d = S.doc;
  const o = d.objects[${soloIndex}];
  const rt = e.runtimes && e.runtimes.get(o.id);
  const sys = rt && rt.qs;
  if (!sys) return { err: 'no qs' };
  const rend = sys._renderer || sys.renderer;
  const vals = rend && rend.batches ? (rend.batches.values ? Array.from(rend.batches.values()) : Object.values(rend.batches)) : [];
  const rows = vals.map((b, i) => {
    const u = (b.material && b.material.uniforms) || {};
    const tex = (k) => (u[k] && u[k].value && u[k].value.image) ? String(u[k].value.image.currentSrc || u[k].value.image.src || '').split('/').pop() : null;
    const tc = u.tileCount && u.tileCount.value && u.tileCount.value.toArray ? u.tileCount.value.toArray() : null;
    const defs = b.material && b.material.defines ? Object.keys(b.material.defines) : [];
    return { i, inst: b.geometry && b.geometry.instanceCount, tileCount: tc, alphaTex: tex('uAlphaMap'), mapTex: tex('map'),
      blending: b.material && b.material.blending, alphaOv: u.uAlphaOv && u.uAlphaOv.value && u.uAlphaOv.value.toArray ? u.uAlphaOv.value.toArray() : null,
      uAlpha: u.uAlpha && u.uAlpha.value !== undefined ? (u.uAlpha.value && u.uAlpha.value.toArray ? u.uAlpha.value.toArray() : u.uAlpha.value) : null,
      defs: defs.filter(x=>/ALPHAMAP|CHANNEL|AOST|AOPAN|SOFT/.test(x)) };
  });
  return { obj: o.name, count: vals.length, rows };
})()`)
console.log('batches', JSON.stringify(listing, null, 1))
if (listOnly) { try { child.kill() } catch {}; process.exit(0) }

// 只留目标 batch
if (batchArg !== null) {
  const keep = Number(batchArg)
  const inst = instArg !== null ? Number(instArg) : -1
  const r = await evalJs(`(()=>{
    const {S} = window.__fastvfx_store; const e=window.__fastvfx_getEngine();
    const o = S.doc.objects[${soloIndex}];
    const rt = e.runtimes.get(o.id); const sys = rt.qs;
    const rend = sys._renderer || sys.renderer;
    const vals = rend.batches.values ? Array.from(rend.batches.values()) : Object.values(rend.batches);
    vals.forEach((b,i)=>{ b.visible = (i === ${keep}); });
    const b = vals[${keep}];
    ${instArg !== null ? `
    if (b && b.geometry) b.geometry.instanceCount = ${inst};
    // 一个 batch 可能聚合多个系统（同一材质）；每个系统都会独立 draw 一次，
    // 只把 instanceCount 设成 1 仍会画出「每系统一片」。要真正单片必须把 systems 也裁到 1 个。
    if (b && b.systems) {
      const arr = (b.systems instanceof Set) ? Array.from(b.systems) : (Array.isArray(b.systems) ? b.systems : null);
      if (arr && arr.length > 1) b.systems = (b.systems instanceof Set) ? new Set([arr[0]]) : [arr[0]];
    }` : ''}
    S.version++;
    return { total: vals.length, visible: vals.filter(b=>b.visible!==false).length, inst: b && b.geometry ? b.geometry.instanceCount : null }
  })()`)
  console.log('只留 batch', JSON.stringify(r))
  await sleep(400)
}

const shotOne = async (t, tag) => {
  // r103：同一调用栈里 renderFrame() 之后立刻 toDataURL，绕过页面合成/截图（不做缩放、不受布局影响）。
  const dataUrl = await evalJs(`(()=>{ const {S}=window.__fastvfx_store; const e=${engFn};
    S.playing=false; S.time=${t}; e.renderFrame(${t});
    return e.canvas.toDataURL('image/png') })()`)
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png')) {
    console.error('抓帧失败：toDataURL 返回', String(dataUrl).slice(0, 80)); return
  }
  const f = path.join(outDir, `${presetId}_${tag}.png`)
  fs.writeFileSync(f, Buffer.from(dataUrl.split(',')[1], 'base64'))
  console.log('saved', path.basename(f))
}

for (let i = 0; i < times.length; i++) {
  await shotOne(times[i], String(i).padStart(2, '0'))
}
try { child.kill() } catch {}
await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)