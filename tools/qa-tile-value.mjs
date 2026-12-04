// 探针：读批次 uvTile 实例属性实际值 + mapTransform + tileCount，判断 flipbook 图集是否被裁切。
import { spawn } from 'node:child_process'
const preset = process.argv[2] || 'rock_pulsing_wall'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = process.env.TEMP + '/fvx_tileval_' + Date.now()
const CHROME = 'C://Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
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
    const tc=u.tileCount&&u.tileCount.value;
    const mt=u.mapTransform&&u.mapTransform.value;
    const at=b.geometry&&b.geometry.attributes&&b.geometry.attributes.uvTile;
    let vals=null;
    if(at&&at.array){ const a=at.array; const n=Math.min(a.length,64); let mn=Infinity,mx=-Infinity;
      for(let i=0;i<n;i++){ if(a[i]<mn)mn=a[i]; if(a[i]>mx)mx=a[i]; }
      vals={len:a.length,head:Array.from(a.slice(0,12)),min:mn,max:mx}; }
    const sys=b.system||{};
    return {k,name:sys.__docName||null,idx:sys.__docId||null,
      tile:defs.indexOf('UV_TILE')>=0, tileCount:tc?[tc.x,tc.y]:null,
      mapT:mt?Array.from(mt.elements).map(x=>+x.toFixed(3)):null,
      uvTile:vals, defs:defs.filter(x=>/TILE|MAP|UV|UBERFX/.test(x))};
  }));
})()`)
console.log(s)
try { for (const b of JSON.parse(s)) if (b.tile) console.log(JSON.stringify(b)) } catch {}
ws.close(); child.kill(); await sleep(300)
process.exit(0)
