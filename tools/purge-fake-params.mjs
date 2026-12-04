// 清理 effects 里「没有 Unity api 出处」的手工数（不做任何调好看的反向填充）。
//
// 口径（与 tools/qa-trace.mjs 一致）：
//   brightness     —— Unity ParticleSystem/Renderer 无此字段，统一回到中性 1；
//                     亮度只能来自 api 的 HDR 颜色 / 材质色带 / 场景级 bloom。
//   render.meshScale —— api 无此字段；网格尺度唯一有出处的参照是 renderer.lengthScale
//                     与网格原生包围盒尺寸。删除手工乘数，代码侧缺省按 1 处理。
//   spin.speed / stretch —— api rotOL.mode=0（无生命周期自转）时，自转速度与拉伸
//                     没有出处，清零。
//   render.flipbook —— api 未导出图集/精灵表字段，关闭（不保留假设的分帧）。
//
// 用法：
//   node tools/purge-fake-params.mjs [effects.json] [api.json]
// 默认指向 character_speed_buff_loop。
//
// 可复跑：重复执行不会二次改动（brightness 已是 1、meshScale 已删即为幂等）。
import fs from 'node:fs'
import path from 'node:path'

const EFF = path.resolve(process.argv[2] || 'public/unity-presets/effects/character_speed_buff_loop.vfx.json')
const API = path.resolve(process.argv[3] || 'public/unity-presets/unity-api/1_character_speed_buff_loop.json')

const eff = JSON.parse(fs.readFileSync(EFF, 'utf8'))
const api = JSON.parse(fs.readFileSync(API, 'utf8'))

// 同名系统按出现顺序配对（与 unity-apply-api.mjs / qa-trace.mjs 一致）
const cursor = new Map()
const pairs = eff.objects.map((o) => {
  const cands = api.systems.filter((s) => String(s.name) === String(o.name))
  const i = cursor.get(o.name) || 0
  cursor.set(o.name, i + 1)
  return { o, s: cands[i] || null }
})

const changes = []
for (const { o, s } of pairs) {
  const rec = { object: o.name, removed: [], reset: [] }

  // ① brightness → 1（中性；Unity 无此字段）
  if (Number(o.brightness) !== 1) {
    rec.reset.push({ field: 'brightness', from: o.brightness, to: 1 })
    o.brightness = 1
  }

  // ② render.meshScale：删除手工乘数（api 无出处）
  const r = o.render || {}
  if (r.meshAsset && r.meshScale !== undefined) {
    rec.removed.push({ field: 'render.meshScale', from: r.meshScale })
    delete r.meshScale
  }

  // ③ 自转速度 / 拉伸：rotOL 无关键帧曲线时，自转速度没有出处；
  //    stretch（拉伸公告板）在 api 里根本没有对应字段，一律清零。
  //    angleMin/Max 保留——它对应 api 的 startRotation 随机区间，另有出处。
  const rotKeys = s?.rotOL?.keys || []
  const spin = o.spin || {}
  if (rotKeys.length === 0) {
    if (Number(spin.speedMin) || Number(spin.speedMax)) {
      rec.reset.push({ field: 'spin.speedMin', from: spin.speedMin, to: 0 })
      rec.reset.push({ field: 'spin.speedMax', from: spin.speedMax, to: 0 })
      spin.speedMin = 0
      spin.speedMax = 0
    }
  }
  if (Number(spin.stretch)) {
    rec.reset.push({ field: 'spin.stretch', from: spin.stretch, to: 0 })
    spin.stretch = 0
  }

  // ④ flipbook：api 无图集字段，关闭假设的分帧
  if (r.flipbook?.enabled) {
    rec.removed.push({
      field: 'render.flipbook',
      from: `${r.flipbook.cols}×${r.flipbook.rows}@${r.flipbook.fps}fps`
    })
    r.flipbook.enabled = false
  }

  if (rec.removed.length || rec.reset.length) changes.push(rec)
}

fs.writeFileSync(EFF, JSON.stringify(eff))
console.log(JSON.stringify({ effects: EFF, objects: eff.objects.length, changed: changes.length, changes }, null, 1))
