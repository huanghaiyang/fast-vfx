// 性能基准采集：CDP + Performance API。
// 用法:
//   node tools/perf/measure.mjs page --runs 5 --out tools/perf/results/page.json
//   node tools/perf/measure.mjs preset --preset holy_buff_crystals_aoe --runs 5 --out tools/perf/results/holy.json
// 每次 run 起独立 headless Chrome（独立 profile），避免页内缓存跨 run 污染。
import fs from 'node:fs'
import path from 'node:path'
import { openChrome } from './cdp.mjs'

const BASE = process.env.PERF_BASE || 'http://127.0.0.1:5275'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function classify(name) {
  if (/\/effects\/.*\.vfx\.json/.test(name)) return 'vfxJson'
  if (/\/unity-api\//.test(name)) return 'unityApi'
  if (/\/meshes\//.test(name)) return 'meshBin'
  if (/\.png(\?|$)/.test(name)) return 'texture'
  if (/\/manifest\.json/.test(name)) return 'manifest'
  if (/\/src\/|\.js(\?|$)/.test(name)) return 'js'
  return 'other'
}

const PROBE_INSTALL = `
(() => {
  if (window.__perfProbe) return;
  const probe = { longtasks: [], resources: new Set(performance.getEntriesByType('resource').map(e => e.name)) };
  window.__perfProbe = probe;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) probe.longtasks.push({ start: +e.startTime.toFixed(1), dur: +e.duration.toFixed(1), name: e.name || '' });
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) {}
})()
`

async function waitEngine(evalJs, timeoutMs = 20000) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeoutMs) {
    if (await evalJs('!!window.__fastvfx_engine')) return true
    await sleep(250)
  }
  return false
}

const RESOURCE_COLLECTOR = `
(entries) => {
  const classify = (name) => {
    if (/\\/effects\\/.*\\.vfx\\.json/.test(name)) return 'vfxJson'
    if (/\\/unity-api\\//.test(name)) return 'unityApi'
    if (/\\/meshes\\//.test(name)) return 'meshBin'
    if (/\\.png(\\?|$)/.test(name)) return 'texture'
    if (/\\/manifest\\.json/.test(name)) return 'manifest'
    if (/\\/src\\/|\\.js(\\?|$)/.test(name)) return 'js'
    return 'other'
  }
  return entries.map((e) => ({
    name: e.name,
    cls: classify(e.name),
    dur: +e.duration.toFixed(1),
    bytes: e.transferSize || e.encodedBodySize || 0,
    start: +e.startTime.toFixed(1),
    end: +e.responseEnd.toFixed(1)
  }))
}`

async function collectResources(evalJs) {
  return evalJs(`(${RESOURCE_COLLECTOR})(performance.getEntriesByType('resource'))`)
}

function agg(entries) {
  const by = {}
  for (const e of entries) {
    const g = (by[e.cls] ||= { count: 0, unique: new Set(), bytes: 0, durSum: 0, maxDur: 0, urls: [] })
    g.count++
    g.unique.add(e.name)
    g.bytes += e.bytes
    g.durSum += e.dur
    g.maxDur = Math.max(g.maxDur, e.dur)
    if (!g.urls.includes(e.name)) g.urls.push(e.name)
  }
  const out = {}
  for (const [k, g] of Object.entries(by)) {
    out[k] = { count: g.count, unique: g.unique.size, bytes: g.bytes, durSum: +g.durSum.toFixed(1), maxDur: g.maxDur, urls: g.urls }
  }
  return out
}

async function memSnapshot(evalJs, send) {
  const page = await evalJs(`(() => { const m = performance.memory || {}; return { usedJSHeap: m.usedJSHeapSize||0, totalJSHeap: m.totalJSHeapSize||0, limit: m.jsHeapSizeLimit||0 } })()`)
  let dom = null
  try { dom = await send('Memory.getDOMCounters') } catch {}
  let metrics = null
  try {
    const r = await send('Performance.getMetrics')
    metrics = {}
    for (const m of r.metrics) metrics[m.name] = m.value
  } catch {}
  return { page, dom, heapUsed: metrics?.JSHeapUsedSize ?? null, domNodes: metrics?.DOMNodes ?? null }
}

async function runPage() {
  const chrome = await openChrome(`${BASE}/?nobloom&seed=1234${process.env.PERF_EXTRA_QUERY || ''}`, 'page')
  try {
    await chrome.send('Page.enable')
    await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE_INSTALL })
    await chrome.send('Page.reload', { ignoreCache: true })
    const ready = await waitEngine(chrome.evalJs)
    if (!ready) throw new Error('engine 未就绪')
    await chrome.evalJs(PROBE_INSTALL)
    const engineReadyMs = await chrome.evalJs('performance.now()')
    await sleep(300)
    await chrome.evalJs('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
    const firstFrameMs = await chrome.evalJs('performance.now()')
    await sleep(700)

    const resources = await collectResources(chrome.evalJs)
    const longtasks = await chrome.evalJs('window.__perfProbe.longtasks.slice()')
    const paint = await chrome.evalJs(`performance.getEntriesByType('paint').map(e => ({ name: e.name, t: +e.startTime.toFixed(1) }))`)
    const mem = await memSnapshot(chrome.evalJs, chrome.send)
    return { ready, engineReadyMs: +engineReadyMs.toFixed(1), firstFrameMs: +firstFrameMs.toFixed(1), paint, resources, longtasks, mem, agg: agg(resources) }
  } finally {
    await chrome.close()
  }
}

async function runPreset(presetId) {
  const chrome = await openChrome(`${BASE}/?nobloom&seed=1234${process.env.PERF_EXTRA_QUERY || ''}`, 'preset')
  try {
    await chrome.send('Page.enable')
    await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE_INSTALL })
    await chrome.send('Page.reload', { ignoreCache: true })
    const ready = await waitEngine(chrome.evalJs)
    if (!ready) throw new Error('engine 未就绪')
    await chrome.evalJs(PROBE_INSTALL)
    await sleep(1500)
    // 预热清单（manifest）：init 可能与面板空闲回调并发，轮询直到清单就绪
    await chrome.evalJs(`(async () => { const { A } = window.__fastvfx_store; await A.initUnityLibrary(); })()`)
    for (let i = 0; i < 30; i++) {
      const ok = await chrome.evalJs('!!window.__fastvfx_store.S.unityLib')
      if (ok) break
      await sleep(300)
    }
    const before = await chrome.evalJs('Array.from(window.__perfProbe.resources)')
    const memBefore = await memSnapshot(chrome.evalJs, chrome.send)

    const res = await chrome.evalJs(`(async () => {
      const { A, S } = window.__fastvfx_store;
      const eng = window.__fastvfx_getEngine();
      const diag = { lib: S.unityLib ? S.unityLib.effects.length : null };
      const t0 = performance.now();
      const mem = { before: performance.memory ? performance.memory.usedJSHeapSize : 0, after: 0, peak: 0 };
      const iv = setInterval(() => { if (performance.memory) mem.peak = Math.max(mem.peak, performance.memory.usedJSHeapSize); }, 30);
      await A.loadUnityPreset(${JSON.stringify(presetId)});
      const loadedMs = performance.now() - t0;
      eng.renderFrame(0);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const firstFrameMs = performance.now() - t0;
      clearInterval(iv);
      mem.after = performance.memory ? performance.memory.usedJSHeapSize : 0;
      return { loadedMs: +loadedMs.toFixed(1), firstFrameMs: +firstFrameMs.toFixed(1), mem, objects: S.doc.objects.length, textures: S.doc.textures.length, diag };
    })()`)

    await sleep(500)
    const after = await collectResources(chrome.evalJs)
    const fresh = after.filter((e) => !before.includes(e.name))
    const longtasks = (await chrome.evalJs('window.__perfProbe.longtasks.slice()')).filter((l) => l.start >= res.loadedMs - 200)
    const memAfter = await memSnapshot(chrome.evalJs, chrome.send)
    return { ...res, memBefore, memAfter, freshResources: fresh, agg: agg(fresh), longtasks }
  } finally {
    await chrome.close()
  }
}

async function main() {
  const mode = process.argv[2]
  const runsIdx = process.argv.findIndex((a) => a === '--runs')
  const runs = Number(runsIdx >= 0 ? process.argv[runsIdx + 1] : 5) || 5
  const presetIdx = process.argv.findIndex((a) => a === '--preset')
  const presetId = presetIdx >= 0 ? process.argv[presetIdx + 1] : null
  const outIdx = process.argv.findIndex((a) => a === '--out')
  const outFile = outIdx >= 0 ? process.argv[outIdx + 1] : null

  fs.mkdirSync(path.dirname(path.resolve(outFile || 'tools/perf/results/x.json')), { recursive: true })
  const samples = []
  for (let i = 0; i < runs; i++) {
    process.stdout.write(`[${mode}${presetId ? '/' + presetId : ''}] run ${i + 1}/${runs} ... `)
    const t = Date.now()
    try {
      const s = mode === 'page' ? await runPage() : await runPreset(presetId)
      samples.push(s)
      console.log(`ok (${((Date.now() - t) / 1000).toFixed(1)}s)`)
    } catch (e) {
      console.log('FAIL', e.message)
      samples.push({ error: e.message })
    }
    await sleep(400)
  }
  if (outFile) {
    fs.writeFileSync(path.resolve(outFile), JSON.stringify({ mode, presetId, runs, samples }, null, 1))
    console.log('written', outFile)
  }
}

main()
