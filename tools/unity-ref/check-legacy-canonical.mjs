// 核对 4 个冲突 slug 的「备份侧」旧值在新 rich 重导文件中零漂移。
// 用法：node tools/unity-ref/check-legacy-canonical.mjs
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const backup = 'D:/sgames/fast-vfx/docs/unity-probe/backup-api-pre-curvefix'
const staging = 'D:/sgames/fast-vfx/docs/unity-probe/api-legacy'

// slug -> canonical guid8（旧备份归属侧）
const canonical = {
  water_slash: 'be4f9162',
  '1_melee_hit': '7e7e10d7',
  '1_slash': '30d2286d',
  '2_projectile_hit': '0ff52f29',
}

const parse = (s) => JSON.parse(s.replace(/-?Infinity/g, 'null').replace(/\bNaN\b/g, 'null'))
const TOL = 1e-6
const drift = []
let leaves = 0

function eq(a, b, path) {
  if (a === null || b === null) return a === b
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= TOL
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) { drift.push(`${path}: 类型不一致`); return false }
    if (a.length !== b.length) { drift.push(`${path}: 长度 ${a.length}!=${b.length}`); return false }
    let ok = true
    for (let i = 0; i < a.length; i++) if (!eq(a[i], b[i], `${path}[${i}]`)) ok = false
    return ok
  }
  if (typeof a === 'object' && typeof b === 'object') {
    let ok = true
    for (const k of Object.keys(a)) {
      if (!(k in b)) { drift.push(`${path}.${k}: 缺键`); ok = false; continue }
      if (!eq(a[k], b[k], `${path}.${k}`)) ok = false
    }
    return ok
  }
  return String(a) === String(b)
}
function walk(o, n, path) {
  if (o === null || typeof o !== 'object') { leaves++; eq(o, n, path); return }
  if (n == null) { drift.push(`${path}: 新文件缺失`); return }
  if (Array.isArray(o)) {
    if (!Array.isArray(n)) { drift.push(`${path}: 类型不一致`); return }
    o.forEach((v, i) => walk(v, n[i], `${path}[${i}]`)); return
  }
  for (const k of Object.keys(o)) walk(o[k], n[k], `${path}.${k}`)
}

for (const [slug, g8] of Object.entries(canonical)) {
  const oldJ = parse(readFileSync(join(backup, slug + '.json'), 'utf8'))
  const newFile = readdirSync(staging).find((f) => f.startsWith(slug + '__' + g8))
  const newJ = parse(readFileSync(join(staging, newFile), 'utf8'))
  const before = drift.length
  walk(oldJ, newJ, slug)
  console.log(`${slug}  oldSystems=${oldJ.systems.length} newSystems=${newJ.systems.length} drift=${drift.length - before}`)
}
console.log(`total leaves=${leaves} totalDrift=${drift.length}`)
if (drift.length) console.log(drift.slice(0, 30).join('\n'))
process.exit(drift.length ? 1 : 0)
