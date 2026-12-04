#!/usr/bin/env node
// r44 · 200ms 绝对时间网格：Unity / Web 同刻出图 + 逐时刻精确比对，一条命令跑完。
//
// 背景：旧 8 帧按各自 span 归一化取相位点（步长 0.625~0.75s），只能看均值，
// 掩盖了发射起始 / flipbook 帧推进 / 曲线相位 / loop 周期等时序语义偏差。
// 本脚本生成一份【绝对秒数时间表】，同时传给 Unity(-vfxTimes) 与 Web(TIMES)，
// 两边都在同一批 t 上 Simulate/seek，再逐时刻精确比对。
// 200ms = 6 × (1/30)，正好落在 Web seekTo 与 Unity Simulate 的整数固定步长上。
//
// 用法: node tools/qa-grid200.mjs <slug> [--unity-only|--ours-only|--compare-only|--dry]
// env: GRID_STEP(0.2) GRID_UNTIL BASE_URL EXPECTED_OBJECTS PREFAB CAM TARGET FOV
//      SKIP_UNITY=1 SKIP_OURS=1 DRY_RUN=1
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const slug = process.argv[2]
const flags = new Set(process.argv.slice(3))
if (!slug) { console.error('usage: node tools/qa-grid200.mjs <slug> [--unity-only|--ours-only|--compare-only|--dry]'); process.exit(1) }

const ROOT = process.cwd()
const STEP = Number(process.env.GRID_STEP || 0.2)
const UNITY_EXE = 'D:/unity-editor/editor/2022.3.62t18/Editor/Tuanjie.exe'
const UNITY_PROJ = 'D:/unity-editor/projects/VFXRef'
const PY = 'D:/ProgramData/anaconda3/python'
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5275/'

// 固定机位（与 docs/unity-ref/*_cam46 参考帧一致；缺的用 env 覆盖）
const CAM = {
  rock_pulsing_wall:     { prefab: 'Rock Pulsing Wall',     cam: '8.0247,4.8148,25.4115', target: '0,0,0',                 fov: 46 },
  holy_trail:            { prefab: 'Holy_Trail',            cam: '9.0909,5.4545,32.8277', target: '0,0,4.04',             fov: 46 },
  silver_shootingstar:   { prefab: 'Silver_ShootingStar',   cam: '1.6173,1.4719,5.3715',  target: '-0.2055,0.3782,-0.4007', fov: 46 },
  blood_cross_explosions:{ prefab: 'Blood_Cross_Explosions',cam: '23.25,13.95,73.625',   target: '0,0,0',                 fov: 46 },
}

// ---- 1. 时间表：按 Unity span 口径 clamp(max(durMax, lifeMax*0.5), 0.3, 6) ----
const apiPath = path.join(ROOT, 'public/unity-presets/unity-api', `${slug}.json`)
if (!fs.existsSync(apiPath)) { console.error('缺 api dump:', apiPath); process.exit(1) }
const api = JSON.parse(fs.readFileSync(apiPath, 'utf8'))
const systems = Array.isArray(api.systems) ? api.systems : []
let dmax = 0, lifeMax = 0
for (const s of systems) {
  dmax = Math.max(dmax, Number(s.duration) || 0)
  const l = s.lifetime
  let lv = 0
  if (typeof l === 'number') lv = l
  else if (l && typeof l === 'object') lv = Number(l.constantMax ?? l.max ?? l.constant ?? l.value ?? 0) || 0
  lifeMax = Math.max(lifeMax, lv)
}
let until = Math.min(6, Math.max(0.3, Math.max(dmax, lifeMax * 0.5)))
if (process.env.GRID_UNTIL) until = Number(process.env.GRID_UNTIL)
const nPts = Math.min(30, Math.floor((until + 1e-9) / STEP))
const times = Array.from({ length: nPts }, (_, k) => +((k + 1) * STEP).toFixed(4))
if (times.length < 2) { console.error('时间表不足 2 点', until, STEP); process.exit(1) }
const csvTimes = times.join(',')
const expected = Number(process.env.EXPECTED_OBJECTS) || systems.length

const cfg = { ...(CAM[slug] || {}),
  prefab: process.env.PREFAB || CAM[slug]?.prefab,
  cam: process.env.CAM || CAM[slug]?.cam,
  target: process.env.TARGET || CAM[slug]?.target,
  fov: Number(process.env.FOV || CAM[slug]?.fov || 46) }

const U = path.join(ROOT, 'docs/unity-ref', `${slug}_grid200`)
const O = path.join(ROOT, 'tmp-r44', `${slug}-grid200-ours`)
const R = path.join(ROOT, 'tmp-r44', `${slug}-grid200-report`)
const TF = path.join(ROOT, 'tmp-r44', `${slug}-grid200-times.json`)
const LOG = path.join(ROOT, 'docs/unity-probe/logs', `${slug}_grid200.log`)
fs.mkdirSync(path.join(ROOT, 'tmp-r44'), { recursive: true })
fs.mkdirSync(R, { recursive: true })

const table = {
  slug, step: STEP, until: +until.toFixed(4), count: times.length, times,
  unitySpan: +Math.min(6, Math.max(0.3, Math.max(dmax, lifeMax * 0.5))).toFixed(4),
  dmax, lifeMax, expectedObjects: expected,
  note: 'absolute seconds; Unity Simulate(t,true,true) / Web seek(t) MUST share this list'
}
fs.writeFileSync(TF, JSON.stringify(table, null, 2))
console.log(`[grid200] ${slug}: span=${table.unitySpan}s -> ${times.length} 点 t=[${times[0]}..${times[times.length - 1]}] step=${STEP}s`)

const wantUnity = !flags.has('--ours-only') && !flags.has('--compare-only') && process.env.SKIP_UNITY !== '1'
const wantOurs = !flags.has('--unity-only') && !flags.has('--compare-only') && process.env.SKIP_OURS !== '1'
const wantCompare = !flags.has('--unity-only') && !flags.has('--ours-only')
const dry = flags.has('--dry') || process.env.DRY_RUN === '1'

function run(label, cmd, args, env) {
  console.log(`\n[grid200] >>> ${label}\n  ${cmd} ${args.join(' ').slice(0, 260)}`)
  if (dry) return 0
  const t0 = Date.now()
  const r = spawnSync(cmd, args, { cwd: ROOT, env, stdio: 'inherit' })
  console.log(`[grid200] <<< ${label} exit=${r.status} ${((Date.now() - t0) / 1000).toFixed(1)}s`)
  return r.status ?? 1
}

// 干净 env：Unity 批处理受代理变量干扰，必须清掉；Web 透传 TIMES。
const clean = { ...process.env }
for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'all_proxy']) delete clean[k]

if (wantUnity) {
  if (!cfg.prefab || !cfg.cam) { console.error('缺机位映射，请用 PREFAB/CAM/TARGET/FOV env 指定'); process.exit(1) }
  if (fs.existsSync(path.join(UNITY_PROJ, 'Temp/TuanjieLockfile'))) {
    console.error('[grid200] Unity 锁存在，跳过 Unity 渲染；用 SKIP_UNITY=1 复用已有帧')
  } else {
    fs.mkdirSync(U, { recursive: true })
    const args = ['-batchmode', '-quit', '-projectPath', UNITY_PROJ,
      '-executeMethod', 'VFXBatchRenderer.RenderAll',
      '-vfxOut', U, '-vfxOnly', cfg.prefab, '-vfxTimes', csvTimes,
      '-vfxRes', '1024', '-vfxCam', cfg.cam, '-vfxTarget', cfg.target,
      '-vfxFov', String(cfg.fov), '-logFile', LOG]
    if (run('Unity 200ms 真值帧', UNITY_EXE, args, clean) !== 0) process.exit(2)
  }
}

if (wantOurs) {
  const env = { ...process.env, TIMES: csvTimes, BASE_URL, EXPECTED_OBJECTS: String(expected) }
  if (run('Web 200ms 抓帧', process.execPath,
    ['docs/unity-probe/regression-capture.mjs', slug, O], env) !== 0) process.exit(3)
}

if (wantCompare) {
  // 三份时间表逐项校验：任何一处不一致都不能算「精确比对」
  if (fs.existsSync(path.join(U, 'times.json')) && fs.existsSync(path.join(O, 'times.json'))) {
    const tu = JSON.parse(fs.readFileSync(path.join(U, 'times.json'), 'utf8')).times
    const to = JSON.parse(fs.readFileSync(path.join(O, 'times.json'), 'utf8')).times
    const same = tu.length === times.length && to.length === times.length &&
      times.every((t, i) => Math.abs(t - tu[i]) < 1e-6 && Math.abs(t - to[i]) < 1e-6)
    console.log('[grid200] 时间表同刻校验:', same ? 'PASS (Unity/Web/权威 三者逐项一致)' : 'FAIL')
    if (!same) { console.error('  Unity:', tu.slice(0, 4), ' Web:', to.slice(0, 4), ' 权威:', times.slice(0, 4)); process.exit(4) }
  } else {
    console.log('[grid200] 时间表同刻校验: SKIP（Unity/Web 目录缺 times.json，--compare-only 场景）')
  }
  if (run('逐时刻精确比对', PY,
    ['tools/qa-grid200-compare.py', '--unity', U, '--ours', O, '--times', TF, '--out', R, '--label', slug],
    process.env) !== 0) process.exit(5)
}

console.log(`\n[grid200] DONE ${slug}\n  Unity : ${U}\n  Web   : ${O}\n  Report: ${R}`)
