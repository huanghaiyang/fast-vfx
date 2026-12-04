import { openChrome } from './cdp.mjs'
const BASE = process.env.PERF_BASE || 'http://127.0.0.1:5275'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const chrome = await openChrome(`${BASE}/?nobloom&seed=1234`, 'dbg2')
await chrome.send('Runtime.enable')
const errs = []
chrome.on('Runtime.exceptionThrown', (p) => {
  errs.push(p.exceptionDetails?.exception?.description || JSON.stringify(p.exceptionDetails))
})
try {
  for (let i = 0; i < 40; i++) {
    if (await chrome.evalJs('!!window.__fastvfx_engine')) break
    await sleep(250)
  }
  await sleep(800)
  const st = await chrome.evalJs(`({ store: typeof window.__fastvfx_store, S: !!window.__fastvfx_store?.S })`)
  console.log('state', JSON.stringify(st))
  const r = await chrome.evalJs(`(async () => {
    const { A, S } = window.__fastvfx_store
    let err = null
    try { await A.initUnityLibrary() } catch (e) { err = e && e.stack ? e.stack : String(e) }
    return { lib: S.unityLib ? S.unityLib.effects.length : null, loading: S.unityLibLoading, offline: S.unityLibOffline, err }
  })()`)
  console.log('init', JSON.stringify(r, null, 1))
} finally {
  console.log('--- exceptions ---'); errs.forEach((e) => console.log(e.slice(0, 500)))
  await chrome.close()
}
process.exit(0)
