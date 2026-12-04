// 生成单个 api json 的「逐系统逐曲线字段 mode/keys 数」markdown 表。
// 用法：node tools/unity-ref/report-curve-table.mjs <api.json>
import { readFileSync } from 'node:fs'

const p = process.argv[2]
const j = JSON.parse(readFileSync(p, 'utf8').replace(/-?Infinity/g, 'null').replace(/\bNaN\b/g, 'null'))

const PATHS = [
  'lifetime', 'size', 'sizeX', 'sizeY', 'sizeZ', 'delay', 'speed', 'startRotation', 'gravityCurve',
  'rateOverTime', 'rateOverDistance', 'sizeOL', 'rotOL',
  'rotationOL.x', 'rotationOL.y', 'rotationOL.z',
  'sizeOLAxes.x', 'sizeOLAxes.y', 'sizeOLAxes.z',
  'velocityOL.x', 'velocityOL.y', 'velocityOL.z', 'velocityOL.speedModifier',
  'velocityOL.orbitalX', 'velocityOL.orbitalY', 'velocityOL.orbitalZ',
  'velocityOL.orbitalOffsetX', 'velocityOL.orbitalOffsetY', 'velocityOL.orbitalOffsetZ', 'velocityOL.radial',
  'forceOL.x', 'forceOL.y', 'forceOL.z',
  'limitVelocityOL.drag', 'limitVelocityOL.limit',
  'trails.lifetime', 'trails.widthOverTrail',
  'textureSheetAnimation.frameOverTime', 'textureSheetAnimation.startFrame',
  'rotationBySpeed.x', 'rotationBySpeed.y', 'rotationBySpeed.z',
  'sizeBySpeed.size', 'sizeBySpeed.x', 'sizeBySpeed.y', 'sizeBySpeed.z',
  'noise.strength', 'noise.scrollSpeed', 'noise.remap',
]

function getPath(obj, path) {
  let cur = obj
  for (const p of path.split('.')) { if (!cur) return undefined; cur = cur[p] }
  return cur
}

const rows = []
for (const s of j.systems || []) {
  for (const path of PATHS) {
    const o = getPath(s, path)
    if (!o || o.mode == null) continue
    const minK = o.minCurve ? o.minCurve.keys.length : '-'
    const maxK = o.maxCurve ? o.maxCurve.keys.length : '-'
    rows.push([s.name, path, o.modeName || o.mode, minK, maxK, o.mult ?? o.curveMultiplier ?? '-'])
  }
}
console.log('| system | field | mode | minKeys | maxKeys | mult |')
console.log('| --- | --- | --- | --- | --- | --- |')
for (const r of rows) console.log('| ' + r.join(' | ') + ' |')
console.log(`\n systems=${(j.systems || []).length} curveFields=${rows.length}`)
