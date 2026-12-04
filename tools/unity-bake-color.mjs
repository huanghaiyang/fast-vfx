// 用 Unity 真值重算每个粒子系统的生命期颜色渐变：
//   final(t) = startColor × colorOverLifetime(t)
// 之前库里的渐变颜色取自 YAML 的顶层色，绿得发荧光；Unity 的 colorOverLifetime 常常是
// 白→黑或纯白，颜色其实由 startColor 决定，所以必须两者相乘而不是取其一。
//
// 用法：node tools/unity-bake-color.mjs public/unity-presets
import fs from 'node:fs'
import path from 'node:path'

const root = process.argv[2] || 'public/unity-presets'
const effDir = path.join(root, 'effects')

const lerp = (a, b, k) => a + (b - a) * k

function sampleArr(keys, t, pick) {
  if (!keys || !keys.length) return null
  if (t <= keys[0][keys[0].length - 1]) return pick(keys[0])
  for (let i = 0; i < keys.length - 1; i++) {
    const t0 = keys[i][keys[i].length - 1]
    const t1 = keys[i + 1][keys[i + 1].length - 1]
    if (t <= t1) {
      const k = t1 - t0 < 1e-6 ? 0 : (t - t0) / (t1 - t0)
      return lerp(pick(keys[i]), pick(keys[i + 1]), k)
    }
  }
  return pick(keys[keys.length - 1])
}

const hex = (rgb) =>
  '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0')).join('')

let files = 0
let objs = 0
for (const f of fs.readdirSync(effDir).filter((x) => x.endsWith('.vfx.json'))) {
  const p = path.join(effDir, f)
  const eff = JSON.parse(fs.readFileSync(p, 'utf8'))
  let changed = false
  for (const o of eff.objects || []) {
    if (o.kind !== 'particles') continue
    const cl = o.colorLife
    const sc = o.startColor
    if (!cl || !cl.c || !cl.c.length) continue

    // startColor：常量模式用 max；两款/渐变模式取渐变或 max
    let base = [1, 1, 1, 1]
    if (sc) {
      if (sc.mode >= 2 && sc.grad && sc.grad.c && sc.grad.c.length) {
        base = [...sc.grad.c[0].slice(0, 3), sc.grad.a && sc.grad.a.length ? sc.grad.a[0][0] : (sc.max[3] ?? 1)]
      } else {
        base = sc.max && sc.max.length ? sc.max.slice() : base
      }
    }
    if (!(base[0] >= 0 && base[0] <= 8)) base[0] = 1
    if (!(base[1] >= 0 && base[1] <= 8)) base[1] = 1
    if (!(base[2] >= 0 && base[2] <= 8)) base[2] = 1
    if (!(base[3] >= 0 && base[3] <= 1)) base[3] = 1

    const times = new Set([0, 1])
    for (const k of cl.c) times.add(+k[3].toFixed(4))
    for (const k of cl.a || []) times.add(+k[1].toFixed(4))

    // UberFXSG 的三色带（_WhiteColor/_MidColor/_LastColor）只有在 _USERAMP 打开时才参与取色，
    // 关掉时 Unity 只用 startColor × colorOverLifetime（编辑器实测：关掉 colOL 后火焰是纯白，
    // 说明材质本身不带颜色，颜色全部来自粒子顶点色）。
    const useRamp =
      (Number(o.mat?.useramp) > 0.5) ||
      /_USERAMP/.test(o.mat?.kw || '') ||
      (Array.isArray(o.mat?.kwArr) && o.mat.kwArr.some((k) => /USERAMP/.test(k)))
    const rampRaw = Array.isArray(o.mat?.ramp) && useRamp ? o.mat.ramp : null
    // 三色带全 0（等于没填）时乘上去会把整层烧成黑色
    const rampHit = rampRaw && rampRaw.reduce((s, c) => s + Math.abs(c?.[0] || 0) + Math.abs(c?.[1] || 0) + Math.abs(c?.[2] || 0), 0) > 0.05
    const ramp = rampHit ? rampRaw : null
    const rampAt = (t) => {
      if (!ramp) return [1, 1, 1]
      const stops3 = [ramp[0], ramp[1], ramp[2]].map((c) => [Number(c?.[0]) || 0, Number(c?.[1]) || 0, Number(c?.[2]) || 0])
      const seg = t <= 0.5 ? 0 : 1
      const k = seg === 0 ? t / 0.5 : (t - 0.5) / 0.5
      return [0, 1, 2].map((i) => lerp(stops3[seg][i], stops3[seg + 1][i], Math.max(0, Math.min(1, k))))
    }

    const stops = [...times].sort((a, b) => a - b).map((t) => {
      const rgb = [0, 1, 2].map((i) => sampleArr(cl.c, t, (k) => k[i]) ?? 1)
      const a = sampleArr(cl.a || [], t, (k) => k[0])
      const r3 = rampAt(t)
      const fin = [rgb[0] * base[0] * r3[0], rgb[1] * base[1] * r3[1], rgb[2] * base[2] * r3[2]]
      // HDR 峰值按 ACES 色调映射压回 0..1：Unity 里火焰白点 (8,0.47,0) 经 ACES 会偏成
      // 黄橙色 (1,0.6,0)，多层叠加后再饱和到黄色——这正是 Unity 参考里火焰发黄绿的原因。
      const tone = (x) => {
        const v = Math.max(0, x)
        return Math.max(0, Math.min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)))
      }
      return {
        t: +t.toFixed(4),
        color: hex([tone(fin[0]), tone(fin[1]), tone(fin[2])]),
        a: +Math.max(0, Math.min(1, (a ?? 1) * base[3])).toFixed(4),
        k: 1
      }
    })
    o.gradient = { stops }
    o.colorBaked = 'unity-api'
    changed = true
    objs++
  }
  if (changed) {
    fs.writeFileSync(p, JSON.stringify(eff))
    files++
  }
}
console.log(JSON.stringify({ files, objs }))
