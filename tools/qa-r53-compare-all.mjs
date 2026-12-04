#!/usr/bin/env node
// r53 / ROADMAP P1-5 · 200ms 同刻 A/B 一键验收驱动
// 依赖 qa-r52-silver-grid200.mjs 抓的 r53fix-product / r53fix-legacy 两组帧。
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
const TAGS = ['r53fix-product', 'r53fix-legacy']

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
      '--out', out, '--label', `r53 ${tag} ${g}`], `compare ${tag}/${g}`)
  }
  console.log(`\n=== metrics ${tag} ===`)
  run('py', ['-3', 'tools/qa-r52-silver-metrics.py', '--tag', tag], `metrics ${tag}`)
}

console.log('\n=== A/B 逐位验证 + 逐时刻归因 ===')
run('py', ['-3', 'tools/qa-r53-ab-verify.py'], 'ab-verify')
console.log('\nALL DONE')
