#!/usr/bin/env node
// r52 / ROADMAP P1-2 · 在 r51 新基线（ImageBitmap premultiplyAlpha='none'）下重抓
// silver_shootingstar 的 200ms 绝对时间网格：全幅 + idx6/idx10/idx12 逐层 solo。
//
// 为什么要重抓：r51 的修复是「全库级解码上传语义」，所有走 ImageBitmap 的贴图可见 alpha
// 轮廓都变了，r49 的 t=2.0 逐层快照（修复前）按 ROADMAP §0 / P0-1 已不能作验收依据。
//
// 口径：复用权威 docs/unity-probe/regression-capture.mjs（与 r51 holy 完全一致），
// 串行 4 次调用；双边共用 tmp-r44/holy_trail-grid200-times.json 的 30 点权威时间表。
// Unity 真值：docs/unity-ref/silver_shootingstar_solo_grid200/（r50 补，30 全幅 + 3×30 solo）。
//
// 用法:
//   node tools/qa-r52-silver-grid200.mjs product
//   node tools/qa-r52-silver-grid200.mjs legacy          # ?legacyBitmapPremul=1 修复前 A/B
//   EXTRA_QUERY=legacyXxx=1 node ... product            # 任意回退开关
// 产物: tmp-r52/silver/<TAG>_{full,idx06,idx10,idx12}/ 各 30 PNG + times.json
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const TIMES_FILE = path.join(ROOT, 'tmp-r44/holy_trail-grid200-times.json')
const TIMES = JSON.parse(fs.readFileSync(TIMES_FILE, 'utf8')).times
const OUT = path.join(ROOT, 'tmp-r52/silver')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5275/'
const MODE = process.argv[2] || 'product'
const TAG = process.env.TAG || MODE
const EXTRA = MODE === 'legacy'
  ? (process.env.EXTRA_QUERY || 'legacyBitmapPremul=1')
  : (process.env.EXTRA_QUERY || '')
const CAPTURE = path.join(ROOT, 'docs/unity-probe/regression-capture.mjs')

fs.mkdirSync(OUT, { recursive: true })

const groups = [
  { name: 'full', solo: null },
  { name: 'idx06', solo: '6' },
  { name: 'idx10', solo: '10' },
  { name: 'idx12', solo: '12' },
]
const report = { preset: 'silver_shootingstar', mode: MODE, tag: TAG, extraQuery: EXTRA,
  baseUrl: BASE, times: TIMES, groups: [] }
const t0 = Date.now()

for (const g of groups) {
  const outDir = path.join(OUT, `${TAG}_${g.name}`)
  fs.mkdirSync(outDir, { recursive: true })
  const env = { ...process.env, TIMES: TIMES.join(','), EXPECTED_OBJECTS: '14', BASE_URL: BASE }
  if (g.solo) env.SOLO_INDEX = g.solo
  if (EXTRA) env.EXTRA_QUERY = EXTRA
  console.log(`\n=== ${TAG}/${g.name}  SOLO_INDEX=${g.solo || 'none (full)'}  EXTRA=${EXTRA || '-'} ===`)
  const r = spawnSync(process.execPath, [CAPTURE, 'silver_shootingstar', outDir], {
    env, stdio: 'inherit', cwd: ROOT
  })
  if (r.status !== 0) { console.error(`FAILED ${g.name} exit=${r.status}`); process.exit(2) }
  const pngs = fs.readdirSync(outDir).filter(f => f.endsWith('.png'))
  let same = false
  try {
    const tj = JSON.parse(fs.readFileSync(path.join(outDir, 'times.json'), 'utf8'))
    same = JSON.stringify(tj.times) === JSON.stringify(TIMES)
  } catch {}
  console.log(`${TAG}/${g.name}: ${pngs.length} png, timesSame=${same}`)
  if (pngs.length !== TIMES.length || !same) {
    console.error('产物数量或时间表不齐，中止'); process.exit(3)
  }
  report.groups.push({ name: g.name, solo: g.solo, outDir: path.relative(ROOT, outDir),
    frames: pngs.length, timesSame: same })
}

report.elapsedSec = +((Date.now() - t0) / 1000).toFixed(1)
fs.writeFileSync(path.join(OUT, `run-${TAG}.json`), JSON.stringify(report, null, 2))
console.log(`\nALL DONE  ${TAG}  ${report.groups.length} groups × ${TIMES.length} frames  ${report.elapsedSec}s`)
