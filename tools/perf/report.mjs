// 生成 before/after 对比表（中位数 + 原始值），输出到控制台。
import fs from 'node:fs'
const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8')).samples.filter((s) => !s.error)

const pairs = [
  ['light', 'light-baseline.json', 'light-after.json'],
  ['medium', 'medium-baseline.json', 'medium-after.json'],
  ['heavy', 'heavy-baseline.json', 'heavy-after.json']
]
const dir = 'tools/perf/results/'
for (const [name, b, a] of pairs) {
  const B = load(dir + b), A = load(dir + a)
  const pick = (s, k) => s.map((x) => x[k]).filter((v) => v != null)
  const row = (k, unit = '') => {
    const bv = med(pick(B, k)), av = med(pick(A, k))
    const ratio = bv / av
    console.log(`${name} ${k.padEnd(14)} before=${bv.toFixed(1)}${unit} after=${av.toFixed(1)}${unit} ratio=${ratio.toFixed(2)}x`)
  }
  row('loadedMs', 'ms')
  row('firstFrameMs', 'ms')
  const agg = (s, c, f) => med(s.map((x) => x.agg?.[c]?.[f] || 0))
  console.log(`${name} texBytes MB   before=${(agg(B, 'texture', 'bytes') / 1048576).toFixed(2)} after=${(agg(A, 'texture', 'bytes') / 1048576).toFixed(2)}`)
  console.log(`${name} texDurSum ms  before=${agg(B, 'texture', 'durSum').toFixed(1)} after=${agg(A, 'texture', 'durSum').toFixed(1)}`)
  console.log(`${name} meshBytes KB  before=${(agg(B, 'meshBin', 'bytes') / 1024).toFixed(1)} after=${(agg(A, 'meshBin', 'bytes') / 1024).toFixed(1)}`)
  const mem = (s) => med(s.map((x) => x.mem?.peak || x.memAfter?.page?.usedJSHeap || 0))
  console.log(`${name} peakHeap MB  before=${(mem(B) / 1048576).toFixed(1)} after=${(mem(A) / 1048576).toFixed(1)}`)
  console.log('---')
}
// page
const PB = load(dir + 'page-baseline.json'), PA = load(dir + 'page-after.json')
console.log('page firstFrameMs before=', med(PB.map((x) => x.firstFrameMs)).toFixed(1), 'after=', med(PA.map((x) => x.firstFrameMs)).toFixed(1))
