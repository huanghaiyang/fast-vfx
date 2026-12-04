// 一次性清洗：unity-api 里 mesh 值带了 pkg pathname 的第二行 "\n00"，且保留 .fbx 后缀
import fs from 'node:fs'
import path from 'node:path'

const d = 'public/unity-presets/unity-api'
let n = 0, files = 0
for (const f of fs.readdirSync(d)) {
  if (!f.endsWith('.json')) continue
  const p = path.join(d, f)
  const before = fs.readFileSync(p, 'utf8')
  let count = 0
  const after = before.replace(/"mesh": "([^"]*?)\\n00"/g, (_m, g) => {
    count++
    return `"mesh": ${JSON.stringify(g.replace(/\.fbx$/i, ''))}`
  })
  if (count) {
    fs.writeFileSync(p, after)
    n += count
    files++
  }
}
console.log('fixed entries', n, 'files', files)
