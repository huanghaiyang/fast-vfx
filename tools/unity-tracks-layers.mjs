// 示例 preset 逐层（system）tracks 汇总：每层条数、source/kind 分布、minmax/gradient 明细。
import fs from 'node:fs'

const fx = JSON.parse(fs.readFileSync('public/unity-presets/effects/character_speed_buff_loop.vfx.json', 'utf8'))
const out = fx.objects.map((o) => {
  const tracks = o.tracks || []
  const src = {}, kind = {}
  const detail = []
  for (const t of tracks) {
    src[t.source] = (src[t.source] || 0) + 1
    kind[t.kind] = (kind[t.kind] || 0) + 1
    if (t.kind === 'minmax' || t.kind === 'gradient') {
      detail.push({
        key: t.key, mode: t.mode, kind: t.kind, source: t.source,
        min: t.min?.keys.length ?? null,
        max: t.max?.keys.length ?? null,
        gC: t.gradient?.colorKeys.length ?? null,
        gA: t.gradient?.alphaKeys.length ?? null
      })
    }
  }
  return { name: o.name, total: tracks.length, src, kind, detail }
})
console.log(JSON.stringify(out, null, 1))
