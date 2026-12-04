// 逐层亮度配平：把「默认粒子白斑」压下去，把「网格丝带」提亮
import fs from 'node:fs'

const p = 'public/unity-presets/effects/character_speed_buff_loop.vfx.json'
const doc = JSON.parse(fs.readFileSync(p, 'utf8'))

for (const o of doc.objects) {
  const tex = o.render?.textureId || ''
  if (o.render?.mode === 'mesh') {
    // 网格丝带是 Unity 画面里最亮的部分，加色叠一层
    o.brightness = 2.0
  } else if (tex.includes('default_particle')) {
    // Default-Particle 是 64² 实心软点，Unity 里只是几个像素的小亮点
    o.brightness = 0.22
    if (Number(o.sizeBase) > 0.4) o.sizeBase = 0.4
  } else {
    o.brightness = 0.9
  }
}

fs.writeFileSync(p, JSON.stringify(doc, null, 2))
console.log(doc.objects.map((o) => `${o.name}:${o.brightness}/${o.sizeBase}`).join('\n'))
