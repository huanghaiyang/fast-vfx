// 字段级审计：新管线（api raw dump → 内存转换器 runtime doc）↔ 旧磁盘 effects/*.vfx.json。
//
// 口径（与 docs/unity-probe/pipeline-cutover.md 对齐）：
//   一致 match   —— 路径在两边都存在且深度相等（数值严格相等，-0/0 视为相等）
//   仅新管线有 newOnly —— 转换器输出有、旧 effects 文件缺（api 侧可溯源）
//   旧有但 api 无出处 stale —— 旧 effects 文件有、转换器输出无（陈旧伪造值 / schema 遗留）
//   值不同 diff  —— 两边都有但值不等；记录 before(旧) / after(新)；near=true 表示差在 1e-3 容差内
//
// 映射权威：manifest.json effects[]（id/file）；api 文件解析规则与 unityLibrary.ts 一致：
//   1. api manifest entries[key].canonical.file 直接命中 effect id；
//   2. 否则 api key 去序号前缀（^\d+_）后与 effect id 相等；
//   3. 解析不到记 skipped，不回退 effects 兜底。
//
// 用法：
//   node tools/audit-cutover-diff.mjs [--out <json>] [--focus slug1,slug2,...]
//
// 只读 public/unity-presets 下数据；不修改任何源 / 数据文件。
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PRESET = path.join(ROOT, 'public', 'unity-presets')

// 可复现引导：先把 src/core/unityDocFromApi.ts 打成 Node 可 import 的 ESM（.vfx/ 不入库）。
const BUNDLE = path.join(ROOT, '.vfx', 'tmp', 'conv.mjs')
fs.mkdirSync(path.dirname(BUNDLE), { recursive: true })
execSync(`npx esbuild src/core/unityDocFromApi.ts --bundle --format=esm --outfile=${path.relative(ROOT, BUNDLE)}`, { cwd: ROOT, stdio: 'ignore' })
const { apiRawToRuntimeDoc } = await import(pathToFileURL(BUNDLE))

// ---------------------------------------------------------------------------
// 参数
// ---------------------------------------------------------------------------
const argv = process.argv.slice(2)
const argVal = (flag, def) => {
  const i = argv.indexOf(flag)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def
}
const OUT = path.resolve(ROOT, argVal('--out', 'docs/unity-probe/pipeline-cutover-diff.json'))
const FOCUS = (argVal('--focus', 'aoe_spear_sword_blue,holy_buff_crystals_aoe,character_speed_buff_loop') || '')
  .split(',').filter(Boolean)

const TOL = 1e-3

// ---------------------------------------------------------------------------
// 索引加载
// ---------------------------------------------------------------------------
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const manifest = readJson(path.join(PRESET, 'manifest.json'))
const apiManifest = readJson(path.join(PRESET, 'unity-api', 'manifest.json'))
const texturesIndex = readJson(path.join(PRESET, 'textures-index.json'))
const meshesIndex = readJson(path.join(PRESET, 'meshes', 'index.json'))

// api manifest 解析（复刻 unityLibrary.resolveApiFile）
function resolveApiFile(effectId) {
  const entries = apiManifest.entries || {}
  const direct = entries[effectId]?.canonical?.file
  if (direct) return direct
  for (const [key, ent] of Object.entries(entries)) {
    const stripped = key.replace(/^\d+_/, '')
    if (stripped === effectId && ent?.canonical?.file) return ent.canonical.file
  }
  return null
}

// ---------------------------------------------------------------------------
// 深比较引擎
// ---------------------------------------------------------------------------
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isUndef = (v) => v === undefined || v === null

function eqNum(a, b) {
  if (Object.is(a, b)) return true
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= TOL
}
function eq(a, b) {
  if (a === b) return true
  if (isUndef(a) && isUndef(b)) return true
  if (typeof a !== typeof b) return false
  if (typeof a === 'number') return eqNum(a, b)
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((v, i) => eq(v, b[i]))
  }
  if (isObj(a) && isObj(b)) {
    const ak = Object.keys(a), bk = Object.keys(b)
    if (ak.length !== bk.length) return false
    return ak.every((k) => eq(a[k], b[k]))
  }
  return false
}

// 数组配对：objects 按 name（同名出现次序游标，复刻 qa-trace.mjs）；
// tracks 按 key；textures 按 id；其余按序号。
function pairArrays(newArr, oldArr, path) {
  const pairs = []
  const unpairedNew = []
  const unpairedOld = []
  const keyField = path === '.objects' || /\.objects$/.test(path) ? 'name'
    : path.endsWith('.tracks') || /\.tracks$/.test(path) ? 'key'
    : path === '.textures' || /\.textures$/.test(path) ? 'id'
    : null
  if (keyField) {
    // 同名多项：按出现次序排队，逐个消费
    const oldBuckets = new Map()
    oldArr.forEach((x, i) => {
      const k = isObj(x) ? String(x[keyField] ?? i) : String(x)
      if (!oldBuckets.has(k)) oldBuckets.set(k, [])
      oldBuckets.get(k).push(x)
    })
    for (const x of newArr) {
      const k = isObj(x) ? String(x[keyField]) : String(x)
      const bucket = oldBuckets.get(k)
      if (bucket && bucket.length) pairs.push([x, bucket.shift()])
      else unpairedNew.push(x)
    }
    for (const bucket of oldBuckets.values()) for (const x of bucket) unpairedOld.push(x)
  } else {
    const n = Math.min(newArr.length, oldArr.length)
    for (let i = 0; i < n; i++) pairs.push([newArr[i], oldArr[i]])
    for (let i = n; i < newArr.length; i++) unpairedNew.push(newArr[i])
    for (let i = n; i < oldArr.length; i++) unpairedOld.push(oldArr[i])
  }
  return { pairs, unpairedNew, unpairedOld }
}

// 稳定序列化（键排序、数值保留原精度），用于输出留痕
function stableClone(v) {
  if (Array.isArray(v)) return v.map(stableClone)
  if (isObj(v)) {
    const out = {}
    for (const k of Object.keys(v).sort()) out[k] = stableClone(v[k])
    return out
  }
  return v
}

const CLASSES = ['match', 'newOnly', 'stale', 'diff']

function walk(newVal, oldVal, path, sink) {
  const newPresent = !isUndef(newVal)
  const oldPresent = !isUndef(oldVal)
  if (newPresent && oldPresent) {
    if (isObj(newVal) && isObj(oldVal)) {
      const keys = new Set([...Object.keys(newVal), ...Object.keys(oldVal)])
      for (const k of keys) walk(newVal[k], oldVal[k], `${path}.${k}`, sink)
      return
    }
    if (Array.isArray(newVal) && Array.isArray(oldVal)) {
      const { pairs, unpairedNew, unpairedOld } = pairArrays(newVal, oldVal, path)
      pairs.forEach(([n, o], i) => walk(n, o, `${path}[${i}]`, sink))
      unpairedNew.forEach((n, i) => sink.record(path + `[${pairs.length + i}]`, 'newOnly', n, undefined))
      unpairedOld.forEach((o, i) => sink.record(path + `[${pairs.length + i}]`, 'stale', undefined, o))
      return
    }
    sink.record(path, eq(newVal, oldVal) ? 'match' : 'diff', newVal, oldVal)
    return
  }
  if (newPresent) sink.record(path, 'newOnly', newVal, undefined)
  else if (oldPresent) sink.record(path, 'stale', undefined, oldVal)
}

// ---------------------------------------------------------------------------
// 审计执行
// ---------------------------------------------------------------------------
const effects = manifest.effects || []
const perPreset = []
const skipped = []
const aggByPath = new Map() // path -> {match,newOnly,stale,diff,presets:Set}
const aggBySuffix = new Map() // 去数组下标后的字段后缀 -> 四类计数
const classTotals = { match: 0, newOnly: 0, stale: 0, diff: 0 }
const diffNear = { near: 0, strict: 0 }

const detailBuckets = { newOnly: [], stale: [], diff: [] }
const pushDetail = (cls, rec) => {
  if (detailBuckets[cls].length < 2000) detailBuckets[cls].push(rec)
}

function bumpPath(path, cls, preset) {
  let row = aggByPath.get(path)
  if (!row) { row = { match: 0, newOnly: 0, stale: 0, diff: 0, presets: new Set() } ; aggByPath.set(path, row) }
  row[cls] += 1
  row.presets.add(preset)
  const suffix = path.replace(/\[\d+\]/g, '')
  let srow = aggBySuffix.get(suffix)
  if (!srow) { srow = { match: 0, newOnly: 0, stale: 0, diff: 0 } ; aggBySuffix.set(suffix, srow) }
  srow[cls] += 1
}

for (const eff of effects) {
  const slug = eff.id
  const oldRel = eff.file
  const oldAbs = path.join(PRESET, oldRel)
  const apiFile = resolveApiFile(slug)
  if (!apiFile || !fs.existsSync(oldAbs)) {
    skipped.push({ slug, reason: !apiFile ? 'api 文件未解析' : 'effects 文件缺失', apiFile: apiFile || null, oldRel })
    continue
  }
  let apiRaw, oldDoc
  try {
    apiRaw = readJson(path.join(PRESET, 'unity-api', apiFile))
    oldDoc = readJson(oldAbs)
  } catch (e) {
    skipped.push({ slug, reason: `JSON 解析失败: ${e.message}`, apiFile, oldRel })
    continue
  }
  let newDoc
  try {
    newDoc = apiRawToRuntimeDoc(apiRaw, { meshesIndex, texturesIndex, manifest })
  } catch (e) {
    skipped.push({ slug, reason: `转换器异常: ${e.message}`, apiFile, oldRel })
    continue
  }

  const counts = { match: 0, newOnly: 0, stale: 0, diff: 0 }
  const focusRecs = []
  const sink = {
    record(path, cls, after, before) {
      counts[cls] += 1
      classTotals[cls] += 1
      bumpPath(path, cls, slug)
      if (cls === 'diff') {
        const near = typeof after === 'number' && typeof before === 'number' && Math.abs(after - before) <= TOL
        near ? diffNear.near++ : diffNear.strict++
      }
      if (cls !== 'match') {
        const rec = { preset: slug, path, after: stableClone(after), before: stableClone(before) }
        pushDetail(cls === 'newOnly' ? 'newOnly' : cls === 'stale' ? 'stale' : 'diff', rec)
        if (FOCUS.includes(slug)) focusRecs.push(rec)
      }
    }
  }
  walk(newDoc, oldDoc, '', sink)
  perPreset.push({ slug, name: eff.name, objects: newDoc.objects.length, counts, focusRecs })
}

// ---------------------------------------------------------------------------
// 聚合表：字段路径 → 四类计数（按 stale+diff 降序）
// ---------------------------------------------------------------------------
const pathRows = [...aggByPath.entries()].map(([path, row]) => ({
  path,
  match: row.match, newOnly: row.newOnly, stale: row.stale, diff: row.diff,
  presets: row.presets.size
})).sort((a, b) => (b.stale + b.diff) - (a.stale + a.diff) || b.newOnly - a.newOnly)

// Top 20 明细：路径频次取自无偏全量 aggByPath；样例值从采样桶取。
const examplesByPath = { newOnly: new Map(), stale: new Map(), diff: new Map() }
for (const cls of ['newOnly', 'stale', 'diff']) {
  for (const rec of detailBuckets[cls]) {
    let m = examplesByPath[cls].get(rec.path)
    if (!m) { m = [] ; examplesByPath[cls].set(rec.path, m) }
    if (m.length < 3) m.push({ preset: rec.preset, before: rec.before, after: rec.after })
  }
}
const topByClass = {}
for (const cls of ['newOnly', 'stale', 'diff']) {
  topByClass[cls] = pathRows
    .slice()
    .sort((a, b) => b[cls] - a[cls])
    .slice(0, 20)
    .map((r) => ({ path: r.path, count: r[cls], presets: r.presets, examples: examplesByPath[cls].get(r.path) || [] }))
}

// 重点 preset 摘要：计数全量；明细每类保留前 FOCUS_RETAIN 条，嵌套值压缩为标量 / 结构摘要。
const FOCUS_RETAIN = 400
const compact = (v) => {
  if (v === undefined) return undefined
  if (Array.isArray(v)) return v.length ? `[Array ${v.length}]` : '[]'
  if (isObj(v)) return `{Object keys: ${Object.keys(v).slice(0, 12).join(',')}}`
  return v
}
const compactRec = (r) => ({ preset: r.preset, path: r.path, before: compact(r.before), after: compact(r.after) })
const focusSummaries = perPreset.filter((p) => FOCUS.includes(p.slug)).map((p) => {
  const by = (pred) => p.focusRecs.filter(pred)
  const split = (list) => ({
    total: list.length,
    retained: Math.min(list.length, FOCUS_RETAIN),
    records: list.slice(0, FOCUS_RETAIN).map(compactRec)
  })
  return {
    slug: p.slug, name: p.name, objects: p.objects, counts: p.counts,
    stale: split(by((r) => r.before !== undefined && r.after === undefined)),
    diffs: split(by((r) => r.before !== undefined && r.after !== undefined)),
    newOnly: split(by((r) => r.before === undefined && r.after !== undefined))
  }
})

const summary = {
  generated: new Date().toISOString(),
  manifestCount: effects.length,
  compared: perPreset.length,
  skipped: skipped.length,
  classTotals,
  diffNear,
  totalFieldRecords: CLASSES.reduce((a, c) => a + classTotals[c], 0),
  focusSlugs: FOCUS
}

// 体积控制：全量唯一路径约 59 万条（数组下标烘焙进路径），>1MB 时只保留
//   - 全局四类计数、per-preset 计数、skipped 清单；
//   - 每类 Top 20 路径聚合（无偏频次 + 样例值）；
//   - 重点 preset 的完整 stale / diff / newOnly 记录；
//   - 路径聚合表保留 stale+diff 降序前 300 条；其余路径可由本脚本复现。
const PATH_AGG_TOP = 300
const pathAggregateTrimmed = pathRows.slice(0, PATH_AGG_TOP)

// 全局 stale 样例（旧文件有、api 无出处）：采样桶前 200 条逐条留路径与值
const staleSamples = detailBuckets.stale.slice(0, 200).map(({ preset, path, before }) => ({ preset, path, before }))

// 后缀级（去下标）Top 字段，按类降序
const topSuffix = {}
for (const cls of ['newOnly', 'stale', 'diff']) {
  topSuffix[cls] = [...aggBySuffix.entries()]
    .map(([path, r]) => ({ path, ...r }))
    .sort((a, b) => b[cls] - a[cls])
    .slice(0, 20)
}

// 偏差最大的 preset（stale+diff 降序）
const topPresets = perPreset
  .map(({ slug, name, objects, counts }) => ({ slug, name, objects, ...counts, bias: counts.stale + counts.diff }))
  .sort((a, b) => b.bias - a.bias)
  .slice(0, 15)

const result = {
  summary: {
    ...summary,
    truncation: {
      rule: 'JSON >1MB 时不保留全量路径聚合；仅保留全局计数、per-preset 计数、每类 Top20 路径、重点 preset 全量记录与 stale 样例 200 条；全量结果可由 `node tools/audit-cutover-diff.mjs` 复现。',
      pathAggregateRetained: pathAggregateTrimmed.length,
      pathAggregateTotal: pathRows.length
    }
  },
  skipped,
  pathAggregate: pathAggregateTrimmed,
  topDetails: topByClass,
  topSuffix,
  topPresets,
  staleSamples,
  focus: focusSummaries,
  perPresetCounts: perPreset.map(({ slug, name, objects, counts }) => ({ slug, name, objects, counts }))
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify(result, null, 2))

console.log(JSON.stringify({
  out: path.relative(ROOT, OUT),
  ...summary,
  pathRows: pathRows.length,
  detailBuckets: Object.fromEntries(Object.entries(detailBuckets).map(([k, v]) => [k, v.length]))
}, null, 2))
