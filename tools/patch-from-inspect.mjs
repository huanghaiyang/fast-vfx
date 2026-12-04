// 把「编辑器里读到的真实模块开关」写回我们的特效 JSON。
// 用途：unity-api 那套是按字段硬导出的，丢了 emission.enabled / colorOverLifetime.enabled
// 这类「模块是否启用」的信息，会导致 Unity 里根本没发射的系统在我们这边凭空冒粒子。
// 用法： node tools/patch-from-inspect.mjs docs/inspect-simple_flames.json public/unity-presets/effects/simple_flames.vfx.json
import fs from 'node:fs'

const [, , inspectPath, effPath] = process.argv
if (!inspectPath || !effPath) {
  console.error('用法: node tools/patch-from-inspect.mjs <inspect.json> <effect.vfx.json>')
  process.exit(1)
}

const insp = JSON.parse(fs.readFileSync(inspectPath, 'utf8'))
const eff = JSON.parse(fs.readFileSync(effPath, 'utf8'))

const byName = new Map(insp.systems.map((s) => [s.name, s]))
let patched = 0
const notes = []

for (const o of eff.objects || []) {
  const s = byName.get(o.name)
  if (!s) continue
  const note = []

  // --- 发射模块 ---
  if (!s.emission.enabled) {
    o.emission.rate = 0
    o.emission.burst = false
    o.emission.burstCount = 0
    note.push('emission off')
  } else {
    o.emission.rate = num(s.emission.rateOverTime, o.emission.rate)
    if (s.emission.bursts?.length) {
      const b = s.emission.bursts[0]
      o.emission.burst = true
      o.emission.burstTime = num(b.time, 0)
      o.emission.burstCount = num(b.count, o.emission.burstCount)
      o.emission.burstInterval = num(b.interval, o.emission.burstInterval)
    } else {
      o.emission.burst = false
      o.emission.burstCount = 0
    }
  }

  // --- 生命期 / 尺寸 / 速度 ---
  // Unity 的 main.duration 是系统总时长；短于粒子寿命的循环系统在 Unity 里等价于「持续发射」，
  // 但 quarks 每个循环都会重启发射状态，把 0.05s 的循环按字面执行会多冒 5~8 倍粒子。
  const lifeMax0 = Math.max(num(s.main.startLifetime, 1), num2(s.main.startLifetime, 1))
  let dur = typeof s.main.duration === 'number' ? s.main.duration : o.emission.duration
  if (s.main.looping && dur < lifeMax0) dur = Math.max(5, lifeMax0 * 1.5)
  o.emission.duration = dur
  if (typeof s.main.looping === 'boolean') o.emission.loop = s.main.looping
  o.emission.lifetimeMin = Math.min(num(s.main.startLifetime, 1), num2(s.main.startLifetime, 1))
  o.emission.lifetimeMax = Math.max(num(s.main.startLifetime, 1), num2(s.main.startLifetime, 1))
  o.motion.speedMin = Math.min(num(s.main.startSpeed, 0), num2(s.main.startSpeed, 0))
  o.motion.speedMax = Math.max(num(s.main.startSpeed, 0), num2(s.main.startSpeed, 0))
  o.sizeBase = num2(s.main.startSize, o.sizeBase ?? 0.3)

  // --- 颜色/尺寸/旋转 over lifetime ---
  if (!s.colorOverLifetime.enabled) {
    const st = s.main.startColor?.color || [1, 1, 1, 1]
    o.gradient = { stops: [{ t: 0, color: rgbHex(st), a: st[3] ?? 1 }, { t: 1, color: rgbHex(st), a: st[3] ?? 1 }] }
    o.colorBaked = 'unity-inspect'
    note.push('colorOL off')
  }
  if (!s.sizeOverLifetime.enabled) {
    o.sizeCurve = { points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] }
    note.push('sizeOL off')
  }
  if (!s.rotationOverLifetime.enabled) {
    o.spin.speedMin = 0
    o.spin.speedMax = 0
    o.spinCurve = { points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] }
    note.push('rotOL off')
  }

  // --- 形状 ---
  if (s.shape) {
    o.emission.radius = typeof s.shape.radius === 'number'
      ? Math.max(0.0001, s.shape.radius)
      : Math.max(0.0001, o.emission.radius || 0.1)
    o.emission.shapeScale = s.shape.scale || [1, 1, 1]
  }

  // --- 渲染器 ---
  if (s.renderer) {
    if (s.renderer.pivot) o.render.pivot = s.renderer.pivot
    if (typeof s.renderer.lengthScale === 'number') o.render.lengthScale = s.renderer.lengthScale
    if (s.renderer.minParticleSize) o.render.minPS = s.renderer.minParticleSize
    if (s.renderer.maxParticleSize) o.render.maxPS = s.renderer.maxParticleSize

    // 材质槽：把 Unity 的真实属性落到 mat 上（覆盖盲猜）
    const mat = s.renderer.materials?.find((m) => m && !m.null && m.name)
    if (mat && o.mat) {
      const p = mat.props || {}
      if (Array.isArray(p._MainTextureChannel?.v)) o.mat.channel = p._MainTextureChannel.v
      else if (Array.isArray(p._MainTextureChannel)) o.mat.channel = p._MainTextureChannel
      if (Array.isArray(p._MainAlphaChannel?.v)) o.mat.alphaCh = p._MainAlphaChannel.v
      else if (Array.isArray(p._MainAlphaChannel)) o.mat.alphaCh = p._MainAlphaChannel
      if (mat.keywords) o.mat.kw = mat.keywords
    }
  }

  patched++
  notes.push(`${o.name}: ${note.join(' / ') || 'ok'}`)
}

fs.writeFileSync(effPath, JSON.stringify(eff, null, 1))
console.log(`patched ${patched}/${(eff.objects || []).length}`)
for (const n of notes) console.log(' -', n)

function num(mm, dflt) {
  if (!mm) return dflt
  if (mm.mode === 0) return mm.k
  if (mm.mode === 3) return mm.min
  if (mm.mode === 1 && mm.curve) return mm.curve[mm.curve.length - 1].v * (mm.multiplier ?? 1)
  return dflt
}
function num2(mm, dflt) {
  if (!mm) return dflt
  if (mm.mode === 0) return mm.k
  if (mm.mode === 3) return mm.max
  if (mm.mode === 1 && mm.curve) return mm.curve[0].v * (mm.multiplier ?? 1)
  return dflt
}
function rgbHex(c) {
  const h = (v) => Math.max(0, Math.min(255, Math.round((v ?? 0) * 255)))
    .toString(16).padStart(2, '0')
  return '#' + h(c[0]) + h(c[1]) + h(c[2])
}
