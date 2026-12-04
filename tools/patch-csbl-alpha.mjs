// 色带补 alpha：Unity 的 colorOL 是「白色 + alpha 关键帧」，之前只写了颜色，
// 于是 alpha 全程 1，烟雾/Fuzz 这些低透明度层全变成实心块。
import fs from 'node:fs'

const p = 'public/unity-presets/effects/character_speed_buff_loop.vfx.json'
const apiP = 'public/unity-presets/unity-api/1_character_speed_buff_loop.json'
const doc = JSON.parse(fs.readFileSync(p, 'utf8'))
const api = JSON.parse(fs.readFileSync(apiP, 'utf8').replace(/([:\[,]\s*)-?Infinity/g, '$1null'))

const cursor = new Map()
for (const o of doc.objects) {
  const cands = api.systems.filter((s) => s.name === o.name)
  const idx = cursor.get(o.name) || 0
  cursor.set(o.name, idx + 1)
  const s = cands[idx]
  if (!s) continue

  const col = (s.startColor?.max || [1, 1, 1, 1]).slice(0, 3)
  const aKeys = s.colorOL?.grad?.a || [[1, 0], [1, 1]]
  const hue = hex(col)

  const stops = []
  for (const [v, t] of aKeys) {
    stops.push({ t: clamp01(t), color: hue, a: clamp01(v) })
  }
  if (!stops.some((x) => x.t <= 0.001)) stops.unshift({ t: 0, color: hue, a: stops[0]?.a ?? 1 })
  if (!stops.some((x) => x.t >= 0.999)) stops.push({ t: 1, color: hue, a: stops[stops.length - 1]?.a ?? 0 })
  o.gradient = { stops: dedupe(stops) }
}
function clamp01(v) { return Math.round(Math.min(1, Math.max(0, Number(v) || 0)) * 1000) / 1000 }
function hex(c) {
  const f = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')
  return '#' + f(c[0]) + f(c[1]) + f(c[2])
}
function dedupe(list) {
  const out = []
  for (const s of list) {
    const prev = out[out.length - 1]
    if (prev && Math.abs(prev.t - s.t) < 0.01) out[out.length - 1] = s
    else out.push(s)
  }
  return out
}
fs.writeFileSync(p, JSON.stringify(doc, null, 2))
console.log(doc.objects.map((o) => `${o.name}: ` + o.gradient.stops.map((s) => `${s.a}@${s.t}`).join(' ')).join('\n'))
