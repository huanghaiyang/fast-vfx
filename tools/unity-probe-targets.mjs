// 第十五轮：全库复杂度打分 + 真值齐全度复核（只选型 / 取参考 / 记差距，不改任何渲染数值）。
//
// 扫描 public/unity-presets/unity-api/*.json，逐 preset 统计复杂度指标，按给定权重打分；
// 复核贴图 / mesh / shader 真值是否齐全，输出：
//   docs/unity-probe/target-candidates.json  —— 每 preset 一行指标 + 真值状态
//   docs/unity-probe/target-candidates.md    —— Top 8 表（加权总分排序）+ 阻塞说明
//
// 用法：node tools/unity-probe-targets.mjs
// 权重（任务书给定）：mesh 3、trails 2、distortion 2、TAS 2、sub 2、
//   force/limit/velocity 各 1、材质 1、system 1。

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PRE = path.join(ROOT, 'public', 'unity-presets')
const API_DIR = path.join(PRE, 'unity-api')
const EFF_DIR = path.join(PRE, 'effects')
const OUT_DIR = path.join(ROOT, 'docs', 'unity-probe')
fs.mkdirSync(OUT_DIR, { recursive: true })

// ---- 索引载入 ----
const texIdx = JSON.parse(fs.readFileSync(path.join(PRE, 'textures-index.json'), 'utf8')).textures
const texByGuid = new Map()
for (const [name, e] of Object.entries(texIdx)) {
  if (e.guid) texByGuid.set(e.guid, { name, ...e })
}
const meshIdx = JSON.parse(fs.readFileSync(path.join(PRE, 'meshes', 'index.json'), 'utf8'))
const meshByName = meshIdx.meshes || {}
const meshByGuid = meshIdx.byGuid || {}

// 磁盘兜底：meshes/*.bin，文件名 <lowername>_<guid8>.bin 或 <lowername>.bin
const meshDir = path.join(PRE, 'meshes')
const meshDiskByName = new Map()
const meshDiskByGuid8 = new Map()
for (const fn of fs.readdirSync(meshDir)) {
  if (!fn.endsWith('.bin')) continue
  const stem = fn.slice(0, -4)
  const m = stem.match(/^(.*)_([0-9a-f]{8})$/)
  const base = m ? m[1] : stem
  meshDiskByName.set(base.toLowerCase(), fn)
  if (m) meshDiskByGuid8.set(m[2], fn)
}

// 内置贴图（builtin/）：Default-Particle 已导出；其余 Default-* 在 builtin manifest 里标 missing
const builtinTex = new Set(['Default-Particle'])

function texOnDisk(entry) {
  if (!entry) return false
  const file = path.join(PRE, entry.file || `textures/${entry.name}.png`)
  return fs.existsSync(file)
}

// 已实现 shader 基线：我方桥接只消费 UberFXSG 语义（见 src/core/quarksBridge.ts）。
const IMPLEMENTED_SHADERS = new Set(['Piloto Studio/UberFXSG'])

const WEIGHTS = {
  mesh: 3, trails: 2, distortion: 2, tas: 2, sub: 2,
  force: 1, limitVel: 1, velocity: 1, mats: 1, systems: 1,
}

const GUID8_RE = /__[0-9a-f]{8}$/

function resolveTex(slot, ref) {
  // ref: {name, guid} | null；空引用 = 该槽位未赋贴图，不算阻塞
  if (!ref || (!ref.name && !ref.guid)) return { slot, name: null, guid: null, found: null, reason: 'unused' }
  if (ref.name && builtinTex.has(ref.name)) {
    const f = `builtin/${ref.name}.png`
    return { slot, name: ref.name, guid: ref.guid || null, found: fs.existsSync(path.join(PRE, 'textures', f)), reason: 'builtin', file: f }
  }
  let entry = null
  if (ref.guid && texByGuid.has(ref.guid)) entry = texByGuid.get(ref.guid)
  else if (ref.name && texIdx[ref.name]) entry = { name: ref.name, ...texIdx[ref.name] }
  if (!entry) return { slot, name: ref.name || null, guid: ref.guid || null, found: false, reason: 'index-miss' }
  const exists = texOnDisk(entry)
  return { slot, name: entry.name, guid: entry.guid || null, found: exists, reason: exists ? 'ok' : 'file-missing', file: entry.file }
}

function resolveMesh(name, guid) {
  let entry = null
  if (guid && meshByGuid[guid]) {
    const v = meshByGuid[guid]
    entry = Array.isArray(v) ? v[0] : v
  }
  if (!entry && name && meshByName[name]) entry = meshByName[name]
  if (entry && entry.file) {
    const exists = fs.existsSync(path.join(PRE, 'meshes', entry.file))
    if (exists) return { name, guid: guid || null, found: true, reason: 'ok', file: entry.file }
  }
  // 磁盘兜底：guid8 前缀 / 小写名
  if (guid && meshDiskByGuid8.has(guid.slice(0, 8))) {
    const fn = meshDiskByGuid8.get(guid.slice(0, 8))
    return { name, guid, found: true, reason: 'disk-guid8', file: fn }
  }
  if (name && meshDiskByName.has(name.toLowerCase())) {
    const fn = meshDiskByName.get(name.toLowerCase())
    return { name, guid: guid || null, found: true, reason: 'disk-name', file: fn }
  }
  return { name: name || null, guid: guid || null, found: false, reason: 'index-miss' }
}

function countSubFromVfx(stem) {
  const vfx = path.join(EFF_DIR, `${stem}.vfx.json`)
  if (!fs.existsSync(vfx)) return { subLayers: 0, vfxPresent: false }
  try {
    const doc = JSON.parse(fs.readFileSync(vfx, 'utf8'))
    const objs = doc.objects || []
    let n = 0
    for (const o of objs) if (o.sub && o.sub.enabled) n++
    return { subLayers: n, vfxPresent: true, vfxDuration: doc.duration ?? null }
  } catch {
    return { subLayers: 0, vfxPresent: false }
  }
}

function scanPreset(stem, file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'))
  const systems = j.systems || []
  const sub = countSubFromVfx(stem)

  let meshLayers = 0, nonBillboard = 0, trailsLayers = 0, distortionLayers = 0
  let velocityLayers = 0, forceLayers = 0, limitVelLayers = 0, noiseLayers = 0
  let tasLayers = 0, size3DLayers = 0, bursts = 0, maxParticles = 0
  let duration = 0
  const shapeKinds = new Set()
  const matNames = new Set()
  const shaders = new Set()
  const texRefs = []
  const meshRefs = []

  for (const s of systems) {
    if (typeof s.maxParticles === 'number') maxParticles += s.maxParticles
    if (typeof s.duration === 'number') duration = Math.max(duration, s.duration)
    if (s.size3D === true) size3DLayers++
    if (Array.isArray(s.bursts)) bursts += s.bursts.length
    if (s.shape && s.shape.shapeTypeName) shapeKinds.add(s.shape.shapeTypeName)

    const r = s.render || {}
    if (r.renderModeName === 'Mesh') meshLayers++
    if (r.renderModeName && r.renderModeName !== 'Billboard') nonBillboard++
    if (r.mesh || r.meshGuid) {
      meshRefs.push(resolveMesh(r.mesh, r.meshGuid))
    }

    if (s.trails && s.trails.enabled === true) trailsLayers++
    if (s.velocityOL && s.velocityOL.enabled === true) velocityLayers++
    if (s.forceOL && s.forceOL.enabled === true) forceLayers++
    if (s.limitVelocityOL && s.limitVelocityOL.enabled === true) limitVelLayers++
    if (s.noise && s.noise.enabled === true) noiseLayers++
    if (s.textureSheetAnimation && s.textureSheetAnimation.enabled === true) tasLayers++

    let sysDistort = false
    for (const m of s.mats || []) {
      if (!m) continue
      if (m.name) matNames.add(m.name)
      if (m.shader) shaders.add(m.shader)
      const di = Number(m.f_DistortionIntensity) || 0
      if (di > 0) sysDistort = true
      texRefs.push(resolveTex('mainTex', m.mainTex || (m.tex ? { name: m.tex } : null)))
      texRefs.push(resolveTex('alphaOverride', m.alphaOverride))
      texRefs.push(resolveTex('detailNoise', m.detailNoise))
      texRefs.push(resolveTex('detailMask', m.detailMask))
    }
    if (sysDistort) distortionLayers++
  }

  // 去重贴图引用（同名同 guid 只记一次）
  const texSeen = new Map()
  for (const t of texRefs) {
    const k = `${t.slot}|${t.guid || t.name || ''}`
    if (!texSeen.has(k)) texSeen.set(k, t)
  }
  const texRefsU = [...texSeen.values()]
  const meshSeen = new Map()
  for (const m of meshRefs) {
    const k = `${m.guid || m.name || ''}`
    if (!meshSeen.has(k)) meshSeen.set(k, m)
  }
  const meshRefsU = [...meshSeen.values()]

  const missingTex = texRefsU.filter(t => t.found === false)
  const unusedTex = texRefsU.filter(t => t.found === null)
  const missingMesh = meshRefsU.filter(m => !m.found)
  const nonImplShader = [...shaders].filter(s => !IMPLEMENTED_SHADERS.has(s))
  const shaderBlocked = nonImplShader.length > 0

  const score =
    WEIGHTS.mesh * meshLayers +
    WEIGHTS.trails * trailsLayers +
    WEIGHTS.distortion * distortionLayers +
    WEIGHTS.tas * tasLayers +
    WEIGHTS.sub * sub.subLayers +
    WEIGHTS.force * forceLayers +
    WEIGHTS.limitVel * limitVelLayers +
    WEIGHTS.velocity * velocityLayers +
    WEIGHTS.mats * matNames.size +
    WEIGHTS.systems * systems.length

  return {
    id: stem,
    file: `unity-api/${file}`,
    prefab: j.prefab || null,
    isCopy: GUID8_RE.test(stem),
    isPreset: systems.length > 0,
    systems: systems.length,
    systemsActive: systems.filter(s => s.activeInHierarchy !== false && s.rendererEnabled !== false).length,
    meshLayers,
    nonBillboardLayers: nonBillboard,
    trailsLayers,
    distortionLayers,
    velocityLayers,
    forceLayers,
    limitVelLayers,
    noiseLayers,
    tasLayers,
    subLayers: sub.subLayers,
    vfxPresent: sub.vfxPresent,
    matCount: matNames.size,
    maxParticlesSum: maxParticles,
    duration: +duration.toFixed(3),
    vfxDuration: sub.vfxDuration,
    bursts,
    shapeKinds: [...shapeKinds],
    shapeKindCount: shapeKinds.size,
    size3DLayers,
    shaders: [...shaders],
    missingTextures: missingTex,
    unusedTextures: unusedTex.length,
    missingMeshes: missingMesh,
    nonImplementedShaders: nonImplShader,
    truthBlocked: missingTex.length > 0 || missingMesh.length > 0 || shaderBlocked,
    shaderBlocked,
    score,
  }
}

const files = fs.readdirSync(API_DIR).filter(f => f.endsWith('.json'))
const records = []
for (const f of files) {
  const stem = f.replace(/\.json$/, '')
  try {
    records.push(scanPreset(stem, path.join(API_DIR, f)))
  } catch (e) {
    records.push({ id: stem, file: `unity-api/${f}`, parseError: String(e && e.stack || e), score: -1 })
  }
}

// 排序：主 preset（非副本、可解析、我方效果库有对应 vfx 文档）优先；其余沉底。
const rankable = records.filter(r => r.isPreset && !r.isCopy && r.vfxPresent)
const others = records.filter(r => !rankable.includes(r))
rankable.sort((a, b) => b.score - a.score || b.systems - a.systems)
const all = [...rankable, ...others]

const top = rankable.slice(0, 8)

// ---- JSON 输出 ----
const outJson = {
  generated: new Date().toISOString(),
  weights: WEIGHTS,
  implementedShaders: [...IMPLEMENTED_SHADERS],
  scanned: records.length,
  presets: rankable.length,
  copies: records.filter(r => r.isCopy).length,
  top: top.map(r => r.id),
  records: all,
}
fs.writeFileSync(path.join(OUT_DIR, 'target-candidates.json'), JSON.stringify(outJson, null, 1))

// ---- MD 输出 ----
const md = []
md.push('# 目标候选复杂度表（第十五轮选型）')
md.push('')
md.push(`- 扫描时间：${outJson.generated}`)
md.push(`- 扫描文件：` + `public/unity-presets/unity-api/*.json，共 ${records.length} 个（主 preset ${rankable.length}，__guid8 副本 ${records.filter(r => r.isCopy).length}）`)
md.push(`- 已实现 shader 基线：${[...IMPLEMENTED_SHADERS].join(', ')}；其余 shader 记为未实现风险。`)
md.push('')
md.push('## 权重')
md.push('')
md.push('| 指标 | 权重 |')
md.push('| --- | --- |')
for (const [k, w] of Object.entries(WEIGHTS)) md.push(`| ${k} | ${w} |`)
md.push('')
md.push('打分公式：`score = 3·mesh + 2·trails + 2·distortion + 2·tas + 2·sub + 1·force + 1·limitVel + 1·velocity + 1·mats + 1·systems`')
md.push('')
md.push('## Top 8（按加权总分；仅主 preset，不含 __guid8 副本）')
md.push('')
md.push('| # | slug | score | systems | mesh | trails | distort | TAS | sub | force | limitVel | velocity | mats | noise | size3D | bursts | shapeKinds | maxPart | dur(s) | 阻塞 |')
md.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
top.forEach((r, i) => {
  const blockers = []
  if (r.missingTextures.length) blockers.push(`缺贴图×${r.missingTextures.length}`)
  if (r.missingMeshes.length) blockers.push(`缺 mesh×${r.missingMeshes.length}`)
  if (r.nonImplementedShaders.length) blockers.push(`未实现 shader：${r.nonImplementedShaders.join('/')}`)
  md.push(`| ${i + 1} | ${r.id} | ${r.score} | ${r.systems} | ${r.meshLayers} | ${r.trailsLayers} | ${r.distortionLayers} | ${r.tasLayers} | ${r.subLayers} | ${r.forceLayers} | ${r.limitVelLayers} | ${r.velocityLayers} | ${r.matCount} | ${r.noiseLayers} | ${r.size3DLayers} | ${r.bursts} | ${r.shapeKindCount} | ${r.maxParticlesSum} | ${r.duration} | ${blockers.length ? blockers.join('；') : '无'} |`)
})
md.push('')
md.push('## Top 8 逐项真值复核')
md.push('')
for (const r of top) {
  md.push(`### ${r.id}`)
  md.push('')
  md.push(`- prefab: \`${r.prefab}\``)
  md.push(`- 指标：systems=${r.systems}（active ${r.systemsActive}），mesh=${r.meshLayers}，非 Billboard=${r.nonBillboardLayers}，trails=${r.trailsLayers}，distortion=${r.distortionLayers}，velocity=${r.velocityLayers}，force=${r.forceLayers}，limitVel=${r.limitVelLayers}，noise=${r.noiseLayers}，TAS=${r.tasLayers}，sub=${r.subLayers}，mats=${r.matCount}，size3D=${r.size3DLayers}，bursts=${r.bursts}，shapeKinds=[${r.shapeKinds.join(', ')}]，maxParticles=${r.maxParticlesSum}，duration=${r.duration}s`)
  md.push(`- shader：${r.shaders.join('；') || '（无材质）'}`)
  if (r.missingTextures.length === 0) md.push('- 贴图：全部命中（mainTex / alphaOverride / detailNoise / detailMask）')
  else {
    md.push(`- 缺贴图 ${r.missingTextures.length}：`)
    for (const t of r.missingTextures) md.push(`  - [${t.slot}] ${t.name || '(null)'} guid=${t.guid || '-'} → ${t.reason}`)
  }
  if (r.missingMeshes.length === 0) md.push('- mesh：全部命中（render.mesh / meshGuid 均有对应 .bin）')
  else {
    md.push(`- 缺 mesh ${r.missingMeshes.length}：`)
    for (const m of r.missingMeshes) md.push(`  - ${m.name || '(null)'} guid=${m.guid || '-'} → ${m.reason}`)
  }
  if (r.nonImplementedShaders.length) md.push(`- 未实现 shader 风险：${r.nonImplementedShaders.join('；')}（我方桥接仅消费 UberFXSG 语义）`)
  md.push('')
}
fs.writeFileSync(path.join(OUT_DIR, 'target-candidates.md'), md.join('\n'))

console.log(`scanned=${records.length} presets=${rankable.length} copies=${records.filter(r => r.isCopy).length}`)
console.log('Top 8:')
for (const r of top) console.log(`  ${r.score}\t${r.id}\tmesh=${r.meshLayers} trails=${r.trailsLayers} dist=${r.distortionLayers} tas=${r.tasLayers} sub=${r.subLayers} mats=${r.matCount} sys=${r.systems} blocked=${r.truthBlocked}`)
