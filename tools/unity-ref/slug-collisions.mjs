// 枚举 prefab slug 冲突（与 BatchRenderVFX.Slug 同规则）。
// 用法：node tools/unity-ref/slug-collisions.mjs <prefab-paths.txt>
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'

const file = process.argv[2]
const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/).filter(Boolean)

function slug(s) {
  let out = ''
  for (const c of s) {
    if (/[a-z0-9]/.test(c.toLowerCase())) out += c.toLowerCase()
    else if (out.length > 0 && out[out.length - 1] !== '_') out += '_'
  }
  return out.replace(/^_+|_+$/g, '')
}

const groups = new Map()
for (const p of lines) {
  const name = basename(p, '.prefab')
  const k = slug(name)
  if (!groups.has(k)) groups.set(k, [])
  groups.get(k).push({ name, p })
}
const coll = [...groups.entries()].filter(([, v]) => v.length > 1)
console.log(`prefabs=${lines.length} slugs=${groups.size} collisions=${coll.length}`)
for (const [k, v] of coll) {
  console.log(`${k}  <=  ` + v.map((x) => x.name).join(' | '))
  for (const x of v) console.log('    ' + x.p)
}
writeFileSync('D:/sgames/fast-vfx/docs/unity-probe/slug-collisions.json',
  JSON.stringify(coll.map(([k, v]) => ({ slug: k, items: v })), null, 2))
