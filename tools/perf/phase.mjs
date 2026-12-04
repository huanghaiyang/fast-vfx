// 分阶段耗时归因：复刻 loadUnityPreset 的各阶段并分别计时。
// 用法: node tools/perf/phase.mjs <presetId>
import { openChrome } from './cdp.mjs'
const BASE = process.env.PERF_BASE || 'http://127.0.0.1:5275'
const presetId = process.argv[2]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const chrome = await openChrome(`${BASE}/?nobloom&seed=1234`, 'phase')
try {
  for (let i = 0; i < 40; i++) {
    if (await chrome.evalJs('!!window.__fastvfx_engine')) break
    await sleep(250)
  }
  await chrome.evalJs(`(async () => { const { A } = window.__fastvfx_store; await A.initUnityLibrary(); })()`)
  for (let i = 0; i < 30; i++) {
    const ok = await chrome.evalJs('!!window.__fastvfx_store.S.unityLib')
    if (ok) break
    await sleep(300)
  }

  const out = await chrome.evalJs(`(async () => {
    const { S, preloadImage } = window.__fastvfx_store
    const eng = window.__fastvfx_getEngine()
    const item = S.unityLib.effects.find((e) => e.id === ${JSON.stringify(presetId)})
    const R = {}
    let t = performance.now()
    const r = await fetch('/unity-presets/' + item.file)
    const raw = await r.arrayBuffer()
    R.fetchBytes = raw.byteLength
    const doc = JSON.parse(new TextDecoder().decode(raw))
    R.fetchJsonMs = +(performance.now() - t).toFixed(1)

    t = performance.now()
    const urls = [...new Set((doc.textures || []).map((x) => x.dataUrl).filter(Boolean))]
    R.textureUrls = urls.length
    await Promise.all(urls.slice(0, 64).map((u) => preloadImage(u)))
    R.preloadMs = +(performance.now() - t).toFixed(1)

    S.doc = doc
    S.version++
    t = performance.now()
    eng.sync()
    R.syncMs = +(performance.now() - t).toFixed(1)

    t = performance.now()
    const warm = await eng.warmupAsync()
    R.uploadMs = warm.uploadMs
    R.compileMs = warm.compileMs
    R.warmupTextures = warm.textures
    R.warmupMs = +(performance.now() - t).toFixed(1)

    t = performance.now()
    eng.renderFrame(0)
    await new Promise((r2) => requestAnimationFrame(() => requestAnimationFrame(r2)))
    R.frameMs = +(performance.now() - t).toFixed(1)
    R.objects = doc.objects.length
    return R
  })()`)
  console.log(JSON.stringify(out, null, 2))
} finally {
  await chrome.close()
}
process.exit(0)
