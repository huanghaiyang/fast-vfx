// 汇总 measure.mjs 产出的 JSON：5 次原始值 + 中位数，输出表格化文本。
// 用法: node tools/perf/summarize.mjs <file1.json> [file2.json ...]
import fs from 'node:fs'

const median = (arr) => {
  const a = [...arr].sort((x, y) => x - y)
  const m = Math.floor(a.length / 2)
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}
const fmt = (n) => (n == null ? '—' : Number(n).toFixed(1))

const files = process.argv.slice(2)
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(f, 'utf8'))
  const ok = d.samples.filter((s) => !s.error)
  console.log(`\n=== ${d.presetId || 'page'}  (${ok.length}/${d.samples.length} 有效) ===`)
  const pick = (k) => ok.map((s) => s[k]).filter((v) => v != null)
  for (const k of ['loadedMs', 'firstFrameMs', 'objects', 'textures']) {
    const vals = pick(k)
    if (vals.length) console.log(`${k.padEnd(14)} raw=[${vals.map(fmt).join(', ')}]  median=${fmt(median(vals))}`)
  }
  // 资源聚合
  const aggKeys = ['vfxJson', 'unityApi', 'texture', 'meshBin', 'manifest']
  for (const k of aggKeys) {
    const counts = ok.map((s) => s.agg?.[k]?.count || 0)
    const uniq = ok.map((s) => s.agg?.[k]?.unique || 0)
    const bytes = ok.map((s) => s.agg?.[k]?.bytes || 0)
    const dur = ok.map((s) => s.agg?.[k]?.durSum || 0)
    if (counts.some((c) => c > 0)) {
      console.log(`${k.padEnd(10)} count med=${median(counts)}  unique med=${median(uniq)}  bytes med=${(median(bytes) / 1048576).toFixed(2)}MB  durSum med=${fmt(median(dur))}ms`)
    }
  }
  const memBefore = ok.map((s) => s.memBefore?.page?.usedJSHeap || 0)
  const memAfter = ok.map((s) => s.memAfter?.page?.usedJSHeap || 0)
  const memPeak = ok.map((s) => s.mem?.peak || 0)
  console.log(`heap usedJSHeap  before med=${(median(memBefore) / 1048576).toFixed(1)}MB  after med=${(median(memAfter) / 1048576).toFixed(1)}MB  peak med=${(median(memPeak) / 1048576).toFixed(1)}MB`)
  const lt = ok.flatMap((s) => (s.longtasks || []).map((l) => l.dur))
  if (lt.length) console.log(`longtasks >16ms: n=${lt.length}  max=${fmt(Math.max(...lt))}ms  ≥50ms=${lt.filter((x) => x >= 50).length}  ≥100ms=${lt.filter((x) => x >= 100).length}`)
}
