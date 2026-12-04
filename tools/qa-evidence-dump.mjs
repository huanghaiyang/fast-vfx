// 证据 preset 轨道事实转储：模块开关 + 相关真值轨数值（不改动 effects 文件）。
// 用法: node tools/qa-evidence-dump.mjs
import fs from 'node:fs'
import path from 'node:path'

const EFF = path.resolve('public/unity-presets/effects')
const TARGETS = [
  { preset: 'crimson_pain', file: 'crimson_pain.vfx.json', obj: 'Smoke_HarshBlack_Soft', objIndex: 27 },
  { preset: 'arpg_arcane_radial_projectiles', file: 'arpg_arcane_radial_projectiles.vfx.json', obj: 'Bombs_Longer', objIndex: 5 },
  { preset: 'arpg_arcane_explosion_simple', file: 'arpg_arcane_explosion_simple.vfx.json', obj: 'ARPG_Arcane_Explosion_Simple', objIndex: 2 }
]
const KEYS = ['forceOL.x','forceOL.y','forceOL.z','forceOL.space','forceOL.randomized','limitVelocityOL','limitVelocityOL.limitX','limitVelocityOL.limitY','limitVelocityOL.limitZ','limitVelocityOL.drag','limitVelocityOL.dampen','limitVelocityOL.separateAxes','limitVelocityOL.multiplyDragByParticleSize','limitVelocityOL.multiplyDragByParticleVelocity','rotationOL.x','rotationOL.y','rotationOL.z','sizeBySpeed','colorBySpeed','rotationBySpeed.x','rotationBySpeed.y','rotationBySpeed.z','tas.frameOverTime','tas.startFrame','tas.cycleCount','tas.rowMode','tas.rowIndex','tas.numTilesX','tas.numTilesY','tas.fps','tas.speedRange','noise.strength','noise.frequency','noise.scrollSpeed','noise.damping','noise.octaveCount','noise.octaveMultiplier','noise.octaveScale']

function curveSummary(c) {
  if (!c) return null
  const keys = (c.keys || []).map(k => ({ t: +k.t.toFixed(4), v: +k.v.toFixed(4), inT: +(k.inT ?? 0).toFixed(3), outT: +(k.outT ?? 0).toFixed(3) }))
  return { length: c.length, keys }
}
function trackSummary(t) {
  if (!t) return null
  const out = { key: t.key, module: t.module, enabled: t.enabled, source: t.source, api: t.api, mode: t.mode, kind: t.kind, multiplier: t.multiplier }
  if (t.constants) out.constants = t.constants
  if (t.min) out.min = curveSummary(t.min)
  if (t.max) out.max = curveSummary(t.max)
  if (t.gradient) out.gradient = { colorKeys: t.gradient.colorKeys, alphaKeys: t.gradient.alphaKeys, mode: t.gradient.mode }
  return out
}

const report = []
for (const tg of TARGETS) {
  const doc = JSON.parse(fs.readFileSync(path.join(EFF, tg.file), 'utf8'))
  const obj = tg.objIndex != null ? doc.objects[tg.objIndex] : (doc.objects.find(o => o.name === tg.obj) || doc.objects[0])
  const tracks = Object.fromEntries((obj.tracks || []).map(t => [t.key, t]))
  const picked = {}
  for (const k of KEYS) if (tracks[k]) picked[k] = trackSummary(tracks[k])
  report.push({
    preset: tg.preset, file: tg.file, objName: obj.name,
    modules: obj.modules || doc.modules || null,
    emission: { rate: obj.emission?.rate, lifetimeMin: obj.emission?.lifetimeMin, lifetimeMax: obj.emission?.lifetimeMax, speedMin: obj.motion?.speedMin, speedMax: obj.motion?.speedMax },
    flipbook: obj.render?.flipbook || null,
    tracks: picked
  })
}
fs.writeFileSync(path.resolve('docs/unity-probe/evidence-tracks.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
