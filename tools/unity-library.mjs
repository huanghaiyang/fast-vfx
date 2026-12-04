#!/usr/bin/env node
/**
 * unity-dump.json → 编辑器内置特效库（public/unity-presets）
 *
 * 用法：
 *   node tools/unity-library.mjs <dump 目录> [输出目录]
 *
 * 产出：
 *   manifest.json                 全库清单（分组 / 特效条目 / 文件路径）
 *   effects/<id>.vfx.json         每套特效一个工程文件
 *   textures/<file>.png           共享贴图（按文件名去重，只拷被引用的）
 *   library-report.md             本包还原情况汇总
 *
 * 贴图在 doc 里以 URL（/unity-presets/textures/...）引用，不再塞 base64，
 * 600 套特效共用同一份贴图，仓库体积可控。
 */
import fs from 'node:fs'
import path from 'node:path'
import { convertDump, fitCamera, reportMarkdown } from './unity-convert.mjs'

const args = process.argv.slice(2)
if (!args[0]) {
  console.error('用法：node tools/unity-library.mjs <dump 目录> [输出目录]')
  process.exit(1)
}
const dumpDir = path.resolve(args[0])
const outDir = path.resolve(args[1] || 'public/unity-presets')
const urlBase = '/unity-presets'

const dump = JSON.parse(fs.readFileSync(path.join(dumpDir, 'unity-dump.json'), 'utf8'))
const particles = dump.particles || []
console.log(`读入粒子系统 ${particles.length} 个，贴图 ${(dump.textures || []).length} 张`)

// 真实网格索引（tools/unity-meshes.mjs 产出），Mesh 渲染模式据此挂 FBX 几何
const meshIndexPath = path.join(outDir, 'meshes', 'index.json')
const meshIndex = fs.existsSync(meshIndexPath) ? JSON.parse(fs.readFileSync(meshIndexPath, 'utf8')) : { meshes: {} }
console.log(`读入网格 ${Object.keys(meshIndex.meshes).length} 个`)

const slugify = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'effect'

/* ----------------------------- 分组 ----------------------------- */

function groupLabel(sys) {
  const folder = String(sys.folder || '').replace(/\\/g, '/')
  const parts = folder.split('/').filter(Boolean)
  // 包内结构：Assets/Piloto Studio/Super Realistic FX Bundle/<分包>/<子目录>/x.prefab
  // 分组优先用「分包」，这样 600+ 特效不会散成几十个 Simple/Complex
  const bundleIdx = parts.findIndex((p) => /bundle/i.test(p))
  if (bundleIdx >= 0 && parts[bundleIdx + 1]) return parts[bundleIdx + 1]
  if (parts.length >= 2) return parts[parts.length - 2]
  const name = String(sys.root || sys.name || 'FX')
  const m = name.match(/^[A-Za-z]+/)
  return m ? m[0] : '其他'
}

function cleanName(raw) {
  return String(raw || 'FX')
    .replace(/^\s*\d+\s*\)\s*/, '')
    .replace(/\.prefab$/i, '')
    .trim()
}

const groups = new Map()
for (const sys of particles) {
  const key = sys.root || sys.name || 'FX'
  if (!groups.has(key)) groups.set(key, { name: key, systems: [], folder: sys.folder || '' })
  groups.get(key).systems.push(sys)
}
console.log(`归并为 ${groups.size} 套特效`)

/* ----------------------------- 贴图索引 ----------------------------- */

const texBySlug = new Map()
for (const t of dump.textures || []) {
  const slug = slugify(t.name || t.file)
  if (!texBySlug.has(slug)) texBySlug.set(slug, t)
}

/* ----------------------------- 尺寸归一化 ----------------------------- */

/**
 * Unity 包里的特效是按「一个单位 = 1 米」做的，很多 AoE 半径 15+ 米，
 * 原样塞进编辑器会糊满整个视口（还叠加成白屏）。这里按整体包围尺寸
 * 等比缩到 ~2.4 单位以内，位置/尺寸/速度一起缩，保持相对关系不变。
 */
function normalizeScale(doc) {
  const parts = (doc.objects || []).filter((o) => o.kind === 'particles')
  let bound = 0
  for (const o of parts) {
    const p = o.transform?.position || [0, 0, 0]
    const r = Math.hypot(p[0], p[1], p[2]) + Math.max(0.2, Number(o.sizeBase) || 0.5) * 0.7
    bound = Math.max(bound, r)
  }
  const limit = 1.7
  const f = bound > limit ? limit / bound : 1
  if (f === 1) return
  for (const o of parts) {
    o.transform.position = o.transform.position.map((v) => v * f)
    o.sizeBase = Math.max(0.01, (Number(o.sizeBase) || 0.3) * f)
    if (o.emission) o.emission.radius = Math.max(0.001, (Number(o.emission.radius) || 0.1) * f)
    if (o.motion) {
      o.motion.speedMin = (Number(o.motion.speedMin) || 0) * f
      o.motion.speedMax = (Number(o.motion.speedMax) || 0) * f
      o.motion.gravity = (o.motion.gravity || [0, 0, 0]).map((v) => v * f)
      o.motion.turbulenceScale = (Number(o.motion.turbulenceScale) || 1) * f
    }
    if (o.velOverLife) {
      for (const axis of ['x', 'y', 'z']) {
        const curve = o.velOverLife[axis]
        if (curve?.points) curve.points = curve.points.map((pt) => ({ t: pt.t, v: pt.v * f }))
      }
    }
  }
  for (const m of (doc.objects || []).filter((o) => o.kind === 'model')) {
    m.transform.position = m.transform.position.map((v) => v * f)
  }
}

/* ----------------------------- 网格解析 ----------------------------- */

const normMesh = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/_flipped|_twisted|_uv|flipped|twisted/g, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/[0-9]+$/g, '')

const meshNormMap = new Map()
const meshFileMap = new Map()
for (const [k, v] of Object.entries(meshIndex.meshes)) {
  const n = normMesh(k)
  if (!meshNormMap.has(n)) meshNormMap.set(n, k)
  // Unity 里网格名常常等于 FBX 文件名，而 FBX 内部节点名是另一套；按文件名补一条别名
  const base = String(v.source || '')
    .split('/')
    .pop()
    .replace(/\.fbx$/i, '')
  const nb = normMesh(base)
  if (nb && !meshFileMap.has(nb)) meshFileMap.set(nb, k)
}

/** 精确名优先，其次忽略大小写/下划线/翻转后缀的近似名，再按 FBX 文件名兜底 */
function resolveMesh(name) {
  if (!name) return ''
  if (meshIndex.meshes[name]) return name
  const near = meshNormMap.get(normMesh(name))
  if (near) return near
  return meshFileMap.get(normMesh(name)) || ''
}

/** Unity 内建网格（Sphere/Cube/Quad…）没有 FBX，按名字退到近似几何 */
function builtinMeshGeo(hint) {
  const h = String(hint || '').toLowerCase()
  if (/cube|box|block/.test(h)) return 'box'
  if (/hemisphere|dome/.test(h)) return 'hemisphere'
  if (/sphere|ball/.test(h)) return 'sphere'
  if (/plane|quad|panel|decal|card/.test(h)) return 'plane'
  if (/cylinder|tube|pillar|rod/.test(h)) return 'cylinder'
  if (/cone|taper|spike|thruster/.test(h)) return 'cone'
  if (/torus|donut|ring|halo/.test(h)) return 'ring'
  if (/disc|disk|circle|radial|polar/.test(h)) return 'disc'
  if (/slash|blade|sword|trail/.test(h)) return 'plane'
  if (/crystal|gem|ice/.test(h)) return 'crystal'
  if (/rock|stone|debris/.test(h)) return 'rock'
  return 'plane'
}

/* ----------------------------- 输出 ----------------------------- */

for (const sub of ['effects', 'textures']) fs.mkdirSync(path.join(outDir, sub), { recursive: true })

const copied = new Set()
const effects = []
const groupCounts = new Map()
const reportsAll = []

const ordered = [...groups.values()].sort((a, b) => String(a.folder).localeCompare(String(b.folder)) || a.name.localeCompare(b.name))
let seq = 0
for (const group of ordered) {
  const displayName = cleanName(group.name)
  const baseId = slugify(displayName)
  seq += 1
  let id = baseId
  while (effects.some((e) => e.id === id)) id = `${baseId}_${seq}`
  const label = groupLabel(group.systems[0])

  // 该特效引用到的贴图子集（只带这些进工程，避免每套 JSON 背上全库贴图）
  const usedTex = new Map()
  for (const s of group.systems) {
    if (!s.texture) continue
    const slug = slugify(s.texture)
    const t = texBySlug.get(slug)
    if (t && !usedTex.has(slug)) usedTex.set(slug, t)
  }
  const textureEntries = []
  for (const t of usedTex.values()) {
    const file = path.basename(t.file)
    textureEntries.push({ name: t.name, file: t.file, width: t.width, height: t.height, dataUrl: `${urlBase}/textures/${file}` })
    if (!copied.has(file)) {
      const abs = path.join(dumpDir, t.file)
      const target = path.join(outDir, 'textures', file)
      // 目标已存在就不覆盖：贴图已由 tools/unity-png.mjs 从包内原图恢复
      if (!fs.existsSync(target) && fs.existsSync(abs)) fs.copyFileSync(abs, target)
      copied.add(file)
    }
  }

  const subDump = {
    ...dump,
    name: displayName,
    particles: group.systems,
    textures: textureEntries
  }
  let doc
  let reports
  try {
    const r = convertDump(subDump, { baseDir: dumpDir, name: displayName })
    doc = r.doc
    reports = r.reports
  } catch (e) {
    console.log(`  ✕ ${group.name}: ${e.message}`)
    continue
  }
  doc.name = displayName
  doc.textures = doc.textures.filter((t) => t.dataUrl)
  // 保留 Unity 真实世界尺寸（1 单位=1 米），视野交给 fitCamera
  fitCamera(doc)
  const nSystems = (doc.objects || []).filter((o) => o.kind === 'particles').length
  // 20+ 系统叠加时光照本身已接近饱和，再叠泛光会整屏发白
  doc.bloomStrength = nSystems > 10 ? 0 : 0.06
  for (const o of doc.objects || []) {
    if (o.kind !== 'particles') continue
    if (o.render && o.render.blend === 'additive') {
      // 加色层的亮度来自材质自身；多重系统同屏时略降，避免整屏发白。
      // 不再按「层数」除亮度——那会把 Unity 里正常发光的火焰压成几乎看不见的黑块。
      o.brightness = Math.min(Number(o.brightness) || 1, nSystems > 10 ? 0.55 : 1)
    } else {
      o.brightness = Math.min(Number(o.brightness) || 1, 0.85)
    }
    // 十米级以上的大软片（水雾 / 烟幕）铺满屏幕会糊成一层灰纱，按尺寸衰减
    const sz = Number(o.sizeBase) || 0.3
    if (sz > 6) o.brightness *= Math.max(0.22, 6 / sz)
    if (o.render) {
      // Unity 的 *_dark 贴花是「正片叠底变暗」，色标通黑只是占位；直接 alpha 会渲成白盘。
      // 判据：所有色标都是纯黑 → 改用 multiply 混合 + 白色，让贴图自身决定明暗。
      const stops = o.gradient?.stops || []
      const allBlack = stops.length > 0 && stops.every((s) => /^#0{6}$/i.test(String(s.color)))
      if (allBlack) {
        o.gradient.stops = stops.map((s) => ({ ...s, color: '#ffffff' }))
        o.render.blend = 'multiply'
      }
      // Alpha 混合需要 alpha 通道；包里很多灰度遮罩 PNG 的 alpha 恒为 255，
      // 用「RGB 保留原色 + alpha=亮度」的 _mask 变体，否则整块矩形/黑盘。
      if (o.render.blend === 'alpha' && o.render.textureId) {
        const src = doc.textures.find((t) => t.id === o.render.textureId)
        if (src) {
          const file = path.basename(src.dataUrl)
          const maskFile = file.replace(/\.png$/i, '_mask.png')
          const maskId = `mask_${o.render.textureId}`
          if (!doc.textures.some((t) => t.id === maskId) && fs.existsSync(path.join(outDir, 'textures', maskFile))) {
            doc.textures.push({ id: maskId, name: `${src.name}_mask`, dataUrl: `${urlBase}/textures/${maskFile}` })
          }
          if (doc.textures.some((t) => t.id === maskId)) o.render.textureId = maskId
        }
      }
      // Unity 的 Billboard/Stretch 模式下也可能指定自定义 mesh（Renderer.m_Mesh），
      // 这类「网格公告板」当 quad 贴片会完全丢掉造型（水墙/环/屏障都是这种），
      // 只要 guid 或名字能取到真网格就改用实体网格。
      if (o.render.mode !== 'mesh') {
        // Unity 只有 Render Mode = Mesh 才会用到 Renderer.m_Mesh，
        // 其它模式里残留的 mesh 引用一律忽略，否则会把贴片实体化
        o.render.meshAsset = ''
      } else if (o.render.meshAsset || o.render.meshGuid) {
        const raw = o.render.meshAsset || ''
        const guid = o.render.meshGuid || ''
        let chosen = null
        if (guid && meshIndex.byGuid && meshIndex.byGuid[guid]) {
          const list = meshIndex.byGuid[guid]
          chosen =
            list.find((m) => m.name === raw) ||
            list.find((m) => normMesh(m.name) === normMesh(raw)) ||
            list[0] ||
            null
        }
        if (!chosen && raw && meshIndex.meshes[raw]) chosen = meshIndex.meshes[raw]
        if (chosen) {
          // 按 guid 锁定 FBX，挂它的具体 .bin；同名不同网格不会串
          o.render.meshAsset = chosen.file
          o.render.mode = 'mesh'
        } else if (o.render.mode === 'mesh') {
          // 找不到 FBX：软粒子载体做成实体反而变成实心块，回退贴片
          o.render.meshAsset = ''
          o.render.mode = 'billboard'
        } else {
          o.render.meshAsset = ''
        }
        delete o.render.meshGuid
      }
      if (o.render.hidden) {
        // Render Mode = None 的发射器本体不画（通常只在 Trails 里出现）
        o.visible = false
      }
      // 序列帧已经按格子取子区域，材质 ST 再切一次会串帧
      if (o.render.flipbook?.enabled) {
        o.render.uvScale = [1, 1]
        o.render.uvOffset = [0, 0]
      }
      // Unity 的 Ground / Decal 类贴片在地面平铺，不能当公告板朝相机（否则侧看是一团白圆）
      if (o.render.orient === 'billboard' && o.render.mode === 'billboard') {
        const texName = (doc.textures.find((t) => t.id === o.render.textureId) || {}).name || ''
        if (/ground|decal|floor/i.test(`${o.name || ''} ${texName}`)) {
          o.render.orient = 'flat'
          // 原版靠几十层叠加出来的亮度，这里压成 1~2 层，否则 additive 直接叠成白团看不出火锥
          if (typeof o.emission?.burstCount === 'number' && o.emission.burstCount > 2) o.emission.burstCount = 2
          if (typeof o.emission?.rate === 'number' && o.emission.rate > 4) o.emission.rate = 4
          o.brightness = typeof o.brightness === 'number' ? Math.min(o.brightness, 0.5) : 0.5
          if (typeof o.render.opacity === 'number') o.render.opacity = Math.min(o.render.opacity, 0.95)
          // 地面贴花在 Unity 里是整块铺地，尺寸放得比普通贴片更大
          if (typeof o.sizeBase === 'number') o.sizeBase = Math.min(Math.max(o.sizeBase, 1.4), 2.4)
        }
      }
    }
  }

  const file = `effects/${id}.vfx.json`
  fs.writeFileSync(path.join(outDir, file), JSON.stringify(doc))
  effects.push({
    id,
    name: displayName,
    group: label,
    objects: doc.objects.length,
    duration: doc.duration,
    file
  })
  groupCounts.set(label, (groupCounts.get(label) || 0) + 1)
  reportsAll.push({ name: displayName, reports })
  if (effects.length % 50 === 0) console.log(`  已生成 ${effects.length}/${groups.size}`)
}

const manifest = {
  version: 1,
  source: dump.source || path.basename(dumpDir),
  bundle: dump.name || '',
  generated: new Date().toISOString().slice(0, 10),
  count: effects.length,
  groups: [...groupCounts.entries()].sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count })),
  textures: copied.size,
  effects
}
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1))

const stats = { mapped: 0, approx: 0, dropped: 0 }
for (const r of reportsAll) for (const rep of r.reports) {
  stats.mapped += rep.mapped.length
  stats.approx += rep.approx.length
  stats.dropped += rep.dropped.length
}
const md = [
  `# ${manifest.bundle || manifest.source} 内置特效库`, '',
  `- 特效：${manifest.count} 套 / 粒子系统 ${particles.length} 个`,
  `- 分组：${manifest.groups.map((g) => `${g.label}(${g.count})`).join(' / ')}`,
  `- 共享贴图：${manifest.textures} 张（已压到 ≤512px）`,
  `- 模块映射计数：✅ ${stats.mapped} / ≈ ${stats.approx} / ✕ ${stats.dropped}`,
  '',
  '## 每套特效', ''
].join('\n')
let body = ''
for (const r of reportsAll) {
  const counts = { m: 0, a: 0, d: 0 }
  for (const rep of r.reports) {
    counts.m += rep.mapped.length
    counts.a += rep.approx.length
    counts.d += rep.dropped.length
  }
  body += `- ${r.name}：${r.reports.length} 系统，✅${counts.m} ≈${counts.a} ✕${counts.d}\n`
}
fs.writeFileSync(path.join(outDir, 'library-report.md'), md + body)

console.log(`✓ ${path.join(outDir, 'manifest.json')}`)
console.log(`  特效 ${manifest.count} / 分组 ${manifest.groups.length} / 贴图 ${manifest.textures}`)




