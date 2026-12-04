// 第十五轮：按 GameObject 名聚合 api 真值，输出每个实例的发射窗口相关字段（delay/寿命/rate/burst/active）。
// 用法：node tools/unity-probe-layers-api.mjs <slug>
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const slug = process.argv[2] || 'holy_buff_crystals_aoe'
const api = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/unity-presets/unity-api', `${slug}.json`), 'utf8'))

const g = {}
for (const s of api.systems) {
  const life = s.lifetime ?? {}
  const delay = s.delay ?? {}
  const bursts = (s.bursts ?? []).map(b => ({ t: b.t, count: [b.count?.min, b.count?.max], cycles: b.cycles }))
  const rec = {
    active: s.active, activeInHierarchy: s.activeInHierarchy, rendererEnabled: s.rendererEnabled,
    goPath: s.goPath,
    duration: s.duration, looping: s.looping,
    delay: delay.constantMax ?? delay.max ?? 0,
    lifeMin: life.constantMin ?? life.min ?? 0, lifeMax: life.constantMax ?? life.max ?? 0,
    lifeMode: life.modeName,
    rate: s.rate ?? 0, rateMult: s.rateMultiplier ?? 0,
    bursts,
    simSpace: s.simSpace, scalingMode: s.scalingMode,
    renderMode: s.render?.renderModeName,
    tex: s.mats?.[0]?.tex,
  }
  ;(g[s.name] ??= []).push(rec)
}

const out = Object.fromEntries(Object.entries(g).map(([name, arr]) => [name, { count: arr.length, instances: arr }]))
fs.writeFileSync(path.join(ROOT, 'docs/unity-probe', `${slug}-layers-api.json`), JSON.stringify(out, null, 1))

// 控制台只打 8 个 solo 层的窗口摘要
const solo = ['Fire_Flames_Green_add_soft', 'mat_GOW_Flare_Cross_Add', 'Flecks_Clipped_Alpha 1',
  'Simple_StarDust_Noise', 'Geometric_Shield_Border_Add_soft', 'Add_Glow 1',
  'RandomShape_Rainbow_particle_Alpha_soft', 'Flecks_Goopy_Alpha']
for (const n of solo) {
  const arr = out[n]?.instances ?? []
  console.log(`\n== ${n}  count=${arr.length}`)
  arr.forEach((r, i) => {
    console.log(`  [${i}] active=${r.active} hier=${r.activeInHierarchy} rend=${r.rendererEnabled} dur=${r.duration} loop=${r.looping} delay=${r.delay} life=${r.lifeMin}~${r.lifeMax}(${r.lifeMode}) rate=${r.rate} bursts=${JSON.stringify(r.bursts)} tex=${r.tex}`)
  })
}
