// 对比 before-curve-probe-r10.json 与当前 tmp-probe-r10.json 的逐系统属性差异。
import fs from 'node:fs'
const before = JSON.parse(fs.readFileSync('docs/unity-probe/before-curve-probe-r10.json', 'utf8'))
const after = JSON.parse(fs.readFileSync('tmp-probe-r10.json', 'utf8'))
const times = Object.keys(before.samples)
const NUM = ['alive', 'count', 'sizeMean', 'colorMean']
for (const t of times) {
  const bMap = new Map(before.samples[t].map((r) => [r.name, r]))
  const aMap = new Map(after.samples[t].map((r) => [r.name, r]))
  for (const [name, b] of bMap) {
    const a = aMap.get(name)
    if (!a) { console.log(`[${t}] ${name} 缺失于 after`); continue }
    const diffs = []
    for (const k of NUM) {
      if (JSON.stringify(b[k]) !== JSON.stringify(a[k])) diffs.push(`${k}: ${JSON.stringify(b[k])} -> ${JSON.stringify(a[k])}`)
    }
    if (JSON.stringify(b.behaviors) !== JSON.stringify(a.behaviors)) diffs.push(`behaviors: [${b.behaviors}] -> [${a.behaviors}]`)
    const bb = b.posBBox, ab = a.posBBox
    if (JSON.stringify(bb) !== JSON.stringify(ab)) diffs.push(`posBBox: ${JSON.stringify(bb)} -> ${JSON.stringify(ab)}`)
    console.log(`[${t}] ${name} ${diffs.length ? diffs.join(' | ') : '一致'}`)
  }
}
