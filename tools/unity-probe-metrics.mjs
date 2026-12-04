// 第十五轮：汇总我方抓帧指标（qa-lum + qa-bbox，8 帧最大包络口径），写入 metrics.json。
// 用法：node tools/unity-probe-metrics.mjs <slug>
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const slug = process.argv[2]
if (!slug) throw new Error('usage: node tools/unity-probe-metrics.mjs <slug>')

const ours = path.join(ROOT, `tmp-${slug}-ours`)
const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/unity-presets/effects', `${slug}.vfx.json`), 'utf8'))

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
  for (const d of fs.readdirSync(soloRoot)) {
    if (fs.statSync(path.join(soloRoot, d)).isDirectory()) dirs.push(`solo/${d}`)
  }
}

const frames = 8
const span = doc.duration
const t = Array.from({ length: frames }, (_, i) => +(((i + 1) / frames) * span).toFixed(3))

const result = {
  slug,
  docName: doc.name,
  seed: 1234,
  res: 1024,
  spanSec: span,
  frameTimes: t,
  camera: doc.camera,
  unityReference: null, // 工程被占用，本轮未渲 Unity 参考帧
  ours: {},
}
for (const d of dirs) {
  const abs = path.join(ours, d)
  result.ours[d] = { ...lum(abs), ...bbox(abs) }
}

fs.writeFileSync(path.join(ours, 'metrics.json'), JSON.stringify(result, null, 1))
console.log(JSON.stringify(result.ours, null, 1))
