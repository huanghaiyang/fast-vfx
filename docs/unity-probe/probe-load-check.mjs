// 一次性诊断：在页面内依次载入 5 个抽样 preset，回读 S.doc 对象数/时长与控制台报错。
// 用法：node docs/unity-probe/probe-load-check.mjs
import { spawn } from 'node:child_process'
import path from 'node:path'
const PRESETS = ['embers', 'deathice_tripleconefrezing', 'aoe_spear_sword_blue', 'mini_shock_nova_buff', 'curse_debuff']
const CHROME = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9700 + Math.floor(Math.random() * 150)
const profile = path.join(process.env.TEMP || '.', 'fvx_load_' + Date.now())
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
let id = 0; const pending = new Map(); const logs = []
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(m.error) : res(m.result) }
  if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map(x => x.value ?? x.description ?? '').join(' '))
  if (m.method === 'Log.entryAdded') logs.push('log: ' + m.params.entry.text)
}
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })) })
const evalJs = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.value
await send('Runtime.enable'); await send('Log.enable')
for (let i = 0; i < 40; i++) { if (await evalJs('!!window.__fastvfx_store')) break; await sleep(500) }
await sleep(1000)

for (const p of PRESETS) {
  logs.length = 0
  const r = await evalJs(`(async()=>{
    const {A,S}=window.__fastvfx_store;
    await A.initUnityLibrary();
    let err=null;
    try { await A.loadUnityPreset(${JSON.stringify(p)}) } catch(e){ err=String(e && e.stack || e) }
    await new Promise(r=>setTimeout(r,300));
    const d=S.doc||{};
    return { preset:${JSON.stringify(p)}, objects:(d.objects||[]).length, duration:d.duration, busy:S.busy, err,
      names:(d.objects||[]).slice(0,6).map(o=>o.name) };
  })()`)
  console.log(JSON.stringify(r))
  const errs = logs.filter(l => /error|exception|failed|uncaught/i.test(l))
  if (errs.length) console.log('  logs: ' + errs.slice(0, 5).join(' | '))
}
ws.close(); child.kill(); process.exit(0)
