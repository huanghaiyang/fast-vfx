// 字段覆盖表：每个 track 描述符 × api 全库存在数（rich/legacy）× 示例 preset 存在数 × effects 落地数。
import fs from 'node:fs'
import path from 'node:path'
import { DESCRIPTORS } from './unity-tracks-build.mjs'

const ROOT = 'public/unity-presets'
const API_DIR = path.join(ROOT, 'unity-api')
const FX_DIR = path.join(ROOT, 'effects')
const EXAMPLE_API = '1_character_speed_buff_loop'
const EXAMPLE_FX = 'character_speed_buff_loop.vfx.json'

const resolvePath = (obj, dotted) => {
  let v = obj
  for (const p of dotted.split('.')) { if (v == null) return undefined; v = v[p] }
  return v
}

const apiFiles = fs.readdirSync(API_DIR).filter((x) => x.endsWith('.json'))
const exampleApi = JSON.parse(fs.readFileSync(path.join(API_DIR, EXAMPLE_API + '.json'), 'utf8'))

// effects 侧：按 descriptor key 统计 source
const fxByKey = new Map(DESCRIPTORS.map((d) => [d.key, { api: 0, missing: 0 }]))
for (const f of fs.readdirSync(FX_DIR).filter((x) => x.endsWith('.vfx.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(FX_DIR, f), 'utf8'))
  for (const o of d.objects || []) {
    for (const t of o.tracks || []) {
      const row = fxByKey.get(t.key)
      if (!row) continue
      if (t.source === 'api') row.api++
      else row.missing++
    }
  }
}

// api 侧：每个文件只解析一次，按描述符累计
const stats = DESCRIPTORS.map(() => ({ present: 0, rich: 0, legacy: 0, exPresent: 0 }))
const tally = (s, target) => {
  const isRich = !!(s.moduleEnabled || s.forceOL !== undefined)
  DESCRIPTORS.forEach((d, i) => {
    const v = resolvePath(s, d.api)
    if (v !== undefined && v !== null) {
      target[i].present++
      if (isRich) target[i].rich++; else target[i].legacy++
    }
  })
}
for (const f of apiFiles) {
  const a = JSON.parse(fs.readFileSync(path.join(API_DIR, f), 'utf8'))
  for (const s of a.systems || []) tally(s, stats)
}
for (const s of exampleApi.systems || []) {
  DESCRIPTORS.forEach((d, i) => {
    if (resolvePath(s, d.api) != null) stats[i].exPresent++
  })
}

const rows = DESCRIPTORS.map((d, i) => {
  const fx = fxByKey.get(d.key)
  return { key: d.key, kind: d.kind, mod: d.mod || 'main', ...stats[i], fxApi: fx.api, fxMissing: fx.missing }
})
fs.writeFileSync('.vfx/tmp/coverage.json', JSON.stringify(rows, null, 1))
console.log('coverage rows', rows.length)
