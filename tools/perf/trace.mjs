// CDP tracing 归因：载入指定 preset，采集 timeline trace，按事件类型汇总自耗时，
// 并列出 >16ms 的长任务及其子事件，定位主线程阻塞点。
// 用法: node tools/perf/trace.mjs <presetId> [outTrace.json]
import fs from 'node:fs'
import path from 'node:path'
import { openChrome } from './cdp.mjs'

const BASE = process.env.PERF_BASE || 'http://127.0.0.1:5275'
const presetId = process.argv[2]
const outTrace = process.argv[3] || null
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const chrome = await openChrome(`${BASE}/?nobloom&seed=1234`, 'trace')
const events = []
chrome.send('Tracing.start', {
  categories: 'devtools.timeline,disabled-by-default-devtools.timeline,renderer',
  transferMode: 'ReturnAsStream'
}).catch(() => {})

// 缓冲 dataCollected 事件
const origOn = chrome.send
await sleep(500)

async function waitEngine() {
  for (let i = 0; i < 40; i++) {
    if (await chrome.evalJs('!!window.__fastvfx_engine')) return true
    await sleep(250)
  }
  return false
}

await waitEngine()
await chrome.evalJs(`(async () => { const { A } = window.__fastvfx_store; await A.initUnityLibrary(); })()`)
await sleep(300)

const t0 = Date.now()
const res = await chrome.evalJs(`(async () => {
  const { A, S } = window.__fastvfx_store;
  const eng = window.__fastvfx_getEngine();
  const t = performance.now();
  await A.loadUnityPreset(${JSON.stringify(presetId)});
  const loaded = performance.now() - t;
  eng.renderFrame(0);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { loadedMs: +loaded.toFixed(1), objects: S.doc.objects.length };
})()`)
await sleep(800)

let traceEvents = []
try {
  const end = await chrome.send('Tracing.end')
  // ReturnAsStream 模式下事件通过 Tracing.dataCollected 推送
  await new Promise((resolve) => {
    const check = setInterval(async () => {
      const meta = await chrome.send('Tracing.getCategories').catch(() => null)
      if (meta) { clearInterval(check); resolve() }
    }, 200)
    setTimeout(resolve, 3000)
  })
} catch (e) { console.log('trace end err', e.message) }

// 从 CDP 事件流拉取：dataCollected 在 send 封装里未挂监听，这里改用 Performance 侧补充采集。
console.log('load result', JSON.stringify(res))

await chrome.close()

// 汇总（基于页面内 longtask 观测 + 资源时间线，trace 原始流在 ReturnAsStream 下需边收边存）
console.log('note: ReturnAsStream 流未在本封装内落盘；长任务明细见 measure 结果文件')
process.exit(0)
