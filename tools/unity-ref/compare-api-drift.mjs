// 旧值零漂移比对：旧目录 vs 新目录的 unity-api/*.json。
// 规则：递归比对「旧文件里存在的每个键」；新文件缺键或值不一致 → 记漂移。
// 新增键（schema 扩展）一律忽略。数值按 1e-6 容差比较，数组按下标对齐。
//
// 用法：
//   node tools/unity-ref/compare-api-drift.mjs <oldDir> <newDir> [--json out.json]
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'

const oldDir = process.argv[2]
const newDir = process.argv[3]
const jsonOut = process.argv.includes('--json')
  ? process.argv[process.argv.indexOf('--json') + 1]
  : null

if (!oldDir || !newDir) { console.error('usage: compare-api-drift.mjs <oldDir> <newDir> [--json out.json]'); process.exit(2) }

const parseLoose = (src) =>
  JSON.parse(src.replace(/-?Infinity/g, 'null').replace(/\bNaN\b/g, 'null'))

const TOL = 1e-6
const drift = []
let comparedFiles = 0
let missingFiles = 0
let totalOldLeaves = 0

function eq(a, b, path) {
  if (a === null || b === null) return a === b
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= TOL
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false
    if (a.length !== b.length) { drift.push(`${path}: 数组长度 ${a.length} != ${b.length}`); return false }
    let ok = true
    for (let i = 0; i < a.length; i++) if (!eq(a[i], b[i], `${path}[${i}]`)) ok = false
    return ok
  }
  if (typeof a === 'object' && typeof b === 'object') {
    let ok = true
    for (const k of Object.keys(a)) {
      if (!(k in b)) { drift.push(`${path}.${k}: 新文件缺键`); ok = false; continue }
      if (!eq(a[k], b[k], `${path}.${k}`)) ok = false
    }
    return ok
  }
  if (typeof a === 'number') { const x = Number(a); return Number.isFinite(x) && Math.abs(x - Number(b)) <= TOL }
  return String(a) === String(b)
}

function walk(oldV, newV, path) {
  if (oldV === null || typeof oldV !== 'object') { totalOldLeaves++; eq(oldV, newV, path); return }
  if (newV == null) { drift.push(`${path}: 新文件缺失`); return }
  if (Array.isArray(oldV)) {
    if (!Array.isArray(newV)) { drift.push(`${path}: 类型不一致`); return }
    for (let i = 0; i < oldV.length; i++) walk(oldV[i], newV[i], `${path}[${i}]`)
    return
  }
  for (const k of Object.keys(oldV)) {
    if (!(k in newV)) { drift.push(`${path}.${k}: 新文件缺键`); continue }
    walk(oldV[k], newV[k], `${path}.${k}`)
  }
}

for (const f of readdirSync(oldDir).filter((x) => x.endsWith('.json'))) {
  const oldP = join(oldDir, f)
  const newP = join(newDir, f)
  if (!existsSync(newP)) { missingFiles++; drift.push(`${f}: 新目录缺文件`); continue }
  let oldJ, newJ
  try { oldJ = parseLoose(readFileSync(oldP, 'utf8')) } catch (e) { drift.push(`${f}: 旧文件解析失败 ${e.message}`); continue }
  try { newJ = parseLoose(readFileSync(newP, 'utf8')) } catch (e) { drift.push(`${f}: 新文件解析失败 ${e.message}`); continue }
  comparedFiles++
  walk(oldJ, newJ, f)
}

// 旧字段存在性硬检查：转换器依赖的轨道字段必须还在
const required = [
  (s) => s.sizeOL && Array.isArray(s.sizeOL.keys),
  (s) => s.colorOL && s.colorOL.grad && Array.isArray(s.colorOL.grad.c) && Array.isArray(s.colorOL.grad.a),
  (s) => s.velocityOL && s.velocityOL.x && 'mode' in s.velocityOL.x && 'min' in s.velocityOL.x && 'max' in s.velocityOL.x && 'mult' in s.velocityOL.x,
]
const missingRequired = []
for (const f of readdirSync(newDir).filter((x) => x.endsWith('.json'))) {
  let j
  try { j = parseLoose(readFileSync(join(newDir, f), 'utf8')) } catch { continue }
  ;(j.systems || []).forEach((s, i) => {
    for (const r of required) if (!r(s)) missingRequired.push(`${f}#${i} ${s.name || ''}: 缺旧轨道字段`)
  })
}

const report = { comparedFiles, missingFiles, totalOldLeaves, driftCount: drift.length, missingRequiredCount: missingRequired.length, drift: jsonOut ? drift : drift.slice(0, 200), missingRequired: missingRequired.slice(0, 200) }
console.log(JSON.stringify(report, null, 2))
if (jsonOut) { const { writeFileSync } = await import('node:fs'); writeFileSync(jsonOut, JSON.stringify(report, null, 2)) }
process.exit(drift.length || missingRequired.length ? 1 : 0)
