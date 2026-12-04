// 把 unity-api/<slug>.json 的 c_MainAlphaChannel 补进 effects/<slug>.vfx.json 的 mat.alphaCh。
// 只做「缺字段才补」的加法，不覆盖任何已有的手工 patch。
// unity-api 里含 Infinity（非法 JSON），读之前先做 token 替换。
// 用法：node tools/patch-alpha-ch.mjs [--dry]
import fs from 'node:fs'
import path from 'node:path'

const ROOT = 'public/unity-presets'
const dry = process.argv.includes('--dry')
const apiDir = path.join(ROOT, 'unity-api')
const fxDir = path.join(ROOT, 'effects')

const readJson = (p) => {
  const raw = fs.readFileSync(p, 'utf8')
  // 只替换值位置的 Infinity / NaN，字符串里出现的原样保留（这里本来也没有）
  const fixed = raw.replace(/(-?)Infinity/g, (_, neg) => (neg ? '-1e9' : '1e9')).replace(/\bNaN\b/g, 'null')
  return JSON.parse(fixed)
}

const files = fs.readdirSync(apiDir).filter((f) => f.endsWith('.json'))
let patched = 0
let noop = 0
let missing = 0

for (const f of files) {
  const api = readJson(path.join(apiDir, f))
  const fxPath = path.join(fxDir, f.replace(/\.json$/, '.vfx.json'))
  if (!fs.existsSync(fxPath)) { missing++; continue }
  const fx = readJson(fxPath)

  const systems = api.systems || api.objects || []
  const objects = fx.objects || fx.systems || []
  let changed = false

  objects.forEach((obj, i) => {
    if (!obj?.mat) return
    if (Array.isArray(obj.mat.alphaCh)) return // 已有人工值，绝不动
    const ch = systems[i]?.mats?.[0]?.c_MainAlphaChannel
    if (!Array.isArray(ch)) return
    obj.mat.alphaCh = ch.map((v) => Number(v) || 0)
    changed = true
  })

  if (changed) {
    patched++
    if (!dry) fs.writeFileSync(fxPath, JSON.stringify(fx, null, 2))
  } else noop++
}

console.log(`unity-api ${files.length} 套：补 alphaCh ${patched}，无需改 ${noop}，缺 effect ${missing}${dry ? '（dry-run）' : ''}`)
