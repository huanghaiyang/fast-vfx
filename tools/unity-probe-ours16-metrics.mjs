// 第十六轮：位置链修复后我方按 Unity 对齐时间基（span 5.00s）重抓 8 帧指标，写入 ours16/metrics16.json。
// 用法：node tools/unity-probe-ours16-metrics.mjs <slug>
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const slug = process.argv[2] || 'holy_buff_crystals_aoe'
const ours = path.join(ROOT, `tmp-${slug}-ours16`)
const frames = 8
const span = 5.0
const t = Array.from({ length: frames }, (_, i) => +(((i + 1) / frames) * span).toFixed(3))

function lum(dir) {
  const out = execSync(`python tools/qa-lum.py "${dir}"`, { cwd: ROOT, encoding: 'utf8' })
  const m = /meanLum=([0-9.]+).*brightFrac>60=([0-9.]+)/.exec(out)
  return { meanLum: m ? +m[1] : null, bright60: m ? +m[2] : null }
}
function bbox(dir) {
  const out = execSync(`python tools/qa-bbox.py "${dir}"`, { cwd: ROOT, encoding: 'utf8' })
  const m = /maskFrac=([0-9.]+) maskMean=([0-9.]+) peak=([0-9.]+) bboxW=([0-9.]+) bboxH=([0-9.]+)/.exec(out)
  return m
    ? { cover: +m[1], maskMean: +m[2], peak: +m[3], bboxW: +m[4], bboxH: +m[5] }
    : { cover: null, maskMean: null, peak: null, bboxW: null, bboxH: null }
}

const dirs = ['full']
const soloRoot = path.join(ours, 'solo')
if (fs.existsSync(soloRoot)) {
  for (const d of fs.readdirSync(soloRoot)) if (fs.statSync(path.join(soloRoot, d)).isDirectory()) dirs.push(`solo/${d}`)
}

const result = { slug, seed: 1234, res: 1024, spanSec: span, frameTimes: t, basis: '对齐 Unity 实测 span=5.00s（r16 位置链修复后）', ours: {} }
for (const d of dirs) {
  const abs = path.join(ours, d)
  result.ours[d] = { ...lum(abs), ...bbox(abs) }
}
fs.writeFileSync(path.join(ours, 'metrics16.json'), JSON.stringify(result, null, 1))
console.log(JSON.stringify(result.ours, null, 1))
