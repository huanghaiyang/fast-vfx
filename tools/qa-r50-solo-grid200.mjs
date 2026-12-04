#!/usr/bin/env node
// r50 / ROADMAP P5-5 + P5-6 · 补 Unity 200ms「逐层 solo」真值
//
// 用途：现有 idx17 / silver solo 参考帧是 r44 前「8 帧均值/相位」旧口径、无绝对时刻，
// 不能做 200ms 同刻验收。本脚本驱动 VFXBatchRenderer.RenderAll 的
//   -vfxTimes 0.2..6.0  +  -vfxSoloIndex <idx 列表>
// 一次输出：根目录全幅 30 帧 + outDir/idxNN_<name>/ 逐层 30 帧 + times.json。
//
// 纪律：不改 src / 不改 Unity 资产 / 不覆盖已有 *_grid200 全幅基线（输出走新目录）。
// 用法:
//   node tools/qa-r50-solo-grid200.mjs holy_trail           # P5-5 (-vfxSoloIndex 17)
//   node tools/qa-r50-solo-grid200.mjs silver_shootingstar  # P5-6 (-vfxSoloIndex 6,10,12)
//   node tools/qa-r50-solo-grid200.mjs <slug> --dry          # 只打印命令
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const slug = process.argv[2]
const dry = process.argv.includes('--dry') || process.env.DRY_RUN === '1'
if (!slug) { console.error('usage: node tools/qa-r50-solo-grid200.mjs <slug> [--dry]'); process.exit(1) }

const ROOT = process.cwd()
const UNITY_EXE = 'D:/unity-editor/editor/2022.3.62t18/Editor/Tuanjie.exe'
const UNITY_PROJ = 'D:/unity-editor/projects/VFXRef'
const LOCK = path.join(UNITY_PROJ, 'Temp', 'TuanjieLockfile')

// 机位映射与 tools/qa-grid200.mjs 的 CAM 表逐位一致（Unity 原始值，未做 r47 手性取反）
const CFG = {
  holy_trail: {
    prefab: 'Holy_Trail', cam: '9.0909,5.4545,32.8277', target: '0,0,4.04', fov: 46,
    solo: [17], out: 'holy_trail_solo_grid200',
    baseline: 'holy_trail_grid200', baselinePrefix: 'holy_trail'
  },
  silver_shootingstar: {
    prefab: 'Silver_ShootingStar', cam: '1.6173,1.4719,5.3715',
    target: '-0.2055,0.3782,-0.4007', fov: 46,
    solo: [6, 10, 12], out: 'silver_shootingstar_solo_grid200',
    baseline: null, baselinePrefix: 'silver_shootingstar'
  }
}
const cfg = CFG[slug]
if (!cfg) { console.error('未配置 slug:', slug, '可用:', Object.keys(CFG)); process.exit(1) }

const STEP = 0.2, UNTIL = 6.0
const times = Array.from({ length: Math.round(UNTIL / STEP) }, (_, k) => +((k + 1) * STEP).toFixed(4))
const csvTimes = times.join(',')
const U = path.join(ROOT, 'docs', 'unity-ref', cfg.out)
const LOG = path.join(ROOT, 'docs', 'unity-probe', 'logs', `${cfg.out}.log`)
fs.mkdirSync(U, { recursive: true })
fs.mkdirSync(path.dirname(LOG), { recursive: true })

if (fs.existsSync(LOCK)) {
  console.error('[P5] Unity 工程锁存在，中止（不自动删锁）:', LOCK); process.exit(2)
}

const clean = { ...process.env }
for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'all_proxy']) delete clean[k]

const args = ['-batchmode', '-quit', '-projectPath', UNITY_PROJ,
  '-executeMethod', 'VFXBatchRenderer.RenderAll',
  '-vfxOut', U, '-vfxOnly', cfg.prefab, '-vfxTimes', csvTimes,
  '-vfxRes', '1024', '-vfxCam', cfg.cam, '-vfxTarget', cfg.target,
  '-vfxFov', String(cfg.fov), '-vfxSoloIndex', cfg.solo.join(','),
  '-logFile', LOG]
console.log('[P5] slug =', slug, ' soloIndex =', cfg.solo.join(','), ' ->', U)
console.log('[P5] 时间表', times.length, '点 t=[' + times[0] + '..' + times[times.length - 1] + '] step=' + STEP)
console.log('[P5] 命令:', UNITY_EXE, args.join(' '))
if (dry) { console.log('[P5] DRY RUN 退出'); process.exit(0) }

const t0 = Date.now()
const r = spawnSync(UNITY_EXE, args, { cwd: ROOT, env: clean, stdio: 'ignore' })
console.log('[P5] Unity 启动器 exit=', r.status, ((Date.now() - t0) / 1000).toFixed(1) + 's')

const countPng = (dir) => {
  try { return fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.png')).length } catch { return 0 }
}
const sleep1s = () => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000) } catch { /* noop */ } }

let ok = false, snap = null
for (let w = 0; w < 600; w++) {
  const dirs = fs.readdirSync(U)
    .filter(d => /^idx\d+_/.test(d) && fs.statSync(path.join(U, d)).isDirectory())
  const rootN = countPng(U)
  const subN = dirs.map(d => ({ dir: d, png: countPng(path.join(U, d)) }))
  const lockGone = !fs.existsSync(LOCK)
  snap = { rootN, subN, lockGone, hasTimes: fs.existsSync(path.join(U, 'times.json')) }
  if (rootN >= times.length && dirs.length >= cfg.solo.length &&
      subN.every(x => x.png >= times.length) && snap.hasTimes && lockGone) { ok = true; break }
  if (w % 30 === 0) console.log('  等待 ' + w + 's', JSON.stringify(snap))
  sleep1s()
}
console.log('[P5] 输出校验:', ok ? 'PASS' : 'FAIL', JSON.stringify(snap))

// 同刻口径校验：times.json 必须与权威时间表逐项一致
let timesSame = false
const tp = path.join(U, 'times.json')
if (fs.existsSync(tp)) {
  const tu = JSON.parse(fs.readFileSync(tp, 'utf8')).times
  timesSame = tu.length === times.length && times.every((t, i) => Math.abs(t - tu[i]) < 1e-6)
  console.log('[P5] times.json 同刻校验:', timesSame ? 'PASS' : 'FAIL', 'Unity 前 4 =', tu.slice(0, 4))
}

// 全幅复现校验：新目录的根全幅帧必须与 r44 已有 200ms 基线逐位一致（证明机位/网格可复现）
let baseline = null
if (cfg.baseline) {
  const oldU = path.join(ROOT, 'docs', 'unity-ref', cfg.baseline)
  let same = 0, diff = 0, missing = 0
  for (let i = 0; i < times.length; i++) {
    const fn = `${cfg.baselinePrefix}_${String(i).padStart(2, '0')}.png`
    const a = path.join(oldU, fn), b = path.join(U, fn)
    if (!fs.existsSync(a) || !fs.existsSync(b)) { missing++; continue }
    if (fs.readFileSync(a).equals(fs.readFileSync(b))) same++; else diff++
  }
  baseline = { dir: oldU, same, diff, missing }
  console.log('[P5] 全幅逐位复现 vs r44 基线:', JSON.stringify(baseline))
}

const summary = {
  slug, generated: new Date().toISOString(),
  unityExe: UNITY_EXE, project: UNITY_PROJ,
  prefab: cfg.prefab, cam: cfg.cam, target: cfg.target, fov: cfg.fov,
  soloIndex: cfg.solo, times, step: STEP, framesExpected: times.length,
  unityExit: r.status, elapsedSec: +((Date.now() - t0) / 1000).toFixed(1),
  outputDir: U, logFile: LOG, verify: { ...snap, timesSame, baseline }, pass: ok && timesSame
}
fs.writeFileSync(path.join(U, 'run.json'), JSON.stringify(summary, null, 2))
console.log('[P5] run.json ->', path.join(U, 'run.json'))
if (!summary.pass) { console.error('[P5] 未通过校验，见 run.json'); process.exit(3) }
console.log('[P5] DONE')
