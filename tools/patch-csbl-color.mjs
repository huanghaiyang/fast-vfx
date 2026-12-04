// 色带收尾：Unity 的 colorOL 是白色，真正染色靠 startColor；三色带 ramp 是 HDR 提亮用的。
// 之前直接用 ramp 上色会得到火焰橙，这里改成「startColor 染色 + colorOL alpha」。
import fs from 'node:fs'

const p = 'public/unity-presets/effects/character_speed_buff_loop.vfx.json'
const apiP = 'public/unity-presets/unity-api/1_character_speed_buff_loop.json'
const doc = JSON.parse(fs.readFileSync(p, 'utf8'))
let raw = fs.readFileSync(apiP, 'utf8').replace(/([:\[,]\s*)-?Infinity/g, '$1null')
const api = JSON.parse(raw)

const cursor = new Map()
for (const o of doc.objects) {
  const cands = api.systems.filter((s) => s.name === o.name)
  const idx = cursor.get(o.name) || 0
  cursor.set(o.name, idx + 1)
  const s = cands[idx]
  if (!s) continue

  const sc = s.startColor || {}
  const col = (sc.max || sc.min || [1, 1, 1, 1]).slice(0, 3)
  const alphaKeys = (s.colorOL && s.colorOL.grad && s.colorOL.grad.a) || [[1, 0], [1, 1]]

  // colorOL.a 是 [值, 时间]，转成 stops；值就是 alpha
  const stops = alphaKeys
    .slice()
    .sort((a, b) => a[1] - b[1])
    .map(([v, t]) => ({ t: +t.toFixed(4), color: hex(col) }))
    .concat([{ t: 1, color: hex(col) }])
  doc.objects[doc.objects.indexOf(o)].gradient = { stops: dedupe(stops) }
  o.brightness = 1
  o.render.blend = o.render.blend && o.render.blend !== 'normal' ? o.render.blend : 'additive'
}

function hex(c) {
  const f = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')
  return '#' + f(c[0]) + f(c[1]) + f(c[2])
}
function dedupe(stops) {
  const out = []
  for (const s of stops) {
    const prev = out[out.length - 1]
    if (prev && Math.abs(prev.t - s.t) < 0.01) out[out.length - 1] = s
    else out.push(s)
  }
  // 补 t=0 起点
  if (!out.length || out[0].t > 0.01) out.unshift({ t: 0, color: out[0]?.color || '#ffffff' })
  return out
}

fs.writeFileSync(p, JSON.stringify(doc, null, 2))
console.log('ok', doc.objects.map((o) => o.gradient.stops.map((s) => s.color + '@' + s.t).join(' ')).slice(0, 3))
