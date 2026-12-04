// tracks 落地核验：
//  1) 单 preset 逐系统打印 track 表（key/mode/kind/source/keys 数）
//  2) 覆盖率：api 里每个 mode=1/2 曲线轨、mode=1/3 渐变轨，effects tracks 必须有条目（0 缺失）
//  3) 零漂移：与备份 effects 深比对，除新增 tracks 外既有键值逐一相同（差异 0）
//
// 用法：
//   node tools/unity-tracks-verify.mjs --preset=1_character_speed_buff_loop
//   node tools/unity-tracks-verify.mjs --coverage
//   node tools/unity-tracks-verify.mjs --drift=.vfx/tmp/effects-pre-tracks
import fs from 'node:fs'
import path from 'node:path'
import { DESCRIPTORS } from './unity-tracks-build.mjs'

const ROOT = 'public/unity-presets'
const API_DIR = path.join(ROOT, 'unity-api')
const FX_DIR = path.join(ROOT, 'effects')

const ONLY = (process.argv.find((a) => a.startsWith('--preset=')) || '').split('=')[1] || ''
const MODE = process.argv.some((a) => a.startsWith('--coverage')) ? 'coverage'
  : process.argv.some((a) => a.startsWith('--drift=')) ? 'drift' : 'table'
const DRIFT_DIR = (process.argv.find((a) => a.startsWith('--drift=')) || '').split('=')[1] || ''

const normName = (s) => String(s || '').replace(/\.prefab$/i, '').replace(/^\s*\d+\)\s*/, '').replace(/[^a-z0-9]+/gi, '').toLowerCase()
const parseLoose = (src) => JSON.parse(src.replace(/-?Infinity/g, 'null').replace(/\bNaN\b/g, 'null'))

// api 文件名 ↔ effects 文件名回退匹配（与 apply-api 同口径）
const fxByName = new Map()
for (const f of fs.readdirSync(FX_DIR).filter((x) => x.endsWith('.vfx.json'))) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(FX_DIR, f), 'utf8'))
    if (d.name) fxByName.set(normName(d.name), f)
  } catch {}
}

function loadApi(slug) {
  let p = path.join(API_DIR, slug + '.json')
  if (!fs.existsSync(p)) return null
  return parseLoose(fs.readFileSync(p, 'utf8'))
}

function fxFileForApi(apiFile) {
  const slug = apiFile.replace('.json', '')
  const direct = path.join(FX_DIR, slug + '.vfx.json')
  if (fs.existsSync(direct)) return direct
  try {
    const raw = fs.readFileSync(path.join(API_DIR, apiFile), 'utf8')
    const prefab = (raw.match(/"prefab":\s*"([^"]*)"/) || [])[1] || ''
    const hit = fxByName.get(normName(path.basename(prefab.replace(/\\/g, '/'))))
    return hit ? path.join(FX_DIR, hit) : null
  } catch { return null }
}

// 同名系统按出现顺序配对（与 apply-api 一致）
function pairObjects(fx, api) {
  const cursor = new Map()
  return fx.objects.map((o) => {
    const cands = (api?.systems || []).filter((s) => String(s.name) === String(o.name))
    const i = cursor.get(o.name) || 0
    cursor.set(o.name, i + 1)
    return { o, s: cands[i] || null }
  })
}

function resolvePath(obj, dotted) {
  let v = obj
  for (const p of dotted.split('.')) { if (v == null) return undefined; v = v[p] }
  return v
}

// ---- 1) 单 preset 表 ----
function table(slug) {
  const api = loadApi(slug)
  const fxPath = fxFileForApi(slug + '.json')
  if (!api || !fxPath) { console.error('未找到配对', slug); process.exit(1) }
  const fx = JSON.parse(fs.readFileSync(fxPath, 'utf8'))
  const pairs = pairObjects(fx, api)
  let total = 0, missing = 0
  for (const { o, s } of pairs) {
    console.log(`\n## ${o.name}${s ? '' : '  [api 无同名系统]'}`)
    if (!o.tracks) { console.log('  (无 tracks)'); continue }
    total += o.tracks.length
    for (const t of o.tracks) {
      const minN = t.min?.keys.length ?? '-'
      const maxN = t.max?.keys.length ?? '-'
      const gc = t.gradient?.colorKeys.length ?? '-'
      const ga = t.gradient?.alphaKeys.length ?? '-'
      const c = t.constants
      const cstr = c ? `[const=${JSON.stringify(c.constant)} min=${JSON.stringify(c.constantMin)} max=${JSON.stringify(c.constantMax)}]` : ''
      console.log(`  ${t.key.padEnd(30)} ${String(t.mode ?? '-').padEnd(14)} ${t.kind.padEnd(9)} ${t.source} min=${minN} max=${maxN} gC=${gc} gA=${ga} ${cstr}`)
    }
  }
  // 覆盖率核对（本 preset）
  for (const { o, s } of pairs) {
    if (!s) continue
    const byKey = new Map((o.tracks || []).map((t) => [t.key, t]))
    for (const d of DESCRIPTORS) {
      const raw = resolvePath(s, d.api)
      if (raw == null || typeof raw !== 'object') continue
      const mode = Number(raw.mode)
      const expect = d.kind === 'gradient' ? (mode === 1 || mode === 3) : (mode === 1 || mode === 2)
      if (expect && !byKey.has(d.key)) { missing++; console.log(`  ❌ 缺失条目: ${d.key} (api ${d.api} mode=${mode})`) }
    }
  }
  console.log(`\ntracks 总数=${total}，缺失条目=${missing}`)
}

// ---- 2) 全库覆盖率 ----
function coverage() {
  let systems = 0, paired = 0, expectTracks = 0, missing = 0
  const missingList = []
  for (const f of fs.readdirSync(API_DIR).filter((x) => x.endsWith('.json'))) {
    const api = loadApi(f.replace('.json', ''))
    if (!api) continue
    const fxPath = fxFileForApi(f)
    if (!fxPath) continue
    const fx = JSON.parse(fs.readFileSync(fxPath, 'utf8'))
    const pairs = pairObjects(fx, api)
    for (const { o, s } of pairs) {
      systems++
      if (!s) continue
      paired++
      const byKey = new Map((o.tracks || []).map((t) => [t.key, t]))
      for (const d of DESCRIPTORS) {
        const raw = resolvePath(s, d.api)
        if (raw == null || typeof raw !== 'object') continue
        const mode = Number(raw.mode)
        const expect = d.kind === 'gradient' ? (mode === 1 || mode === 3) : (mode === 1 || mode === 2)
        if (!expect) continue
        expectTracks++
        if (!byKey.has(d.key)) {
          missing++
          missingList.push(`${f} / ${s.name} / ${d.key} (mode=${mode})`)
        }
      }
    }
  }
  console.log(JSON.stringify({ systems, paired, expectTracks, missing }, null, 1))
  for (const m of missingList.slice(0, 30)) console.log('  ❌', m)
}

// ---- 3) 零漂移深比对（忽略 tracks 新增键；modules 下新增开关键为任务允许的增量） ----
function diffNode(a, b, path, res) {
  if (a === b) return
  if (a == null || b == null) { res.value.push(`${path}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`); return }
  const ta = Array.isArray(a) ? 'array' : typeof a
  const tb = Array.isArray(b) ? 'array' : typeof b
  if (ta !== tb) { res.value.push(`${path}: 类型 ${ta} → ${tb}`); return }
  if (ta === 'array') {
    if (a.length !== b.length) { res.value.push(`${path}: 数组长度 ${a.length} → ${b.length}`); return }
    a.forEach((v, i) => diffNode(v, b[i], `${path}[${i}]`, res))
    return
  }
  if (ta === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (k === 'tracks') continue
      const pa = path ? `${path}.${k}` : k
      if (!(k in a)) {
        // modules 汇总块开关键、velocityOL 直拷留痕的 rich 富化字段，属既有直拷路径增量
        if (path === 'modules' || /\.modules$/.test(path)) res.newModule.push(pa)
        else if (/\.velocityOL\./.test(pa)) res.newVel.push(pa)
        else res.value.push(`${pa}: 新增键`)
        continue
      }
      if (!(k in b)) { res.value.push(`${pa}: 删除键`); continue }
      diffNode(a[k], b[k], pa, res)
    }
    return
  }
  res.value.push(`${path}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`)
}

function drift(backupDir) {
  let files = 0, filesWithValueDiff = 0
  let newModuleKeyCount = 0, newVelKeyCount = 0
  const valueDiffs = [], newModuleSample = []
  for (const f of fs.readdirSync(FX_DIR).filter((x) => x.endsWith('.vfx.json'))) {
    const oldP = path.join(backupDir, f)
    if (!fs.existsSync(oldP)) continue
    files++
    const old = JSON.parse(fs.readFileSync(oldP, 'utf8'))
    const neu = JSON.parse(fs.readFileSync(path.join(FX_DIR, f), 'utf8'))
    const res = { value: [], newModule: [], newVel: [] }
    diffNode(old, neu, '', res)
    newModuleKeyCount += res.newModule.length
    newVelKeyCount += res.newVel.length
    if (newModuleSample.length < 10) newModuleSample.push(...res.newModule.slice(0, 10 - newModuleSample.length))
    if (res.value.length) { filesWithValueDiff++; valueDiffs.push(`${f}: ${res.value.slice(0, 5).join(' | ')}`) }
  }
  console.log(JSON.stringify({
    files, filesWithValueDiff,
    valueDiffCount: valueDiffs.length,
    newModuleKeyCount, newVelKeyCount, newModuleSample
  }, null, 1))
  for (const d of valueDiffs.slice(0, 30)) console.log('  ⚠️', d)
}

if (MODE === 'coverage') coverage()
else if (MODE === 'drift') drift(DRIFT_DIR)
else table(ONLY)
