#!/usr/bin/env node
// r52 / ROADMAP P1-2 · 200ms 同刻 A/B 一键验收驱动
//
// 依赖（先跑 qa-r52-silver-grid200.mjs 抓两组帧）：
//   tmp-r52/silver/r52fix-product_{full,idx06,idx10,idx12}/  ×30
//   tmp-r52/silver/r52fix-legacy_{full,idx06,idx10,idx12}/   ×30
// 串行调用权威 qa-grid200-compare.py（8 组）→ qa-r52-silver-metrics.py（2 组）
// → qa-r52-ab-verify.py（逐位吻合 + 逐时刻 score 归因）。
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const OUT = path.join(ROOT, 'tmp-r52/silver')
const BASE = 'docs/unity-ref/silver_shootingstar_solo_grid200'
const TIMES = 'tmp-r44/holy_trail-grid200-times.json'
const UNITY = {
  full: BASE,
  idx06: path.join(BASE, 'idx06_Clair_Smoke_Galaxy'),
  idx10: path.join(BASE, 'idx10_StarFlareImpact1_soft'),
  idx12: path.join(BASE, 'idx12_Clair_Coaster_Offset'),
}
const TAGS = ['r52fix-product', 'r52fix-legacy']

function run(cmd, args, label) {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit' })
  if (r.status !== 0) { console.error(`FAILED ${label} exit=${r.status}`); process.exit(2) }
}

for (const tag of TAGS) {
  for (const g of Object.keys(UNITY)) {
    const ours = path.join(OUT, `${tag}_${g}`)
    if (!fs.existsSync(ours)) { console.error(`缺帧目录 ${ours}`); process.exit(3) }
    const out = path.join(OUT, `cmp-${tag}-${g}`)
    console.log(`\n=== compare ${tag}/${g} ===`)
    run('py', ['-3', 'tools/qa-grid200-compare.py',
      '--unity', UNITY[g], '--ours', ours, '--times', TIMES,
      '--out', out, '--label', `r52 ${tag} ${g}`], `compare ${tag}/${g}`)
  }
  console.log(`\n=== metrics ${tag} ===`)
  run('py', ['-3', 'tools/qa-r52-silver-metrics.py', '--tag', tag], `metrics ${tag}`)
}

console.log('\n=== A/B 逐位验证 + 逐时刻归因 ===')
run('py', ['-3', 'tools/qa-r52-ab-verify.py'], 'ab-verify')
console.log('\nALL DONE')
