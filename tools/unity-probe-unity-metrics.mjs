// 第十五轮：汇总 Unity 参考帧指标（qa-lum + qa-bbox，8 帧最大包络口径），写入 docs/unity-probe/holy-unity-metrics.json。
// 用法：node tools/unity-probe-unity-metrics.mjs <slug>
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const slug = process.argv[2] || 'holy_buff_crystals_aoe'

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

// 找到目录内真正放 PNG 的叶子目录（Unity solo 会再套一层以 solo 名命名的子目录）
function leaf(dir) {
  if (!fs.existsSync(dir)) return null
  const here = fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.png'))
  if (here.length) return dir
  for (const sub of fs.readdirSync(dir, { withFileTypes: true })) {
    if (sub.isDirectory()) {
      const r = leaf(path.join(dir, sub.name))
      if (r) return r
    }
  }
  return null
}

const refRoot = path.join(ROOT, 'docs', 'unity-ref')
const out = { slug, cameraBasis: 'cam46 [15.4109,5.9866,48.8013] target [0,-3.26,0] fov46', spanSec: 5, frames: 8, unity: {} }

const fullCam = leaf(path.join(refRoot, `${slug}_cam46`))
const fullAuto = leaf(path.join(refRoot, `${slug}_auto`))
if (fullCam) out.unity['full/cam46'] = { dir: path.relative(ROOT, fullCam), ...lum(fullCam), ...bbox(fullCam) }
if (fullAuto) out.unity['full/auto'] = { dir: path.relative(ROOT, fullAuto), ...lum(fullAuto), ...bbox(fullAuto) }

const soloRoot = path.join(refRoot, `${slug}_solo_cam46`)
if (fs.existsSync(soloRoot)) {
  for (const d of fs.readdirSync(soloRoot)) {
    const abs = path.join(soloRoot, d)
    if (!fs.statSync(abs).isDirectory()) continue
    const leafDir = leaf(abs)
    if (!leafDir) continue
    out.unity[`solo/${d}`] = { dir: path.relative(ROOT, leafDir), ...lum(leafDir), ...bbox(leafDir) }
  }
}

fs.writeFileSync(path.join(ROOT, 'docs', 'unity-probe', 'holy-unity-metrics.json'), JSON.stringify(out, null, 1))
console.log(JSON.stringify(out.unity, null, 1))
