// 打印 quarks 每个 batch 的真实渲染参数：defines、混合、uniform 值、贴图与所属系统。
// 用法: node tools/qa-mat.mjs <url> <presetId> [t]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const url = process.argv[2] || 'http://127.0.0.1:5273/'
const presetId = process.argv[3]
const t = Number(process.argv[4] || 2)
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9800 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_mat_' + Date.now())
const child = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`,
  '--window-size=900,900', url], { stdio: 'ignore' })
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
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result) }
}
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('JS 异常:', JSON.stringify(r.exceptionDetails).slice(0, 400))
  return r.result?.value
}
await send('Runtime.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_engine && !!window.__fastvfx_store')) break; await sleep(500) }
await sleep(1500)
await evalJs(`(async()=>{ const {A}=window.__fastvfx_store; await A.initUnityLibrary(); await A.loadUnityPreset(${JSON.stringify(presetId)}); })()`)
await sleep(500)
await evalJs(`(()=>{ const {S}=window.__fastvfx_store; S.playing=false; S.time=${t}; S.version++ })()`)
await sleep(900)

const out = await evalJs(`(()=>{
  const E = window.__fastvfx_engine;
  const num = (v) => typeof v === 'number' ? +v.toFixed(3) : (v && typeof v === 'object' ? [v.x, v.y, v.z].map(x => +(+x).toFixed(3)) : String(v));
  return Array.from(E.quarks.children).map((b, i) => {
    const m = b.material || b.settings?.material;
    const u = (m && m.uniforms) || {};
    const defs = Object.keys(m?.defines || {});
    return {
      batch: i,
      systems: Array.from(b.systems || []).map(s => s.name || '<anon>'),
      startSize: Array.from(b.systems || []).map(s => {
        const ss = s.startSize || {};
        const g = (k) => { const v = ss[k]; if (!v) return null; if ('constant' in v) return +(+v.constant).toFixed(3); try { return +(v.toJSON?.().constant ?? NaN).toFixed(3) || '<fn>'; } catch { return '<fn>'; } };
        return [g('x'), g('y'), g('z')];
      }),
      liveSize: Array.from(b.systems || []).map(s => {
        const p = (s.particles || [])[0];
        return p ? { start: [p.startSize.x, p.startSize.y, p.startSize.z].map(v => +(+v).toFixed(3)),
                     now: [p.size.x, p.size.y, p.size.z].map(v => +(+v).toFixed(3)),
                     age: +(p.age ?? 0).toFixed(2), life: +(p.life ?? 0).toFixed(2) } : null;
      }),
      blending: m?.blending, blendSrc: m?.blendSrc, blendDst: m?.blendDst,
      transparent: m?.transparent, alphaTest: m?.alphaTest,
      defs,
      map: !!(u.map && u.map.value),
      mapName: u.map && u.map.value && u.map.value.image ? (u.map.value.image.src || '').split('/').pop() : null,
      uAlpha: u.uAlpha ? num(u.uAlpha.value) : null,
      uChannel: u.uChannel ? num(u.uChannel.value) : null,
      uAlphaCh: u.uAlphaCh ? num(u.uAlphaCh.value) : null,
      uChannelRgbMix: u.uChannelRgbMix ? num(u.uChannelRgbMix.value) : null,
      uAlphaFromTexel: u.uAlphaFromTexel ? num(u.uAlphaFromTexel.value) : null,
      tileCount: u.tileCount ? num(u.tileCount.value) : null
    };
  });
})()`)
console.log(JSON.stringify(out, null, 1))
ws.close(); child.kill(); await sleep(300)
try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
