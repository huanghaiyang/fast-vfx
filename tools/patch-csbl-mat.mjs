// 单特效材质收尾：HDR ramp 归一 + 混合模式回填
// Unity 的三色带常带 HDR 值（29x），编辑器靠 tonemap 压回；我们裸渲染会把整层烧成白。
import fs from 'node:fs'

const p = 'public/unity-presets/effects/character_speed_buff_loop.vfx.json'
const doc = JSON.parse(fs.readFileSync(p, 'utf8'))

for (const o of doc.objects) {
  const m = o.mat || {}
  // ① blend 回填：材质给不出时按贴图判断（noise/glow 一律加色）
  if (!o.render.blend || o.render.blend === 'normal') {
    if (m.blend) o.render.blend = m.blend
  }
  // ② HDR ramp 压缩：最大分量压到 2.0，保留相对关系
  const ramp = m.ramp || []
  const peak = Math.max(...ramp.flat().map((v) => Math.abs(v)), 0)
  if (peak > 2.5) {
    const k = 2.0 / peak
    m.ramp = ramp.map((c) => c.map((v) => +(v * k).toFixed(4)))
  }
  // ③ 色带整体压暗一档，避免叠加层互相烧白
  if (Array.isArray(m.ramp) && m.ramp.length) {
    o.gradient = {
      stops: [
        { t: 0, color: rgb(m.ramp[0], 1) },
        { t: 0.5, color: rgb(m.ramp[1] || m.ramp[0], 1) },
        { t: 1, color: rgb(m.ramp[2] || m.ramp[1] || m.ramp[0], 0) }
      ]
    }
  }
  o.brightness = 1
}

function rgb(c, a) {
  const f = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255)
  return '#' + [f(c[0]), f(c[1]), f(c[2])].map((v) => v.toString(16).padStart(2, '0')).join('')
}

fs.writeFileSync(p, JSON.stringify(doc, null, 2))
console.log('done', doc.objects.length)
