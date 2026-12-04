// 扫描运行时 manifest 实际加载的 effects：模块开 + 真值轨（source=api, enabled!==false）非空。
// 输出 force / limit / tas / rotOL / rotBySpeed / noise / trails 候选清单。
import fs from 'node:fs'
import path from 'node:path'

const BASE = path.resolve('public/unity-presets')
const m = JSON.parse(fs.readFileSync(path.join(BASE, 'manifest.json'), 'utf8'))
const live = (t) => t && t.source === 'api' && t.enabled !== false
const buckets = { force: [], limit: [], tas: [], rotOL: [], rotBySpeed: [], noise: [], trails: [] }

for (const e of m.effects) {
  let doc
  try { doc = JSON.parse(fs.readFileSync(path.join(BASE, e.file), 'utf8')) } catch { continue }
  ;(doc.objects || []).forEach((o, i) => {
    const mods = o.modules || {}
    const T = Object.fromEntries((o.tracks || []).map((t) => [t.key, t]))
    const push = (bucket, moduleFlag, keys) => {
      const hits = keys.map((k) => T[k]).filter(live)
      if (mods[moduleFlag] && hits.length) {
        buckets[bucket].push({ preset: e.id, file: e.file, objIndex: i, name: o.name,
          tracks: hits.map((t) => ({ key: t.key, mode: t.mode, multiplier: t.multiplier,
            constants: t.constants, minKeys: t.min?.keys?.map(k => [k.t, k.v]), maxKeys: t.max?.keys?.map(k => [k.t, k.v]) })) })
      }
    }
    push('force', 'forceOverLifetime', ['forceOL.x', 'forceOL.y', 'forceOL.z'])
    push('limit', 'limitVelocityOverLifetime', ['limitVelocityOL', 'limitVelocityOL.limitX', 'limitVelocityOL.limitY', 'limitVelocityOL.limitZ', 'limitVelocityOL.drag'])
    push('tas', 'textureSheetAnimation', ['tas.frameOverTime'])
    push('rotOL', 'rotationOverLifetime', ['rotationOL.x', 'rotationOL.y', 'rotationOL.z'])
    push('rotBySpeed', 'rotationBySpeed', ['rotationBySpeed.x', 'rotationBySpeed.y', 'rotationBySpeed.z'])
    push('noise', 'noise', ['noise.strength', 'noise.frequency'])
    push('trails', 'trails', ['trails.widthOverTrail', 'trails.colorOverTrail', 'trails.lifetime'])
  })
}
for (const k of Object.keys(buckets)) console.log(k, buckets[k].length)
fs.writeFileSync(path.resolve('docs/unity-probe/_runtime-track-scan.json'), JSON.stringify(buckets, null, 2))
// 打印每个 bucket 前 6 个候选
for (const k of Object.keys(buckets)) {
  console.log('\n==', k)
  for (const c of buckets[k].slice(0, 6)) console.log(`  ${c.preset} [${c.objIndex}] ${c.name} :: ${c.tracks.map(t=>`${t.key}(${t.mode},x${t.multiplier})`).join(' ')}`)
}
