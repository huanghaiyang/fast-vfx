// 全量审计：旧备份 vs 新导出。
//  1) 旧字段零漂移比对（排除保留的 slug 冲突清单）；
//  2) 曲线/渐变 schema 覆盖率统计；
//  3) render.mesh/meshGuid 保留情况对比；
//  4) 输出 docs/unity-probe/full-audit.json。
import { readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const backupDir = 'D:/sgames/fast-vfx/docs/unity-probe/backup-api-pre-curvefix'
const liveDir = 'D:/sgames/fast-vfx/public/unity-presets/unity-api'
const outJson = 'D:/sgames/fast-vfx/docs/unity-probe/full-audit.json'
const KEEP_SLUGS = [] // legacy 4 冲突 slug 已在 §10 收尾重导，不再排除漂移比对

const parseLoose = (src) => JSON.parse(src.replace(/-?Infinity/g, 'null').replace(/\bNaN\b/g, 'null'))
const TOL = 1e-6

const CURVE_PATHS = [
  'lifetime', 'size', 'sizeX', 'sizeY', 'sizeZ', 'delay', 'speed', 'startSpeed',
  'startRotation', 'startRotationX', 'startRotationY', 'startRotationZ', 'gravityCurve',
  'rateOverTime', 'rateOverDistance', 'sizeOL', 'rotOL',
  'rotationOL.x', 'rotationOL.y', 'rotationOL.z',
  'sizeOLAxes.x', 'sizeOLAxes.y', 'sizeOLAxes.z',
  'velocityOL.x', 'velocityOL.y', 'velocityOL.z', 'velocityOL.speedModifier',
  'velocityOL.orbitalX', 'velocityOL.orbitalY', 'velocityOL.orbitalZ',
  'velocityOL.orbitalOffsetX', 'velocityOL.orbitalOffsetY', 'velocityOL.orbitalOffsetZ', 'velocityOL.radial',
  'forceOL.x', 'forceOL.y', 'forceOL.z',
  'limitVelocityOL.drag', 'limitVelocityOL.limit', 'limitVelocityOL.limitX', 'limitVelocityOL.limitY', 'limitVelocityOL.limitZ',
  'trails.lifetime', 'trails.widthOverTrail',
  'textureSheetAnimation.frameOverTime', 'textureSheetAnimation.startFrame',
  'rotationBySpeed.x', 'rotationBySpeed.y', 'rotationBySpeed.z',
  'sizeBySpeed.size', 'sizeBySpeed.x', 'sizeBySpeed.y', 'sizeBySpeed.z',
  'noise.strength', 'noise.strengthX', 'noise.strengthY', 'noise.strengthZ',
  'noise.scrollSpeed', 'noise.remap', 'noise.remapX', 'noise.remapY', 'noise.remapZ',
  'noise.positionAmount', 'noise.rotationAmount', 'noise.sizeAmount',
]
const GRAD_PATHS = ['startColor', 'colorOL', 'colorBySpeed.color', 'trails.colorOverTrail', 'trails.colorOverLifetime']

function getPath(obj, path) {
  let cur = obj
  for (const p of path.split('.')) { if (!cur) return undefined; cur = cur[p] }
  return cur
}

// ---- drift ----
const drift = []
function eq(a, b, path) {
  if (a === null || b === null) return a === b
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= TOL
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) { drift.push(`${path}: 类型不一致`); return false }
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
  return String(a) === String(b)
}
function walk(oldV, newV, path) {
  if (oldV === null || typeof oldV !== 'object') { eq(oldV, newV, path); return }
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

const files = readdirSync(liveDir).filter((x) => x.endsWith('.json'))
const oldByFile = new Map()
let compared = 0
const meshOld = new Map(), meshNew = new Map()
const curveStat = { total: 0, byMode: {}, curveWithKeys: 0, twoCurves: 0, twoCurvesMinKeys: 0, twoCurvesMaxKeys: 0, constantNoCurve: 0, missingWrap: 0, missingWeights: 0 }
const gradStat = { total: 0, byMode: {}, fullColorKeys: 0, fullAlphaKeys: 0, twoGradients: 0, oldGradKept: 0 }
const moduleEnabled = {}
let systems = 0

for (const f of files) {
  const slug = f.replace(/\.json$/, '')
  const oldP = join(backupDir, f)
  const newP = join(liveDir, f)
  let oldJ = null
  if (existsSync(oldP)) { oldJ = parseLoose(readFileSync(oldP, 'utf8')); oldByFile.set(f, oldJ) }
  const newJ = parseLoose(readFileSync(newP, 'utf8'))
  systems += (newJ.systems || []).length

  if (oldJ && !KEEP_SLUGS.includes(slug)) {
    compared++
    walk(oldJ, newJ, f)
  }

  for (const s of newJ.systems || []) {
    for (const m of Object.keys(s.moduleEnabled || {})) moduleEnabled[m] = (moduleEnabled[m] || 0) + (s.moduleEnabled[m] ? 1 : 0)
    if (s.render && s.render.mesh) meshNew.set(slug + '#' + s.name, s.render.meshGuid || '')
    if (oldJ) {
      const os = (oldJ.systems || [])[ (newJ.systems || []).indexOf(s) ]
    }
    for (const cp of CURVE_PATHS) {
      const o = getPath(s, cp)
      if (!o || o.mode == null) continue
      curveStat.total++
      curveStat.byMode[o.modeName || o.mode] = (curveStat.byMode[o.modeName || o.mode] || 0) + 1
      const minK = o.minCurve ? o.minCurve.keys.length : null
      const maxK = o.maxCurve ? o.maxCurve.keys.length : null
      if (o.mode === 1 || o.mode === 2) { if (maxK >= 1 || minK >= 1) curveStat.curveWithKeys++ }
      if (o.mode === 2) { curveStat.twoCurves++; if (minK >= 1) curveStat.twoCurvesMinKeys++; if (maxK >= 1) curveStat.twoCurvesMaxKeys++ }
      if (o.mode === 0) curveStat.constantNoCurve++
      for (const c of [o.minCurve, o.maxCurve].filter(Boolean))
        for (const k of c.keys) if (k.inW == null || k.outW == null) curveStat.missingWeights++
      if (o.maxCurve && (o.maxCurve.preWrap == null || o.maxCurve.postWrap == null)) curveStat.missingWrap++
    }
    for (const gp of GRAD_PATHS) {
      const o = getPath(s, gp)
      if (!o || o.mode == null) continue
      gradStat.total++
      gradStat.byMode[o.modeName || o.mode] = (gradStat.byMode[o.modeName || o.mode] || 0) + 1
      const g = o.gradient
      if (g) { if (g.colorKeys.length >= 1) gradStat.fullColorKeys++; if (g.alphaKeys.length >= 1) gradStat.fullAlphaKeys++ }
      if (o.mode === 3) gradStat.twoGradients++
      if (o.grad && Array.isArray(o.grad.c) && Array.isArray(o.grad.a)) gradStat.oldGradKept++
    }
  }
  // mesh old map
  if (oldJ) for (const s of oldJ.systems || []) if (s.render && s.render.mesh) meshOld.set(slug + '#' + s.name, s.render.meshGuid || '')
}

// mesh 对比（按 slug#systemName）
const meshLost = []
for (const [k, guid] of meshOld) if (!meshNew.has(k)) meshLost.push({ system: k, guid })

const meshDrift = drift.filter((d) => /render\.mesh/.test(d))
const otherDrift = drift.filter((d) => !/render\.mesh/.test(d))

// mesh 漂移逐条分类：旧值为空网格（"" / 零 guid）还是真实网格引用。
// 按文件内 system 名匹配（同名列数组），避免重复系统名 / 顺序差异造成误判。
const ZERO = '0000000000000000e000000000000000'
const meshClass = { empty: 0, realGuidLost: 0, realSample: [] }
const meshGuidByFile = new Map()
for (const f of files) {
  const newJ = JSON.parse(readFileSync(join(liveDir, f), 'utf8').replace(/-?Infinity/g, 'null').replace(/\bNaN\b/g, 'null'))
  const newGuids = new Set()
  for (const s of newJ.systems || []) if (s.render && s.render.meshGuid && s.render.meshGuid !== ZERO) newGuids.add(s.render.meshGuid)
  meshGuidByFile.set(f, newGuids)
}
for (const d of meshDrift) {
  const f = d.split('.')[0]
  const m = d.match(/systems\[(\d+)\]/)
  if (!oldByFile.has(f)) continue
  const os = oldByFile.get(f).systems[Number(m[1])]
  if (!os || !os.render) continue
  const g = os.render.meshGuid || ''
  if (!os.render.mesh || os.render.mesh === '' || g === ZERO) { meshClass.empty++; continue }
  const newGuids = meshGuidByFile.get(f)
  if (newGuids && !newGuids.has(g)) { meshClass.realGuidLost++; if (meshClass.realSample.length < 100) meshClass.realSample.push(`${f}#${os.name}=${os.render.mesh}(${g})`) }
}

const report = {
  generatedAt: new Date().toISOString(),
  files: files.length, systems, comparedFiles: compared,
  keepSlugs: KEEP_SLUGS,
  drift: { total: drift.length, meshRelated: meshDrift.length, other: otherDrift.length, otherSample: otherDrift.slice(0, 100), meshClass },
  mesh: { oldSystems: meshOld.size, newSystems: meshNew.size, lost: meshLost.length, lostSample: meshLost.slice(0, 100) },
  curveStat, gradStat, moduleEnabled,
}
writeFileSync(outJson, JSON.stringify(report, null, 2))
console.log(JSON.stringify({ files, systems, comparedFiles: compared, drift: report.drift, mesh: report.mesh, curveStat, gradStat, moduleEnabled }, null, 2))
