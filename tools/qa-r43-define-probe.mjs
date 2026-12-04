// r43 集成探针：读每个批次 material 的完整 defines + renderMode，
// 用于确认 ZERO_SPEED_STRETCH / UV_TILE / LEGACY_TILE_ATLAS 是否真的注入到 program。
// 用法：BASE_URL=http://127.0.0.1:5275/ EXTRA_QUERY='legacyZeroSpeedStretch=1' \
//        node tools/qa-r43-define-probe.mjs rock_pulsing_wall
import { spawn } from 'node:child_process'
const preset = process.argv[2] || 'rock_pulsing_wall'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = process.env.TEMP + '/fvx_defprobe_' + Date.now()
const CHROME = 'C://Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const base = process.env.BASE_URL || 'http://127.0.0.1:5277/'
const extra = process.env.EXTRA_QUERY ? '&' + process.env.EXTRA_QUERY : ''
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
  '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, '--window-size=1200,1200',
  `${base}?seed=1234${extra}`], { stdio: 'ignore' })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let page
for (let i = 0; i < 40 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find(x => x.type === 'page' && x.webSocketDebuggerUrl) } catch {}
  if (!page) await sleep(500)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0; const pending = new Map()
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) } }
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result?.value }
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await ev('!!window.__fastvfx_store')) break; await sleep(400) }
await sleep(1000)
await ev(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(preset)}); return 1 })()`)
await sleep(2500)
const s = await ev(`(()=>{
  const e=window.__fastvfx_getEngine();
  const bs=(e.quarks&&e.quarks.batches)||[];
  return JSON.stringify(bs.map((b,k)=>{
    const m=b.material||{}, u=m.uniforms||{}, defs=Object.keys(m.defines||{});
    const sys=b.system||{};
    const tc=u.tileCount&&u.tileCount.value;
    // velocity 是 interleaved vec4（xyz=速度*speedFactor, w=lengthFactor）。
    // 统计前 256 个 float 的 |xyz| 分布，判断零速分支是否真会触发。
    const va=b.geometry&&b.geometry.attributes&&b.geometry.attributes.velocity;
    let vel=null;
    if(va&&va.array){
      const a=va.array;
      // InterleavedBufferAttribute：真实步长/偏移在 va.data.stride / va.offset，
      // 不能按 itemSize=4 从 array[0] 顺序读（会读到 offset/size/color 等别的字段）。
      const stride=(va.data&&va.data.stride)||va.itemSize||4;
      const off=va.offset||0;
      let mx=0,nonzero=0,cnt=0,zero=0;
      for(let i=off;i+2<a.length;i+=stride){ const L=Math.hypot(a[i],a[i+1],a[i+2]); if(L>mx)mx=L; if(L>1e-5)nonzero++; else zero++; cnt++; }
      vel={len:a.length,itemSize:va.itemSize,stride,offset:off,sampled:cnt,maxLen:+mx.toFixed(6),over1e5:nonzero,zero,
           head:Array.from(a.slice(off,off+12)).map(x=>+x.toFixed(5))};
    }
    return {k, mode:sys.renderMode, name:sys.__docName||null,
      zss:defs.indexOf('ZERO_SPEED_STRETCH')>=0,
      tile:defs.indexOf('UV_TILE')>=0,
      legacyTile:defs.indexOf('LEGACY_TILE_ATLAS')>=0,
      tileCount:tc?[tc.x,tc.y]:null, vel, defs};
  }));
})()`)
console.log('URL:', `${base}?seed=1234${extra}`)
if (!s) { console.log('NO RESULT'); ws.close(); child.kill(); process.exit(1) }
const arr = JSON.parse(s)
console.log('batches:', arr.length)
const modes = {}
for (const b of arr) modes[b.mode] = (modes[b.mode] || 0) + 1
console.log('mode histogram:', JSON.stringify(modes))
console.log('ZERO_SPEED_STRETCH batches:', arr.filter(b => b.zss).length)
console.log('UV_TILE batches:', arr.filter(b => b.tile).length, 'LEGACY_TILE_ATLAS:', arr.filter(b => b.legacyTile).length)
for (const b of arr) if (b.zss || b.tile || b.mode === 1 || b.mode === 'StretchedBillBoard' || b.mode === 2) {
  console.log(`k=${b.k} zss=${b.zss} tile=${b.tile} tc=${JSON.stringify(b.tileCount)} vel=${b.vel ? `max=${b.vel.maxLen} over1e-5=${b.vel.over1e5}/${b.vel.sampled} head=${JSON.stringify(b.vel.head)}` : 'none'} defs=[${b.defs.filter(x => /ZERO|TILE|STRETCH|UV/.test(x)).join(',')}]`)
}
ws.close(); child.kill(); await sleep(300)
process.exit(0)
