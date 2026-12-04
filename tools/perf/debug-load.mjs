import { openChrome } from './cdp.mjs'
const BASE = process.env.PERF_BASE || 'http://127.0.0.1:5275'
const id = process.argv[2] || 'arpg_arcane_projectile_orb_small'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const chrome = await openChrome(`${BASE}/?nobloom&seed=1234`, 'debug')
await chrome.send('Runtime.enable')
await chrome.send('Page.enable')
await chrome.send('Network.enable')
const reqs = {}
chrome.on('Network.requestWillBeSent', (p) => { reqs[p.requestId] = p.request.url })
chrome.on('Network.responseReceived', (p) => { if (p.response.status >= 400) console.log('HTTP', p.response.status, p.response.url) })

const WRAP = `
window.__fetchLog = [];
const __of = window.fetch;
window.fetch = function (input, init) {
  const url = typeof input === 'string' ? input : input.url;
  return __of.call(this, input, init).then(
    (r) => { window.__fetchLog.push([url, r.status]); return r },
    (e) => { window.__fetchLog.push([url, 'ERR ' + (e && e.message)]); throw e }
  );
};
`
await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: WRAP })
await chrome.send('Page.reload', { ignoreCache: true })

for (let i = 0; i < 40; i++) {
  if (await chrome.evalJs('!!window.__fastvfx_engine')) break
  await sleep(250)
}
await sleep(600)
const log1 = await chrome.evalJs('window.__fetchLog.slice()')
console.log('FETCH LOG (before init):')
for (const [u, s] of log1) console.log(' ', s, u)

const r = await chrome.evalJs(`(async () => {
  const { A, S } = window.__fastvfx_store
  await A.initUnityLibrary()
  return { lib: S.unityLib ? S.unityLib.effects.length : null, loading: S.unityLibLoading, offline: S.unityLibOffline }
})()`)
console.log('init result', JSON.stringify(r))
const log2 = await chrome.evalJs('window.__fetchLog.slice()')
console.log('NEW FETCHES:')
for (const [u, s] of log2.slice(log1.length)) console.log(' ', s, u)

const mod = await chrome.evalJs(`(async () => {
  const m = await window.__fastvfx_store.loadUnityManifest()
  return { n: m ? m.effects.length : null }
})()`)
console.log('module loadUnityManifest', JSON.stringify(mod))
const raw = await chrome.evalJs(`(async () => {
  const r = await fetch('/unity-presets/manifest.json')
  const j = await r.json()
  return { status: r.status, n: j.effects.length }
})()`)
console.log('raw fetch manifest', JSON.stringify(raw))
await chrome.close()
process.exit(0)
