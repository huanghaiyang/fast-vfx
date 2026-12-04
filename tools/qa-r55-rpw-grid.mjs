#!/usr/bin/env node
// r55 / ROADMAP P2-2 · rock_pulsing_wall 200ms 网格取证抓帧：
//   full   25 帧 0.2..5.0（对齐 docs/unity-ref/rock_pulsing_wall_grid200/times.json）
//   idx19  8 帧 0.625..5.0（对齐 docs/unity-ref/rpw_each46/idx19_FX_Paladin_Hit_Magic_M，
//                          与该目录 root 8 帧同次运行共享随机流）
//   idx21  8 帧 0.625..5.0（对齐 docs/unity-ref/rpw_each46/idx21_Smoke_HarsherAlbedo_Alpha_Sandy）
// 复用权威 docs/unity-probe/regression-capture.mjs；EXPECTED_OBJECTS=24。
//
// 用法:
//   node tools/qa-r55-rpw-grid.mjs product
//   node tools/qa-r55-rpw-grid.mjs legacy          # ?legacyZeroSpeedStretch=1（关零速 fallback）
//   EXTRA_QUERY=legacyXxx=1 node ... product      # 任意回退开关
// 产物: tmp-r55/rpw/<TAG>_{full,idx19,idx21}/
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const FULL_TIMES = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'docs/unity-ref/rock_pulsing_wall_grid200/times.json'), 'utf8')
).times
const SOLO_TIMES = [0.625, 1.25, 1.875, 2.5, 3.125, 3.75, 4.375, 5]
const OUT = path.join(ROOT, 'tmp-r55/rpw')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5275/'
const MODE = process.argv[2] || 'product'
const TAG = process.env.TAG || MODE
const EXTRA = MODE === 'legacy'
  ? (process.env.EXTRA_QUERY || 'legacyZeroSpeedStretch=1')
  : (process.env.EXTRA_QUERY || '')
const CAPTURE = path.join(ROOT, 'docs/unity-probe/regression-capture.mjs')

fs.mkdirSync(OUT, { recursive: true })

const groups = [
  { name: 'full', solo: null, times: FULL_TIMES },
  { name: 'idx19', solo: '19', times: SOLO_TIMES },
  { name: 'idx21', solo: '21', times: SOLO_TIMES },
]
const report = { preset: 'rock_pulsing_wall', mode: MODE, tag: TAG, extraQuery: EXTRA,
  baseUrl: BASE, groups: [] }
const t0 = Date.now()

for (const g of groups) {
  const outDir = path.join(OUT, `${TAG}_${g.name}`)
  fs.mkdirSync(outDir, { recursive: true })
  const env = { ...process.env, TIMES: g.times.join(','), EXPECTED_OBJECTS: '24', BASE_URL: BASE }
  if (g.solo) env.SOLO_INDEX = g.solo
  if (EXTRA) env.EXTRA_QUERY = EXTRA
  console.log(`\n=== ${TAG}/${g.name}  SOLO_INDEX=${g.solo || 'none (full)'}  times=${g.times.length}p  EXTRA=${EXTRA || '-'} ===`)
  const r = spawnSync(process.execPath, [CAPTURE, 'rock_pulsing_wall', outDir], {
    env, stdio: 'inherit', cwd: ROOT
  })
  if (r.status !== 0) { console.error(`FAILED ${g.name} exit=${r.status}`); process.exit(2) }
  const pngs = fs.readdirSync(outDir).filter(f => f.endsWith('.png'))
  let same = false
  try {
    const tj = JSON.parse(fs.readFileSync(path.join(outDir, 'times.json'), 'utf8'))
    same = JSON.stringify(tj.times) === JSON.stringify(g.times)
  } catch {}
  console.log(`${TAG}/${g.name}: ${pngs.length} png, timesSame=${same}`)
  if (pngs.length !== g.times.length || !same) {
    console.error('产物数量或时间表不齐，中止'); process.exit(3)
  }
  report.groups.push({ name: g.name, solo: g.solo, outDir: path.relative(ROOT, outDir),
    frames: pngs.length, times: g.times, timesSame: same })
}

report.elapsedSec = +((Date.now() - t0) / 1000).toFixed(1)
fs.writeFileSync(path.join(OUT, `run-${TAG}.json`), JSON.stringify(report, null, 2))
console.log(`\nALL DONE  ${TAG}  ${report.groups.map(g => g.name + '×' + g.frames).join(' + ')}  ${report.elapsedSec}s`)
