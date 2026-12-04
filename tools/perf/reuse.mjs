// 同页二次载入同一 preset：统计第二次载入的新增网络请求与耗时，验证缓存复用。
// 用法: node tools/perf/reuse.mjs <presetId>
import { openChrome } from './cdp.mjs'
const BASE = process.env.PERF_BASE || 'http://127.0.0.1:5275'
const presetId = process.argv[2]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const classify = (name) => {
  if (/\/effects\/.*\.vfx\.json/.test(name)) return 'vfxJson'
  if (/\/unity-api\//.test(name)) return 'unityApi'
  if (/\/meshes\//.test(name)) return 'meshBin'
  if (/\.png(\?|$)/.test(name)) return 'texture'
  return 'other'
}

const chrome = await openChrome(`${BASE}/?nobloom&seed=1234`, 'reuse')
try {
  for (let i = 0; i < 40; i++) {
    if (await chrome.evalJs('!!window.__fastvfx_engine')) break
    await sleep(250)
  }
  await chrome.evalJs(`(async () => { const { A } = window.__fastvfx_store; await A.initUnityLibrary(); })()`)
  await sleep(300)

  const run = async (tag) => {
    const res = await chrome.evalJs(`(async () => {
      const { A } = window.__fastvfx_store
      const t = performance.now()
      await A.loadUnityPreset(${JSON.stringify(presetId)})
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
      return { ms: +(performance.now() - t).toFixed(1) }
    })()`)
    const entries = await chrome.evalJs(`performance.getEntriesByType('resource').map(e => e.name)`)
    return { tag, res, entries }
  }

  const first = await run('first')
  const before = new Set(first.entries)
  const second = await run('second')
  const fresh = second.entries.filter((n) => !before.has(n))
  const by = {}
  for (const n of fresh) { const c = classify(n); by[c] = (by[c] || 0) + 1 }
  console.log(JSON.stringify({ first: first.res, second: second.res, secondLoadNewRequests: by, fresh }, null, 2))
} finally {
  await chrome.close()
}
process.exit(0)
