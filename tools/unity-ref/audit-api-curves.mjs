// 曲线/渐变导出覆盖率审计：扫描 unity-api/*.json，逐系统逐曲线字段统计
// mode / modeName / 双轨 keys 数 / wrap / 渐变完整 keys，并汇总覆盖率。
// 用法：node tools/unity-ref/audit-api-curves.mjs <apiDir> [--json out.json]
import { readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const apiDir = process.argv[2]
const jsonOut = process.argv[process.argv.indexOf('--json') + 1] || null
if (!apiDir) { console.error('usage: audit-api-curves.mjs <apiDir> [--json out.json]'); process.exit(2) }

const parseLoose = (src) => JSON.parse(src.replace(/-?Infinity/g, 'null').replace(/\bNaN\b/g, 'null'))

const CURVE_HOLDERS = {
  main: ['lifetime', 'size', 'sizeX', 'sizeY', 'sizeZ', 'delay', 'speed', 'startSpeed',
    'startRotation', 'startRotationX', 'startRotationY', 'startRotationZ', 'gravityCurve'],
  emission: ['rateOverTime', 'rateOverDistance'],
  sol: ['sizeOL'],
  rol: ['rotOL'],
  rotationOL: ['x', 'y', 'z'],
  sizeOLAxes: ['x', 'y', 'z'],
  velocityOL: ['x', 'y', 'z', 'speedModifier', 'orbitalX', 'orbitalY', 'orbitalZ',
    'orbitalOffsetX', 'orbitalOffsetY', 'orbitalOffsetZ', 'radial'],
  forceOL: ['x', 'y', 'z'],
  limitVelocityOL: ['drag', 'limit', 'limitX', 'limitY', 'limitZ'],
  trails: ['lifetime', 'widthOverTrail'],
  textureSheetAnimation: ['frameOverTime', 'startFrame'],
  rotationBySpeed: ['x', 'y', 'z'],
  sizeBySpeed: ['size', 'x', 'y', 'z'],
  noise: ['strength', 'strengthX', 'strengthY', 'strengthZ', 'scrollSpeed', 'remap',
    'remapX', 'remapY', 'remapZ', 'positionAmount', 'rotationAmount', 'sizeAmount'],
}

const GRAD_PATHS = [['startColor'], ['colorOL'], ['colorBySpeed', 'color'],
  ['trails', 'colorOverTrail'], ['trails', 'colorOverLifetime']]

function getPath(obj, path) {
  let cur = obj
  for (const p of path) { if (!cur) return undefined; cur = cur[p] }
  return cur
}

const curveStat = { total: 0, byMode: {}, curveWithKeys: 0, twoCurves: 0, twoCurvesMinKeys: 0,
  twoCurvesMaxKeys: 0, constantNoCurve: 0, missingWrap: 0, missingWeights: 0 }
const gradStat = { total: 0, byMode: {}, fullColorKeys: 0, fullAlphaKeys: 0, twoGradients: 0, oldGradKept: 0 }
const moduleBlocks = ['forceOL', 'limitVelocityOL', 'trails', 'textureSheetAnimation', 'rotationBySpeed',
  'sizeBySpeed', 'colorBySpeed', 'noise', 'rotationOL', 'sizeOLAxes', 'moduleEnabled']

const perFile = []

function curveInfo(o) {
  if (!o || typeof o !== 'object') return null
  const minC = o.minCurve, maxC = o.maxCurve
  const info = {
    mode: o.mode, modeName: o.modeName,
    constant: o.constant, constantMin: o.constantMin, constantMax: o.constantMax, mult: o.mult ?? o.curveMultiplier,
    minKeys: minC ? minC.keys.length : null, maxKeys: maxC ? maxC.keys.length : null,
    preWrap: maxC ? maxC.preWrap : null, postWrap: maxC ? maxC.postWrap : null,
  }
  return info
}

for (const f of readdirSync(apiDir).filter((x) => x.endsWith('.json'))) {
  let j
  try { j = parseLoose(readFileSync(join(apiDir, f), 'utf8')) } catch (e) { perFile.push({ f, error: e.message }); continue }
  const fileReport = { f, systems: (j.systems || []).length, curves: [], grads: [], modules: {} }
  for (const s of j.systems || []) {
    for (const [block, keys] of Object.entries(CURVE_HOLDERS)) {
      const parent = block === 'main' || block === 'emission' ? s : s[block]
      if (!parent) continue
      for (const k of keys) {
        const o = parent[k]
        const info = curveInfo(o)
        if (!info) continue
        curveStat.total++
        curveStat.byMode[info.modeName] = (curveStat.byMode[info.modeName] || 0) + 1
        if (info.mode === 1 || info.mode === 2) {
          if (info.maxKeys >= 1) curveStat.curveWithKeys++
          if (info.minKeys == null && info.maxKeys == null) { /* 空曲线 */ }
        }
        if (info.mode === 2) {
          curveStat.twoCurves++
          if (info.minKeys >= 1) curveStat.twoCurvesMinKeys++
          if (info.maxKeys >= 1) curveStat.twoCurvesMaxKeys++
        }
        if (info.mode === 0) curveStat.constantNoCurve++
        for (const c of [o.minCurve, o.maxCurve].filter(Boolean))
          for (const k of c.keys) if (k.inW == null || k.outW == null) curveStat.missingWeights++
        if (o.maxCurve && (info.preWrap == null || info.postWrap == null)) curveStat.missingWrap++
        if (fileReport.systems <= 4 || info.mode === 2) fileReport.curves.push({ sys: s.name, block, k, ...info })
      }
    }
    for (const gp of GRAD_PATHS) {
      const o = getPath(s, gp)
      if (!o) continue
      const holder = gp.join('.')
      gradStat.total++
      gradStat.byMode[o.modeName] = (gradStat.byMode[o.modeName] || 0) + 1
      const g = o.gradient, gm = o.gradientMin, gx = o.gradientMax
      const ck = g ? g.colorKeys.length : 0, ak = g ? g.alphaKeys.length : 0
      if (ck >= 1) gradStat.fullColorKeys++
      if (ak >= 1) gradStat.fullAlphaKeys++
      if (o.mode === 3) { gradStat.twoGradients++; if (gm && gx) { /* 双轨都在 */ } }
      if (o.grad && Array.isArray(o.grad.c) && Array.isArray(o.grad.a)) gradStat.oldGradKept++
      fileReport.grads.push({ sys: s.name, holder, mode: o.modeName,
        colorKeys: ck, alphaKeys: ak, hasMin: !!gm, hasMax: !!gx, oldC: o.grad ? o.grad.c.length : 0, oldA: o.grad ? o.grad.a.length : 0 })
    }
    for (const mb of moduleBlocks) fileReport.modules[mb] = !!s[mb]
  }
  perFile.push(fileReport)
}

const summary = { curveStat, gradStat, files: readdirSync(apiDir).filter((x) => x.endsWith('.json')).length }
console.log(JSON.stringify(summary, null, 2))
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ summary, perFile }, null, 2))
