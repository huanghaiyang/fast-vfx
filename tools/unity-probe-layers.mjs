// 按系统名聚合复杂度，输出 solo 优先层（Top N）。
// 用法：node tools/unity-probe-layers.mjs <slug> [topN]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const slug = process.argv[2]
const topN = Number(process.argv[3] || 8)
const api = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/unity-presets/unity-api', `${slug}.json`), 'utf8'))

const byName = new Map()
for (const s of api.systems || []) {
  const m = s.moduleEnabled || {}
  const mods = [m.trails, m.textureSheetAnimation, m.forceOverLifetime, m.limitVelocityOverLifetime,
    m.velocityOverLifetime, m.noise, m.colorOverLifetime, m.sizeOverLifetime].filter(Boolean).length
  const mesh = s.render && s.render.renderModeName === 'Mesh' ? 1 : 0
  const mats = (s.mats || []).filter(Boolean).length
  const dist = (s.mats || []).filter(mm => mm && Number(mm.f_DistortionIntensity) > 0).length
  const rec = byName.get(s.name) || { name: s.name, n: 0, score: 0, mesh: 0, mats: 0, trails: 0, tas: 0, dist: 0, vel: 0, force: 0, limit: 0, noise: 0 }
  rec.n++
  rec.score += mods + mesh + mats
  rec.mesh += mesh
  rec.mats += mats
  rec.dist += dist
  if (s.trails && s.trails.enabled) rec.trails++
  if (s.textureSheetAnimation && s.textureSheetAnimation.enabled) rec.tas++
  if (s.velocityOL && s.velocityOL.enabled) rec.vel++
  if (s.forceOL && s.forceOL.enabled) rec.force++
  if (s.limitVelocityOL && s.limitVelocityOL.enabled) rec.limit++
  if (s.noise && s.noise.enabled) rec.noise++
  byName.set(s.name, rec)
}
const arr = [...byName.values()].sort((x, y) => y.score - x.score)
console.log(`# ${slug}: ${api.systems.length} systems, ${arr.length} unique names`)
for (const r of arr.slice(0, topN)) {
  console.log([r.score, `x${r.n}`, `mesh=${r.mesh}`, `dist=${r.dist}`, `tas=${r.tas}`, `vel=${r.vel}`, `noise=${r.noise}`, r.name].join('\t'))
}
console.log('--- all names ---')
for (const r of arr) console.log([r.score, `x${r.n}`, r.name].join('\t'))
