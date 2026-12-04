// r43 统一回归门禁：一次跑完 多 preset × 多 variant 的抓帧。
//
// 口径：1024² / 8 帧 / seed=1234 / cam46 / 七指标（抓帧由 regression-capture.mjs 负责）。
// 本脚本本身【不启动 Chrome / CDP、不跑 npm run build】，只串行调用已有的抓帧脚本。
//
// 用法：
//   node tools/qa-r43-gate.mjs
//   DRY_RUN=1 node tools/qa-r43-gate.mjs
//   PRESETS=rock_pulsing_wall VARIANTS='base:,tile:legacyTileAtlas=1' node tools/qa-r43-gate.mjs
//
// 环境变量：
//   BASE_URL          默认 http://127.0.0.1:5275/（透传给抓帧脚本）
//   PRESETS           逗号分隔 slug，默认 6 个 r43 回归 preset
//   EXPECTED_OBJECTS  逗号分隔数字（与 PRESETS 一一对应）或单一值应用到全部；
//                     不设置时按 public/unity-presets/unity-api/<slug>.json 的 systems 长度自动推断（优先）
//   VARIANTS          name:EXTRA_QUERY 列表，逗号分隔；query 为空 = 默认新修复。
//                     默认 base:,tile:legacyTileAtlas=1,stretch:legacyZeroSpeedStretch=1,
//                           mesh:legacyMeshDecal=1,soft:legacySoftSize=1
//   GATE_OUT          输出根目录，默认 tmp-r43/gate（相对项目根）
//   DRY_RUN=1         只打印将执行的命令，不创建目录、不写 index.json、不抓帧
//   SOLO_INDEX        可选，透传给抓帧脚本（不设置时显式清除，避免遗留环境变量污染整批）
//
// 安全约束：只允许用 fs.rmSync 删除 GATE_OUT 下本次要写的具体子目录；
//           GATE_OUT 必须在项目根内，且不得落在 docs/ dist/ tmp-r42/ src/ public/ vendor/ 等目录。

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..')
const CAPTURE_DISPLAY = 'docs/unity-probe/regression-capture.mjs'
const CAPTURE = path.join('docs', 'unity-probe', 'regression-capture.mjs')
const CAPTURE_ABS = path.resolve(PROJECT_ROOT, CAPTURE)
const DEFAULT_PRESETS = [
  'embers', 'vortex', 'blood_cross_explosions',
  'rock_pulsing_wall', 'holy_trail', 'silver_shootingstar',
]
const DEFAULT_VARIANTS = 'base:,tile:legacyTileAtlas=1,stretch:legacyZeroSpeedStretch=1,mesh:legacyMeshDecal=1,soft:legacySoftSize=1'
const NAME_RE = /^[A-Za-z0-9_-]+$/

const log = (...a) => console.log(...a)
const fail = (msg) => { console.error('[gate] 配置错误：' + msg); process.exit(2) }

// ---------- 配置解析 ----------
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5275/'
const DRY_RUN = process.env.DRY_RUN === '1'
const GATE_OUT_ARG = process.env.GATE_OUT || 'tmp-r43/gate'

function parseList(raw) {
  return raw.split(',').map(s => s.trim()).filter(Boolean)
}

const presets = parseList(process.env.PRESETS || DEFAULT_PRESETS.join(','))
if (!presets.length) fail('PRESETS 为空')
for (const slug of presets) {
  if (!NAME_RE.test(slug)) fail(`PRESETS 含非法 slug ${JSON.stringify(slug)}（只允许字母/数字/_/-，禁止路径分隔符）`)
}

const variantsRaw = parseList(process.env.VARIANTS || DEFAULT_VARIANTS)
if (!variantsRaw.length) fail('VARIANTS 为空')
const variants = variantsRaw.map((item, i) => {
  const p = item.indexOf(':')
  if (p < 0) fail(`VARIANTS 项 ${JSON.stringify(item)} 缺少 ":"（应形如 name:EXTRA_QUERY，空 query 写作 name:）`)
  const name = (item.slice(0, p).trim() || `v${i}`)
  const query = item.slice(p + 1).trim()
  if (!NAME_RE.test(name)) fail(`VARIANTS 名字 ${JSON.stringify(name)} 非法（只允许字母/数字/_/-）`)
  return { name, query }
})
const seenVariant = new Set()
for (const v of variants) {
  if (seenVariant.has(v.name)) fail(`VARIANTS 名字重复：${v.name}（会导致帧目录互相覆盖）`)
  seenVariant.add(v.name)
}

// ---------- 输出目录安全校验 ----------
const GATE_OUT = path.resolve(PROJECT_ROOT, GATE_OUT_ARG)
const relRoot = path.relative(PROJECT_ROOT, GATE_OUT)
if (!relRoot || relRoot.startsWith('..') || path.isAbsolute(relRoot)) {
  fail(`GATE_OUT 必须位于项目根 ${PROJECT_ROOT} 之内，当前=${GATE_OUT}`)
}
const FORBIDDEN = ['docs', 'dist', 'tmp-r42', 'src', 'public', 'vendor', 'node_modules', '.git']
const firstSeg = relRoot.split(path.sep)[0].toLowerCase()
if (FORBIDDEN.includes(firstSeg)) {
  fail(`GATE_OUT 不得落在 ${FORBIDDEN.join(' / ')} 下，当前=${relRoot}`)
}

// 严格校验：只允许删除 GATE_OUT 的【直接子目录】，且必须与本次 case 的 <preset>-<variant> 完全同名。
function assertSafeCaseDir(target, expectedRel) {
  const rel = path.relative(GATE_OUT, target)
  if (!rel || rel !== expectedRel || rel.startsWith('..') || path.isAbsolute(rel) ||
      rel.includes(path.sep) || rel.includes('/') || !NAME_RE.test(rel.replace(/-/g, ''))) {
    fail(`拒绝删除非本次 case 的目录：${target}（期望 ${expectedRel}）`)
  }
  return rel
}

// ---------- EXPECTED_OBJECTS：优先自动推断，env 仅作覆盖 ----------
function inferObjects(slug) {
  const f = path.join(PROJECT_ROOT, 'public', 'unity-presets', 'unity-api', `${slug}.json`)
  if (!fs.existsSync(f)) return null
  try {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'))
    return Array.isArray(j.systems) ? j.systems.length : null
  } catch { return null }
}

const envExp = process.env.EXPECTED_OBJECTS
let expList
let expSource
if (envExp && envExp.trim()) {
  expList = parseList(envExp).map(Number)
  if (expList.some(n => !Number.isInteger(n) || n <= 0)) fail('EXPECTED_OBJECTS 必须是正整数')
  if (expList.length === 1) expList = presets.map(() => expList[0])
  if (expList.length !== presets.length) fail(`EXPECTED_OBJECTS 有 ${expList.length} 个值，但 PRESETS 有 ${presets.length} 个（须一一对应，或用单一值应用到全部）`)
  expSource = 'env'
} else {
  expList = presets.map(inferObjects)
  expSource = 'auto'
  const missing = presets.filter((_, i) => expList[i] === null)
  if (missing.length) fail(`以下 preset 无法从 public/unity-presets/unity-api/<slug>.json 推断 systems 长度：${missing.join(', ')}；请用 EXPECTED_OBJECTS 显式指定`)
}

// ---------- 计划 ----------
const cases = []
for (const v of variants) {
  for (let i = 0; i < presets.length; i++) {
    const slug = presets[i]
    const dirRel = `${slug}-${v.name}`
    const dirAbs = path.resolve(GATE_OUT, dirRel)
    assertSafeCaseDir(dirAbs, dirRel)
    cases.push({
      preset: slug,
      variant: v.name,
      query: v.query,
      objects: expList[i],
      objectsSource: expSource,
      dirRel,
      frameDirRel: path.join(GATE_OUT_ARG, dirRel).split(path.sep).join('/'),
      frameDirAbs: dirAbs,
    })
  }
}

log('='.repeat(96))
log(`[gate] r43 统一回归门禁  ${DRY_RUN ? 'DRY_RUN（只打印命令）' : '实际抓帧'}`)
log(`[gate] BASE_URL   = ${BASE_URL}`)
log(`[gate] GATE_OUT   = ${GATE_OUT_ARG}  (abs: ${GATE_OUT})`)
log(`[gate] PRESETS    = ${presets.join(', ')}`)
log(`[gate] VARIANTS   = ${variants.map(v => `${v.name}:${v.query || '(默认新修复)'}`).join('  ')}`)
log(`[gate] OBJECTS    = ${presets.map((s, i) => `${s}=${expList[i]}`).join(', ')}   [来源: ${expSource}]`)
log(`[gate] 共 ${cases.length} 个 case（${presets.length} preset × ${variants.length} variant），每个 8 帧`)
log('='.repeat(96))

if (!fs.existsSync(CAPTURE_ABS)) fail(`抓帧脚本不存在：${CAPTURE_ABS}`)

function childEnv(c) {
  const env = { ...process.env }
  env.BASE_URL = BASE_URL
  env.EXPECTED_OBJECTS = String(c.objects)
  env.EXTRA_QUERY = c.query          // 空串 => 抓帧脚本不追加 & 开关
  if (process.env.SOLO_INDEX) env.SOLO_INDEX = process.env.SOLO_INDEX
  else delete env.SOLO_INDEX          // 防止遗留 SOLO_INDEX 把整批变成 solo 抓帧
  return env
}

function cmdPreview(c) {
  // 单引号包住值，避免 EXTRA_QUERY 里的 & / = 被 shell 误解析（预览命令可直接复制执行）
  const q = (s) => `'${String(s).replace(/'/g, "'\\''")}'`
  const envStr = `BASE_URL=${q(BASE_URL)} EXPECTED_OBJECTS=${q(c.objects)} EXTRA_QUERY=${q(c.query)}`
  return `env ${envStr} node ${CAPTURE_DISPLAY} ${c.preset} ${c.frameDirRel}`
}

if (DRY_RUN) {
  cases.forEach((c, i) => {
    log(`[DRY_RUN ${String(i + 1).padStart(2, '0')}/${cases.length}] ${c.preset} / ${c.variant}  objects=${c.objects}  query=${c.query || '(空)'}`)
    log(`    ${cmdPreview(c)}`)
    log(`    将覆盖目录: ${c.frameDirRel}  (仅在非 DRY_RUN 时执行 fs.rmSync)`)
  })
  log('-'.repeat(96))
  log(`[gate] DRY_RUN 结束：共 ${cases.length} 条命令；未创建目录、未写 index.json、未启动 Chrome/CDP。`)
  process.exit(0)
}

fs.mkdirSync(GATE_OUT, { recursive: true })
const results = []
const t0 = Date.now()

for (let i = 0; i < cases.length; i++) {
  const c = cases[i]
  const tag = `[${String(i + 1).padStart(2, '0')}/${cases.length}]`
  log(`${tag} ▶ ${c.preset} / ${c.variant}  (objects=${c.objects}, query=${c.query || '默认新修复'})`)

  // 覆盖旧目录：只删本次要写的这一个直接子目录，且已通过 assertSafeCaseDir 严格校验。
  if (fs.existsSync(c.frameDirAbs)) {
    assertSafeCaseDir(c.frameDirAbs, c.dirRel)
    fs.rmSync(c.frameDirAbs, { recursive: true, force: true })
    log(`${tag}   已清理旧目录 ${c.frameDirRel}`)
  }

  const t = Date.now()
  let exitCode = -1
  let errMsg = null
  try {
    const r = spawnSync(process.execPath, [CAPTURE_ABS, c.preset, c.frameDirAbs], {
      stdio: 'inherit',
      shell: false,
      env: childEnv(c),
    })
    exitCode = r.status === null ? -1 : r.status
    if (r.error) errMsg = String(r.error.message || r.error)
    if (r.signal) errMsg = `被信号终止: ${r.signal}`
  } catch (e) {
    errMsg = String(e && e.message || e)
  }
  const durationMs = Date.now() - t

  let frames = 0
  try {
    frames = fs.readdirSync(c.frameDirAbs).filter(f => f.toLowerCase().endsWith('.png')).length
  } catch { /* 目录不存在时保持 0 */ }

  const ok = exitCode === 0 && frames === 8
  results.push({
    preset: c.preset,
    variant: c.variant,
    query: c.query,
    frameDir: c.frameDirRel,
    frames,
    objects: c.objects,
    objectsSource: c.objectsSource,
    exitCode,
    durationMs,
    ok,
    ...(errMsg ? { error: errMsg } : {}),
  })
  log(`${tag} ■ ${c.preset} / ${c.variant}  帧数=${frames}/8  exit=${exitCode}  耗时=${(durationMs / 1000).toFixed(1)}s  ${ok ? 'PASS' : 'FAIL'}${errMsg ? '  ' + errMsg : ''}`)
}

// ---------- 汇总表 ----------
const passed = results.filter(r => r.ok).length
const failed = results.length - passed
log('='.repeat(96))
log('[gate] 汇总表')
log('  ' + 'preset'.padEnd(26) + 'variant'.padEnd(12) + 'exit'.padEnd(7) + 'frames'.padEnd(9) + 'objects'.padEnd(9) + 'secs'.padEnd(9) + 'result  frameDir')
for (const r of results) {
  log('  ' + r.preset.padEnd(26) + r.variant.padEnd(12) + String(r.exitCode).padEnd(7) +
    String(r.frames).padEnd(9) + String(r.objects).padEnd(9) + (r.durationMs / 1000).toFixed(1).padEnd(9) +
    (r.ok ? 'PASS' : 'FAIL').padEnd(8) + r.frameDir)
}
log(`[gate] 合计 ${results.length} case，PASS ${passed} / FAIL ${failed}，总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`)

const index = {
  generatedAt: new Date().toISOString(),
  baseUrl: BASE_URL,
  seed: 1234,
  framesPerCase: 8,
  gateOut: GATE_OUT_ARG,
  presets,
  variants: variants.map(v => ({ name: v.name, query: v.query })),
  objectsSource: expSource,
  total: results.length,
  passed,
  failed,
  durationMs: Date.now() - t0,
  cases: results,
}
const indexPath = path.join(GATE_OUT, 'index.json')
fs.writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n')
log(`[gate] 已写入 ${path.join(GATE_OUT_ARG, 'index.json').split(path.sep).join('/')}`)
log('='.repeat(96))

if (failed) {
  console.error(`[gate] 门禁失败：${failed} 个 case 未通过（非 0 退出码）`)
  process.exit(1)
}
log('[gate] 门禁通过')
process.exit(0)
