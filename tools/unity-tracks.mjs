// 补全 Unity 特效的「轨道」与「k 帧」：
// unity-api/*.json 里每个系统都带着 Unity AnimationCurve 的完整键（含进出切线）与 Gradient 的
// 颜色键/透明度键，但建库时只被压成 2 点的 sizeCurve 与一条采样后的 gradient。
// 这里把原始轨道原样写回 effects/*.vfx.json 的 obj.overLife，并按 Hermite 切线把 sizeCurve
// 重采样成更贴近 Unity 曲线的 points（可视化与采样都更准）。
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = 'public/unity-presets'
const API_DIR = join(ROOT, 'unity-api')
const FX_DIR = join(ROOT, 'effects')
const DRY = process.argv.includes('--dry')

const parseLoose = (src) =>
  JSON.parse(src.replace(/-?Infinity/g, 'null').replace(/\bNaN\b/g, 'null'))

// Unity AnimationCurve：t 归一到 [0,1]，Hermite 插值（切线是 Unity 的 in/out slope）
function hermite(keys, t) {
  if (!keys.length) return 1
  if (t <= keys[0][0]) return keys[0][1]
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1][1]
  let i = 0
  while (i < keys.length - 1 && t > keys[i + 1][0]) i++
  const [t0, v0, , out0] = keys[i]
  const [t1, v1, in1] = keys[i + 1]
  const dt = Math.max(1e-6, t1 - t0)
  const u = (t - t0) / dt
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1
  const h10 = u ** 3 - 2 * u ** 2 + u
  const h01 = -2 * u ** 3 + 3 * u ** 2
  const h11 = u ** 3 - u ** 2
  return h00 * v0 + h10 * dt * (out0 || 0) + h01 * v1 + h11 * dt * (in1 || 0)
}

const SAMPLES = 17
const norm = (k) => [k[0], k[1], k[2] || 0, k[3] || 0]

let fxFiles = 0, objs = 0, resampled = 0, noApi = 0

// api 文件名与 effects 文件名不一定同名（"1) Character Speed Buff Loop" → api 叫
// 1_character_speed_buff_loop，effects 叫 character_speed_buff_loop）。只按文件名配对会
// 静默跳过，这些特效就永远没有 overLife 轨道。这里补一条"按 prefab 显示名回退"的路径。
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1] || ''
const key = (s) => String(s || '').replace(/\.prefab$/i, '').replace(/^\s*\d+\)\s*/, '').replace(/[^a-z0-9]+/gi, '').toLowerCase()
const apiByName = new Map()
for (const f of readdirSync(API_DIR)) {
  if (!f.endsWith('.json')) continue
  try {
    const raw = readFileSync(join(API_DIR, f), 'utf8')
    const prefab = (raw.match(/"prefab":\s*"([^"]*)"/) || [])[1] || ''
    const base = prefab.replace(/\\/g, '/').split('/').pop() || ''
    apiByName.set(key(base), join(API_DIR, f))
    apiByName.set(key(f.replace(/\.json$/, '')), join(API_DIR, f))
  } catch {}
}

for (const f of readdirSync(FX_DIR)) {
  if (!f.endsWith('.vfx.json')) continue
  const slug = f.replace(/\.vfx\.json$/, '')
  if (ONLY && slug !== ONLY) continue
  const fx = JSON.parse(readFileSync(join(FX_DIR, f), 'utf8'))
  let apiPath = join(API_DIR, slug + '.json')
  if (!existsSync(apiPath)) {
    const hit = apiByName.get(key(fx.name)) || apiByName.get(key(slug))
    if (!hit) { noApi++; continue }
    apiPath = hit
  }
  const api = parseLoose(readFileSync(apiPath, 'utf8'))
  const byName = new Map((api.systems || []).map((s) => [s.name, s]))
  for (const o of fx.objects || []) {
    const s = byName.get(String(o.name))
    if (!s) continue
    objs++
    const size = s.sizeOL && s.sizeOL.keys && s.sizeOL.keys.length
      ? { mode: s.sizeOL.mode ?? 0, mult: s.sizeOL.mult ?? 1, keys: s.sizeOL.keys.map(norm) }
      : null
    const color = s.colorOL && s.colorOL.grad
      ? { mode: s.colorOL.mode ?? 0, colorKeys: s.colorOL.grad.c || [], alphaKeys: s.colorOL.grad.a || [] }
      : null
    const rot = s.rotOL && (s.rotOL.keys || []).length
      ? { mode: s.rotOL.mode ?? 0, mult: s.rotOL.mult ?? 1, keys: s.rotOL.keys.map(norm) }
      : null
    o.overLife = { size, color, rot }

    // sizeCurve 目前只有起止两点、且丢掉了切线；按 Hermite 重采样成 17 点贴合 Unity 曲线
    if (size && size.mode === 1) {
      const keysT = size.keys.map((k) => [k[0], k[1], k[2], k[3]])
      const pts = []
      for (let i = 0; i < SAMPLES; i++) {
        const t = i / (SAMPLES - 1)
        pts.push({ t: Number(t.toFixed(4)), v: Number((hermite(keysT, t) * size.mult).toFixed(5)) })
      }
      o.sizeCurve = { points: pts }
      resampled++
    }
  }
  fxFiles++
  if (!DRY) writeFileSync(join(FX_DIR, f), JSON.stringify(fx, null, 2))
}
console.log(JSON.stringify({ fxFiles, objs, resampled, dry: DRY }))
