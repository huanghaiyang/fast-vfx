// 灰度派生 alpha（Rec.709）耗时与等价性测量。
// 口径：单张派生仅计 RGBA 改写环节（不含下载/解码），≥5 次取中位数；8 张并发计整段 wall time。
// 说明：本脚本不依赖 preset 转换器（另一进程在改 unityLibrary/store），直接按 textures-index
// 的 gray 名单预载贴图，复用运行时 preloadImage 去重/缓存与派生例程。
// 用法: node tools/perf/measure-gray-derive.mjs [--out tools/perf/results/gray-derive.json]
import fs from 'node:fs'
import path from 'node:path'
import { openChrome } from './cdp.mjs'

const BASE = process.env.PERF_BASE || 'http://127.0.0.1:5275'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const argv = process.argv.slice(2)
const outIdx = argv.findIndex((a) => a === '--out')
const outFile = outIdx >= 0 ? argv[outIdx + 1] : 'tools/perf/results/gray-derive.json'

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

// 节点侧读 index，确定 gray 名单（与运行时同一口径；白名单项在运行时也会跳过）
const idx = JSON.parse(fs.readFileSync('public/unity-presets/textures-index.json', 'utf8'))
const GHOST = 'GhostTrail_Clamped2'
const grayNames = Object.entries(idx.textures)
  .filter(([, v]) => v.alphaSource === 'gray' && v.alphaSource === 'gray')
  .map(([k]) => k)
const deriveNames = grayNames.filter((n) => n !== GHOST)
const urls = deriveNames.map((n) => `/unity-presets/textures/${encodeURIComponent(n)}.png`)

async function main() {
  const chrome = await openChrome(`${BASE}/?nobloom&seed=1234`, 'gray-derive')
  const samples = []
  try {
    await chrome.send('Page.enable')
    await chrome.send('Page.reload', { ignoreCache: true })
    for (let i = 0; i < 40; i++) {
      if (await chrome.evalJs('!!window.__fastvfx_engine')) break
      await sleep(250)
    }
    await sleep(800)

    // 页内预载全部 gray 贴图（复用 preloadImage 并发去重 + 缓存）
    await chrome.evalJs(`(async () => {
      const pre = window.__fastvfx_store.preloadImage;
      await Promise.all(${JSON.stringify(urls)}.map((u) => pre(u)));
    })()`)

    const res = await chrome.evalJs(`(async () => {
      const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
      const probe = window.__fastvfx_textureProbe();
      const entries = probe.entries;
      const gray = entries.filter((e) => e.gray);

      // 单张：取面积最大的 gray 贴图，跑 7 次派生，记录每次 ms
      const rep = gray.slice().sort((a, b) => b.w * b.h - a.w * a.h)[0];
      const single = [];
      for (let r = 0; r < 7; r++) single.push(probe.deriveTimed(rep.url).ms);

      // 逐 gray 单张中位数（各 5 次）
      const perTex = gray.map((g) => {
        const ts = [];
        for (let r = 0; r < 5; r++) ts.push(probe.deriveTimed(g.url).ms);
        return { name: g.name, w: g.w, h: g.h, medianMs: Math.round(median(ts) * 1000) / 1000, reps: ts };
      });

      // 8 张并发：取前 8 张 gray，每轮 fetch→decode→derive 并发，3 轮
      const eight = gray.slice(0, 8).map((g) => g.url);
      const concurrent = [];
      for (let round = 0; round < 3; round++) {
        const t0 = performance.now();
        await Promise.all(eight.map(async (u) => {
          const res = await fetch(u);
          const blob = await res.blob();
          const bm = await createImageBitmap(blob, { colorSpaceConversion: 'none', imageOrientation: 'none' });
          probe.derive(bm, bm.width, bm.height);
          bm.close && bm.close();
        }));
        concurrent.push(performance.now() - t0);
      }

      const glint = probe.channelMean('/unity-presets/textures/Flare_Glint.png');
      const ghost = entries.find((e) => e.name === 'GhostTrail_Clamped2') || null;
      return { entries: entries.map((e) => ({ name: e.name, url: e.url, w: e.w, h: e.h, gray: e.gray, kind: e.kind })), grayCount: gray.length, rep, single, perTex, concurrent, glint, ghost };
    })()`)

    const singleMedian = median(res.single)
    const concurrentMedian = median(res.concurrent)
    const summary = {
      grayIndexCount: grayNames.length,
      deriveCount: deriveNames.length,
      whitelist: [GHOST],
      grayCached: res.grayCount,
      single: {
        texture: res.rep?.name,
        size: res.rep ? `${res.rep.w}x${res.rep.h}` : null,
        repsMs: res.single,
        medianMs: Math.round(singleMedian * 1000) / 1000
      },
      concurrent8: {
        roundsMs: res.concurrent.map((x) => Math.round(x * 1000) / 1000),
        medianMs: Math.round(concurrentMedian * 1000) / 1000
      },
      perTexture: res.perTex,
      glintMean: res.glint,
      ghostTrailClamped2: res.ghost,
      entries: res.entries
    }
    samples.push(summary)
    console.log(JSON.stringify(summary, null, 1))

    fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true })
    fs.writeFileSync(path.resolve(outFile), JSON.stringify({ samples }, null, 1))
    console.log('written', outFile)
  } finally {
    await chrome.close()
  }
}

main().catch((e) => {
  console.error('FAIL', e)
  process.exit(1)
})
