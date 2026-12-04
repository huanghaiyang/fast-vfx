// 用 Unity 引擎自己导出的语义（public/unity-presets/unity-api/*.json）覆盖库里的粒子参数。
// 数据来源是 ParticleSystem API 而不是 YAML 正则，startColor / 3D 尺寸 / lossyScale / 贴图 / 材质参数都是真值。
//
// 用法：node tools/unity-apply-api.mjs public/unity-presets
import fs from 'node:fs'
import path from 'node:path'
import { buildTracks } from './unity-tracks-build.mjs'

const root = process.argv[2] || 'public/unity-presets'
const apiDir = path.join(root, 'unity-api')
const effDir = path.join(root, 'effects')
const texDir = path.join(root, 'textures')

const texFiles = new Set(fs.readdirSync(texDir).filter((f) => f.endsWith('.png')))
const texNames = new Map()
for (const f of texFiles) texNames.set(f.replace('.png', '').toLowerCase(), f.replace('.png', ''))

// 贴图 GUID → 库内基名（textures-index.json）；探针材质槽给的是 {name, guid}
const guidMap = new Map()
try {
  const tj = JSON.parse(fs.readFileSync(path.join(root, 'textures-index.json'), 'utf8'))
  for (const [name, e] of Object.entries(tj.textures || {})) {
    if (e && e.guid) guidMap.set(String(e.guid), String(name))
  }
} catch {}

// manifest.duplicates[]：slug 冲突的另一侧 GUID 文件，探针留痕用，不单独生成 effects
// （effects 目录每个 canonical slug 只有一份预设，另一侧无对应 vfx.json；不得回退覆盖 canonical 配对）。
const dupFiles = new Set()
try {
  const man = JSON.parse(fs.readFileSync(path.join(apiDir, 'manifest.json'), 'utf8'))
  for (const ent of Object.values(man.entries || {})) {
    for (const d of ent.duplicates || []) if (d.file) dupFiles.add(d.file)
  }
} catch {}

// 探针 AxisReflectProbe 输出（docs/unity-probe/mesh-axis.json）：网格 guid → 三轴
// extent / 最薄轴 / 建议轴映射。仅用于 size3D 局部轴置换；未登记 guid 恒等映射，不猜旋转。
const meshAxisByGuid = new Map()
try {
  const axPath = path.join(root, '..', '..', 'docs', 'unity-probe', 'mesh-axis.json')
  const ax = JSON.parse(fs.readFileSync(axPath, 'utf8'))
  for (const m of ax.meshes || []) if (m.guid) meshAxisByGuid.set(String(m.guid), m)
} catch {}

// Unity 内置贴图注册表（与 tools/unity-builtin-probe.mjs 同口径）。
const BUILTIN_NAMES = new Set([
  'Default-Particle', 'Default-White', 'Default-Black', 'Default-Gray',
  'Default-NormalMap', 'Default-CubeMap', 'Default-Diffuse', 'Default-Bump', 'Default-Custom'
])
const RE_ZERO_GUID = /^0{32}$/
const RE_BUILTIN_EXTRA_GUID = /^0{16}f000000000000000$/

/**
 * 判断探针材质槽 {name, guid} 是否 Unity 内置贴图；是则返回内置名，否则 null。
 * 内置口径：GUID 全 0 / 内置 extra 资源 GUID（…f000…），或名字命中内置注册表 / `Default-` 前缀。
 */
function builtinNameOf(ref) {
  if (!ref || typeof ref !== 'object') return null
  const guid = ref.guid ? String(ref.guid) : ''
  const name = ref.name ? String(ref.name) : null
  if (RE_ZERO_GUID.test(guid) || RE_BUILTIN_EXTRA_GUID.test(guid)) return name || 'Default-Particle'
  if (name && (BUILTIN_NAMES.has(name) || name.startsWith('Default-'))) return name
  return null
}

// 内置贴图真图清单（Unity Editor 脚本 ExportBuiltinTextures.cs 导出，含 md5/尺寸）。
const builtinManifest = new Map()
try {
  const bm = JSON.parse(fs.readFileSync(path.join(texDir, 'builtin', 'manifest.json'), 'utf8'))
  for (const t of bm.textures || []) {
    if (t && !t.missing) builtinManifest.set(t.name, t)
  }
} catch {}

/**
 * 内置名 → builtin/<name>.png 的相对/绝对路径与存在性；不做任何近似兜底。
 * 返回 { rel, abs, exists }，rel 用于渲染端 dataUrl。
 */
function builtinTexPath(name) {
  const rel = 'builtin/' + encodeURIComponent(name) + '.png'
  return { rel, abs: path.join(texDir, rel), exists: fs.existsSync(path.join(texDir, rel)) }
}

const missingBuiltin = new Set()
function reportBuiltinMissing(o, name) {
  o.textureError = `builtin:${name} missing`
  if (!missingBuiltin.has(name)) {
    missingBuiltin.add(name)
    console.error(`[apply-api] builtin texture missing: builtin/${name}.png`)
  }
  stats.textureErrors = (stats.textureErrors || 0) + 1
}

/**
 * 解析探针材质槽 {name, guid} → 库内贴图基名；解析不到返回 null（不猜兜底）。
 * 内置槽由 builtinNameOf 另行处理，不进库内反查。
 */
function resolveTexSlot(slot) {
  if (!slot || typeof slot !== 'object') return null
  if (builtinNameOf(slot)) return null
  const guid = String(slot.guid || '')
  if (slot.name) {
    const byName = texNames.get(String(slot.name).toLowerCase())
    if (byName) return byName
  }
  if (guid && guidMap.has(guid)) return guidMap.get(guid)
  return null
}

// 内置贴图入 effects.textures：dataUrl 直连 builtin/<name>.png；
// 同 id 旧条目（旧根目录自绘近似路径）就地改指 builtin/；真图缺失时写
// textureError 并计数，不回退应用侧近似图。
function pushBuiltinTexture(eff, o, name, asMain = true) {
  const p = builtinTexPath(name)
  if (!p.exists) {
    reportBuiltinMissing(o, name)
    return null
  }
  const id = texId(name)
  if (asMain) o.render.textureId = id
  eff.textures = eff.textures || []
  const m = builtinManifest.get(name)
  const entry = eff.textures.find((t) => t.id === id)
  if (entry) {
    entry.name = name
    entry.gen = 'builtin'
    entry.dataUrl = '/unity-presets/textures/' + p.rel
    if (m && m.md5) {
      entry.md5 = m.md5
      entry.width = m.width
      entry.height = m.height
      entry.hasAlpha = m.hasAlpha
    }
  } else {
    eff.textures.push({
      id,
      name,
      gen: 'builtin',
      params: { seed: 1, contrast: 1, softness: 0.5 },
      dataUrl: '/unity-presets/textures/' + p.rel,
      ...(m && m.md5 ? { md5: m.md5, width: m.width, height: m.height, hasAlpha: m.hasAlpha } : {})
    })
  }
  stats.textures++
  return id
}

// 库内贴图入 effects.textures（detailNoise / 第二槽位复用），返回 texture id；解析不到返回 null。
function pushLibTexture(eff, name) {
  const id = texId(name)
  eff.textures = eff.textures || []
  if (!eff.textures.some((t) => t.id === id)) {
    eff.textures.push({
      id,
      name,
      gen: '',
      params: { seed: 1, contrast: 1, softness: 0.5 },
      dataUrl: '/unity-presets/textures/' + encodeURIComponent(name) + '.png'
    })
  }
  stats.textures++
  return id
}

// UberFXSG 的 _AlphaOverride 贴图槽（decal / mask 类材质的轮廓其实存在这张图上）
let alphaOv = {}
var matFloats = {}
try {
  const matsJson = JSON.parse(fs.readFileSync(path.join(root, 'materials.json'), 'utf8'))
  const aoJson = JSON.parse(fs.readFileSync(path.join(root, 'alpha-override.json'), 'utf8'))
  alphaOv = aoJson.mats || {}
  var nameToGuid = new Map()
  for (const [g, m] of Object.entries(matsJson.materials || {})) {
    if (m && m.name) nameToGuid.set(m.name, g)
    matFloats[g] = (m && m.floats) || {}
  }
} catch {
  alphaOv = {}
}
const texId = (name) =>
  'tex_u_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')

// Unity Renderer.mode → 我们的 render.mode
const MODE = { 0: 'billboard', 1: 'billboard', 2: 'horizontal', 3: 'vertical', 4: 'mesh', 5: 'billboard' }
const BLEND = { 1: 'one', 2: 'dstcolor', 5: 'srcalpha', 10: 'oneminusalpha', 0: 'zero' }

const stats = { files: 0, systems: 0, visibleOff: 0, sized: 0, textures: 0, scaled: 0, textureErrors: 0, tracks: 0, nonParticle: 0, duplicatesSkipped: 0 }

function rgba(a) {
  return [+(a?.[0] ?? 0).toFixed(4), +(a?.[1] ?? 0).toFixed(4), +(a?.[2] ?? 0).toFixed(4), +(a?.[3] ?? 1).toFixed(4)]
}

// --only=<slug> 只处理指定 api 文件（避免全库重跑覆盖手工调好的单特效）
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1] || ''

// api 文件名与 effects 文件名不一定同名（"1) Character Speed Buff Loop" → api 叫
// 1_character_speed_buff_loop，effects 叫 character_speed_buff_loop）。文件名对不上时
// 按 prefab 显示名回退匹配一次，否则这类特效会整篇拿不到材质（mat 全空 → 全白方块）。
const normName = (s) =>
  String(s || '')
    .replace(/\.prefab$/i, '')
    .replace(/^\s*\d+\)\s*/, '')
    .replace(/[^a-z0-9]+/gi, '')
    .toLowerCase()
const fxByName = new Map()
for (const f of fs.readdirSync(effDir).filter((x) => x.endsWith('.vfx.json'))) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(effDir, f), 'utf8'))
    if (d.name) fxByName.set(normName(d.name), path.join(effDir, f))
  } catch {}
}

for (const f of fs.readdirSync(apiDir).filter((x) => x.endsWith('.json') && x !== 'manifest.json')) {
  const slug = f.replace('.json', '')
  if (ONLY && slug !== ONLY) continue
  let api
  try {
    const raw = fs.readFileSync(path.join(apiDir, f), 'utf8')
      .replace(/:-?Infinity/g, ':99999')
      .replace(/NaN/g, '0')
    api = JSON.parse(raw)
  } catch (e) {
    stats.skipped = (stats.skipped || 0) + 1
    console.warn('skip', f, e.message.slice(0, 60))
    continue
  }
  // 非粒子道具（§10.5）：systems:[] + nonParticle:true，跳过粒子装配，不产生空对象 / export-missing。
  if (api.nonParticle === true) {
    stats.nonParticle = (stats.nonParticle || 0) + 1
    continue
  }
  // slug 冲突另一侧 GUID 副本：探针留痕源数据，无对应 effects 预设，不生成 effects、不覆盖 canonical 配对。
  if (dupFiles.has(f)) {
    stats.duplicatesSkipped = (stats.duplicatesSkipped || 0) + 1
    continue
  }
  let effPath = path.join(effDir, slug + '.vfx.json')
  if (!fs.existsSync(effPath)) {
    const prefab = api.prefab || (JSON.stringify(api).match(/"prefab":\s*"([^"]*)"/) || [])[1] || ''
    const guess = normName(path.basename(String(prefab).replace(/\\/g, '/')))
    const hit = fxByName.get(guess)
    if (!hit) continue
    effPath = hit
  }
  const eff = JSON.parse(fs.readFileSync(effPath, 'utf8'))
  const objs = (eff.objects || []).filter((o) => o.kind === 'particles')

  // 同名系统按出现顺序配对（prefab 里同名的 Fuzz_Dark 有三个，顺序一致）
  const cursor = new Map()
  for (const o of objs) {
    const cands = api.systems.filter((s) => String(s.name) === String(o.name))
    const i = cursor.get(o.name) || 0
    cursor.set(o.name, i + 1)
    const s = cands[i]
    if (!s) continue
    stats.systems++

    // ① 可见性
    const on = !!s.active && !!s.rendererEnabled
    o.visible = on
    o.offReason = on ? null : s.active ? 'renderer-off' : 'gameobject-off'
    if (!on) stats.visibleOff++

    // ② 层级缩放（lossyScale）：prefab 里子节点普遍 0.5~1.95 倍，漏掉会让粒子大一圈
    if (Array.isArray(s.lossyScale)) {
      o.transform = o.transform || {}
      o.transform.scale = s.lossyScale.map((v) => +(+v).toFixed(4))
      stats.scaled++
    }
    if (Array.isArray(s.worldPos)) {
      o.transform = o.transform || {}
      o.unityWorldPos = s.worldPos.map((v) => +(+v).toFixed(4))
    }

    // ③ 尺寸（含 3D 分轴）
    // Unity MinMaxCurve：mode 3 = TwoConstants（[min,max] 随机）；mode 0 本批数据为 [0,max] 随机。
    // 之前只写 sizeBase=max，随机下限丢失，bridge 端用常数 max 代替随机，覆盖口径整体偏大/偏小。
    const sizeSrc = s.size || {}
    const sizeMax = Number.isFinite(sizeSrc.max) ? sizeSrc.max : s.sizeX?.max
    if (Number.isFinite(sizeMax) && sizeMax > 0) {
      o.sizeBase = +sizeMax.toFixed(4)
      o.sizeMin = +(Number(sizeSrc.min) || 0).toFixed(4)
      stats.sized++
    }
    // 只读留痕：Unity startSize 的 MinMaxCurve（mode/min/max），不参与模拟改写。
    // mode: 0 Constant / 1 Curve / 2 TwoCurves / 3 TwoConstants。
    o.size = {
      mode: Number.isFinite(sizeSrc.mode) ? sizeSrc.mode : Number.isFinite(s.sizeX?.mode) ? s.sizeX.mode : 0,
      min: +(Number(sizeSrc.min) || 0).toFixed(4),
      max: +(Number.isFinite(sizeMax) ? sizeMax : 0).toFixed(4)
    }
    // 模块 enabled 门控：直拷 api `modules`（emission/shape/colorOverLifetime/
    // sizeOverLifetime/rotationOverLifetime/velocityOverLifetime/noise/trails）；
    // bridge 按字段门控，不按 keys 推断。moduleEnabled 汇总块补齐
    // forceOverLifetime/limitVelocityOverLifetime/textureSheetAnimation/bySpeed 等开关键，
    // 已有键以 modules 为准（两者一致，审计 0 分歧），只补缺失键，不改既有值。
    if (s.modules && typeof s.modules === 'object') {
      o.modules = { ...s.modules }
      if (s.moduleEnabled && typeof s.moduleEnabled === 'object') {
        for (const [k, v] of Object.entries(s.moduleEnabled)) {
          if (!(k in o.modules)) o.modules[k] = v
        }
      }
    } else if (s.moduleEnabled && typeof s.moduleEnabled === 'object') {
      o.modules = { ...s.moduleEnabled }
    }
    // 原始 k 帧轨道（只读留痕）：rich min/max 双轨 + gradient 双组键 + 模块开关，
    // 完整进 o.tracks；渲染用派生字段（sizeCurve / overLife.* / sizeOL.keys / colorOL.grad）
    // 保持现状，不被覆盖。
    o.tracks = buildTracks(s)
    stats.tracks = (stats.tracks || 0) + o.tracks.length
    // Velocity over Lifetime 原始真值（x/y/z MinMaxCurve + space + speedModifier +
    // orbital/radial）；探针导出后直拷，bridge 按曲线重建，未导出时字段缺省、不挂行为。
    if (s.velocityOL && typeof s.velocityOL === 'object') o.velocityOL = s.velocityOL
    // Trails 模块标量/枚举设置；4 个曲线/渐变轨不复制数值，经 trackKey 指针引用
    // o.tracks 中对应轨道（单一真值在 tracks，避免双份）。
    const tr = s.trails && typeof s.trails === 'object' ? s.trails : null
    if (tr) {
      const trNum = (v) => (Number.isFinite(Number(v)) ? Number(v) : null)
      o.trails = {
        enabled: tr.enabled === true,
        mode: typeof tr.mode === 'string' ? tr.mode : null,
        ratio: trNum(tr.ratio),
        ribbonCount: trNum(tr.ribbonCount),
        minVertexDistance: trNum(tr.minVertexDistance),
        textureMode: typeof tr.textureMode === 'string' ? tr.textureMode : null,
        textureScale: Array.isArray(tr.textureScale)
          ? [Number(tr.textureScale[0]) || 1, Number(tr.textureScale[1]) || 1]
          : [1, 1],
        worldSpace: !!tr.worldSpace,
        dieWithParticles: !!tr.dieWithParticles,
        sizeAffectsWidth: !!tr.sizeAffectsWidth,
        sizeAffectsLifetime: !!tr.sizeAffectsLifetime,
        inheritParticleColor: !!tr.inheritParticleColor,
        attachRibbonsToTransform: !!tr.attachRibbonsToTransform,
        generateLightingData: !!tr.generateLightingData,
        lifetime: { trackKey: 'trails.lifetime' },
        widthOverTrail: { trackKey: 'trails.widthOverTrail' },
        colorOverTrail: { trackKey: 'trails.colorOverTrail' },
        colorOverLifetime: { trackKey: 'trails.colorOverLifetime' }
      }
    }
    // Size over Lifetime 原始曲线（mode/mult/keys）；bridge 优先用它重建 SizeOverLife，
    // keys 格式 [t, v, inTangent, outTangent]，采样值 = v × mult。
    if (s.sizeOL && Array.isArray(s.sizeOL.keys) && s.sizeOL.keys.length) {
      o.sizeOL = {
        mode: Number(s.sizeOL.mode) || 1,
        mult: Number(s.sizeOL.mult) || 1,
        keys: s.sizeOL.keys.map((k) => k.map(Number))
      }
    }
    o.size3D = !!s.size3D
    if (o.size3D) {
      o.sizeY = +(+s.sizeY.max).toFixed(4)
      o.sizeZ = +(+s.sizeZ.max).toFixed(4)
      // size3D 轴置换：mesh-axis.json 按网格 guid 给出最薄轴与建议映射（真值，不猜）。
      // suggestedMapping「size3D Y 优先映射到最薄轴 Z」→ 局部 [X,Y,Z] 取 Unity [X,Z,Y]，
      // 置换表 sizeAxis[localSlot] = unityAxis；未登记 guid 恒等 [0,1,2]。
      const axGuid = String(s.render?.meshGuid || '')
      const ax = meshAxisByGuid.get(axGuid)
      if (ax) {
        o.meshAxis = { thinnest: ax.thinnestAxis || null, extent: ax.axisExtent || null, mapping: ax.suggestedMapping || null }
        o.sizeAxis = ax.thinnestAxis === 'Z' ? [0, 2, 1] : [0, 1, 2]
      }
    }

    // Unity startRotation（随机初始朝向，弧度 MinMaxCurve）→ spin.angleMin/Max；
    // effects/消费端约定角度制（particles/桥接层再 degToRad），这里做弧度→角度换算。
    if (s.startRotation && typeof s.startRotation.max === 'number') {
      o.spin = o.spin || {}
      const rad2deg = (v) => +((Number(v) || 0) * 180 / Math.PI).toFixed(4)
      o.spin.angleMin = rad2deg(s.startRotation.min)
      o.spin.angleMax = rad2deg(s.startRotation.max)
    }

    // ④ startColor（Unity 真值：常量 / 两款 / 渐变）
    if (s.startColor) {
      o.startColor = {
        mode: s.startColor.mode,
        min: rgba(s.startColor.min),
        max: rgba(s.startColor.max),
        grad: s.startColor.grad || null
      }
    }

    // ⑤ 生命周期 / 发射 / 重力：Unity 真值（YAML 里这几个字段容易读错，寿命差一个数量级就会一直有粒子）
    o.emission = o.emission || {}
    // MinMaxCurve：mode 0/1 是单值（取 max），2/3 才是双值
    const twoVal = (r) => (r && r.mode >= 2 ? [r.min, r.max] : [r ? r.max : 0, r ? r.max : 0])
    const [lmin, lmax] = twoVal(s.lifetime)
    o.emission.lifetimeMin = +(+Math.min(lmin, lmax) || 0).toFixed(4)
    o.emission.lifetimeMax = +(+Math.max(lmin, lmax) || 0).toFixed(4)
    o.emission.duration = +(s.duration || 0).toFixed(4)
    o.emission.loop = !!s.looping
    o.emission.rate = +(s.rateMultiplier || 0).toFixed(4)
    o.emission.maxCount = s.maxParticles
    const [dmin, dmax] = twoVal(s.delay)
    o.emission.delay = +(+dmax || 0).toFixed(4)
    const bursts = Array.isArray(s.bursts) ? s.bursts : []
    o.emission.burst = bursts.length > 0
    if (bursts.length) {
      const first = bursts.reduce((a, b) => (a.count.max >= b.count.max ? a : b))
      o.emission.burstCount = Math.round(first.count.max)
      o.emission.burstTime = +first.t.toFixed(4)
    }
    // 只读留痕：全部 burst（t / count min-max / cycles），UI 对照表展示，不参与模拟。
    o.bursts = bursts.map((b) => ({
      t: +(Number(b.t) || 0).toFixed(4),
      mode: b.count && Number.isFinite(b.count.mode) ? b.count.mode : 0,
      countConstant: +(Number(b.count?.constant) || 0).toFixed(4),
      countMin: +(Number(b.count?.min) || 0).toFixed(4),
      countMax: +(Number(b.count?.max) || 0).toFixed(4),
      cycles: Number.isFinite(b.cycles) ? b.cycles : 1
    }))
    o.emission.maxParticles = s.maxParticles
    // ⑦ 发射器形状：Unity 的 radius（乘 shape.scale）决定撒点范围，
    // 漏掉它所有粒子会叠在一个点上（爆炸锥的火星就是一个大圆坨）
    const sh = s.shape || {}
    // ParticleSystemShapeType 的真实枚举（旧表把 4 当 circle、12 当 box，全库撒点形状都是错的）：
    // 0 Sphere / 1 SphereShell / 2 Hemisphere / 3 HemisphereShell / 4 Cone / 5 Box /
    // 7 ConeShell / 8 ConeVolume / 9 ConeVolumeShell / 10 Circle / 11 CircleEdge /
    // 12 SingleSidedEdge / 13 MeshRenderer / 14 SkinnedMeshRenderer / 15 BoxShell /
    // 16 BoxEdge / 17 Donut / 18 Rectangle
    const SHAPE = {
      0: 'sphere',
      1: 'sphere',
      2: 'hemisphere',
      3: 'hemisphere',
      4: 'cone',
      5: 'box',
      7: 'cone',
      8: 'cone',
      9: 'cone',
      10: 'circle',
      11: 'circle',
      12: 'singleSidedEdge',
      13: 'sphere',
      14: 'sphere',
      15: 'box',
      16: 'box',
      17: 'ring',
      18: 'rectangle'
    }
    o.emission.shape = SHAPE[sh.type] || o.emission.shape || 'sphere'
    // 只读留痕：Unity ShapeModule 原始枚举名与数值（探针 shape.shapeTypeName / shape.type）。
    o.shapeTypeName = typeof sh.shapeTypeName === 'string' && sh.shapeTypeName ? sh.shapeTypeName : null
    o.shapeEnum = typeof sh.type === 'number' ? sh.type : null
    // radius 是 Unity 的原始半径；椭球/扁盘由 shape.scale 单独表达（flattenShape 负责压扁）。
    // 之前把 radius × max(scale) 折进来，等于把椭球烘成球，还把 0.2 变成 0.04。
    o.emission.radius = +Math.max(0.0001, Number(sh.radius) || 0.1).toFixed(4)
    const isShell = [1, 3, 7, 9, 11, 15, 16].includes(Number(sh.type))
    o.emission.surface = isShell
    // Unity radiusThickness：1=体积填充，0=表面；探针显式导出时以探针为准，否则按壳/体类型推导。
    o.emission.radiusThickness = sh.radiusThickness != null ? Number(sh.radiusThickness) : isShell ? 0 : 1
    o.emission.coneAngle = +(Number(sh.angle) || 0).toFixed(3)
    // Unity Shape.arc（角度制 0..360）：arc 扇区之外不出粒子。spread 为历史字段名，arc 为语义别名。
    o.emission.arc = +(Number(sh.arc) || 360).toFixed(1)
    o.emission.spread = o.emission.arc
    o.emission.shapeScale = sh.scale
    // Unity Shape Module 位姿：先 scale(shape.scale) → 再 rotation(欧拉角, 度) → 再 translate(position)。
    o.emission.shapePosition = Array.isArray(sh.position) ? sh.position.map((v) => +v.toFixed(4)) : [0, 0, 0]
    o.emission.shapeRotation = Array.isArray(sh.rotation) ? sh.rotation.map((v) => +v.toFixed(4)) : [0, 0, 0]
    // Unity Shape.length（Edge 线段长度 / 锥高等，按形状解释）；探针未导出时写 null，不编值。
    o.emission.length = sh.length != null ? Number(sh.length) : null
    // Unity Arc Mode：0 Random / 1 Loop / 2 Ping-Pong / 3 BurstSpread；缺省写 null。
    o.emission.arcMode = typeof sh.arcMode === 'number' ? sh.arcMode : null
    // Unity Donut 环管半径：探针暂未导出时写 null，消费端用兜底比例，不编官方值。
    o.emission.donutRadius = sh.donutRadius != null ? Number(sh.donutRadius) : null
    o.motion = o.motion || {}
    o.motion.gravity = +(+s.gravity || 0).toFixed(4)
    const [spmin, spmax] = twoVal(s.speed)
    o.motion.speedMin = +(+spmin || 0).toFixed(4)
    o.motion.speedMax = +(+spmax || 0).toFixed(4)
    o.simSpace = s.simSpace

    // ⑤ colorOverLifetime 的 Unity 渐变（比 YAML 更可信）
    if (s.colorOL && s.colorOL.grad && s.colorOL.grad.c && s.colorOL.grad.c.length) {
      o.colorLife = { c: s.colorOL.grad.c, a: s.colorOL.grad.a }
    }

    // ⑥ 渲染器 + 贴图
    const r = s.render || {}
    o.render = o.render || {}
    o.render.unityMode = r.mode
    o.render.mode = MODE[r.mode] || o.render.mode
    o.render.minParticleSize = r.minPS
    o.render.maxParticleSize = r.maxPS
    o.render.pivot = r.pivot
    // Unity ParticleSystemRenderer 字段直拷：
    // align = RenderAlignment（ParticleSystemRenderSpace：View0/World1/Local2/Facing3/Velocity4）
    // sortingFudge = 排序偏置；lengthScale = 长度轴拉伸；velocityScale = 速度方向拉伸
    o.render.align = typeof r.align === 'number' ? r.align : 0
    o.render.alignName = r.alignmentName ?? null
    o.render.sortingFudge = typeof r.sortingFudge === 'number' ? r.sortingFudge : 0
    o.render.lengthScale = typeof r.lengthScale === 'number' ? r.lengthScale : 1
    o.render.velocityScale = typeof r.velocityScale === 'number' ? r.velocityScale : 0
    // Unity Renderer Normal Direction（0..1 光照法线偏向），官方默认 1；随 emission 透传供消费端读取。
    o.render.normalDirection = typeof r.normalDirection === 'number' ? r.normalDirection : 1
    o.emission = o.emission || {}
    o.emission.normalDirection = typeof r.normalDirection === 'number' ? r.normalDirection : 1
    o.render.mesh = r.mesh ?? null
    o.render.meshGuid = r.meshGuid ?? null
    // Unity 探针导出的网格原生包围盒（世界单位 {size, center, worldSize}）；缺失留 null，
    // 消费端按 1 渲染，不猜 0.01 等系数。
    o.render.meshBounds = r.meshBounds ?? null
    // legacy 手工 meshScale 倍率已废弃：网格尺度只认 meshBounds 最大轴 × 粒子 size。
    if (o.render.meshScale !== undefined) delete o.render.meshScale

    // Mesh 层 gradient 以 colorOL 为准：rgb 取 colorOL 色键（本预设为白），alpha 取 colorOL alpha 键；
    // 去掉 legacy 里手工写的 #e8f4ff 末段。alpha 键格式 [alpha, t]（探针实测）。
    if (r.mode === 4 && s.colorOL?.grad?.c?.length) {
      const g = s.colorOL.grad
      const lastC = g.c[g.c.length - 1] || [1, 1, 1]
      const rgb = lastC.slice(0, 3).map((v) => Math.round(Math.min(1, Math.max(0, Number(v) || 0)) * 255))
      const hex = '#' + rgb.map((x) => x.toString(16).padStart(2, '0')).join('')
      const aKeys = Array.isArray(g.a) ? g.a : []
      if (aKeys.length) {
        o.gradient = o.gradient || {}
        o.gradient.stops = aKeys
          .map(([alpha, t]) => ({
            t: +(Number(t) || 0).toFixed(4),
            color: hex,
            a: +(Number(alpha) ?? 1).toFixed(4)
          }))
          .sort((x, y) => x.t - y.t)
      }
    }

    const m0 = (s.mats || []).find((m) => m && (m.tex || m.mainTex))
    const mainSlot = m0 ? (m0.mainTex || null) : null
    // 兼容旧键 m.tex（裸贴图名）；新键 m.mainTex = {name, guid}
    const bareTex = m0 && typeof m0.tex === 'string' ? m0.tex : null
    // 内置判定：对象槽按 guid/name；裸名按内置注册表名。
    const builtinName = builtinNameOf(mainSlot) || (bareTex ? builtinNameOf({ name: bareTex }) : null)
    // 库内贴图名：裸名先查 textures 目录，对象槽按名再按 GUID 反查。
    const texName = bareTex
      ? texNames.get(bareTex.toLowerCase())
      : resolveTexSlot(mainSlot)
    if (builtinName) {
      // Unity 内置贴图：真图直连 builtin/<name>.png，不走应用侧自绘近似。
      pushBuiltinTexture(eff, o, builtinName)
    } else if (texName) {
      const id = texId(texName)
      o.render.textureId = id
      eff.textures = eff.textures || []
      if (!eff.textures.some((t) => t.id === id)) {
        eff.textures.push({
          id,
          name: texName,
          gen: '',
          params: { seed: 1, contrast: 1, softness: 0.5 },
          dataUrl: '/unity-presets/textures/' + encodeURIComponent(texName) + '.png'
        })
      }
      stats.textures++
    } else if (m0 && (bareTex || mainSlot)) {
      o.render.textureId = ''
      o.builtinTex = String((bareTex || mainSlot?.name || '')).trim()
    }

    const m = (s.mats || []).find((x) => x) || {}
    // Unity 侧 _USERAMP 是着色器浮点开关（材质一般不覆盖 → 默认 0），
    // 编辑器实测三色带只有它为 1 时才参与取色
    const mgF = m.name && nameToGuid ? nameToGuid.get(m.name) : null
    const fl = (mgF && matFloats[mgF]) || {}
    o.mat = {
      name: m.name || null,
      texName: m.tex || m.mainTex?.name || null,
      textureId: o.render.textureId,
      // 探针材质槽 {name, guid} 直拷（mainTex / detailNoise / detailMask）
      mainTexName: m.mainTex?.name ?? null,
      mainTexGuid: m.mainTex?.guid ?? null,
      detailNoiseName: m.detailNoise?.name ?? null,
      detailNoiseGuid: m.detailNoise?.guid ?? null,
      detailMask: m.detailMask?.name ?? null,
      channel: m.c_MainTextureChannel || null,
      alphaCh: m.c_MainAlphaChannel || null,
      alphaOv: null, // 解析到 _AlphaOverride 贴图后在下方写入通道权重
      ramp: [m.c_WhiteColor, m.c_MidColor, m.c_LastColor].filter(Boolean).map((c) => c.slice(0, 3)),
      useramp: m.f_USERAMP ?? fl._USERAMP ?? 0,
      clip: m.f_AlphaClip ? { on: m.f_AlphaClip > 0.5, cutoff: m.f_Alpha_Clip_Threshold ?? m.f_AlphaCutoff ?? 0.5 } : null,
      fresnel: m.f_Fresnel > 0.5 ? { power: m.f_FresnelPower ?? 1, scale: m.f_FresnelScale ?? 1 } : null,
      softFade: m.f_SoftFadeFactor ?? 1,
      blend: m.f_SrcBlend === 1 && m.f_DstBlend === 1 ? 'additive' : m.f_SrcBlend === 1 && m.f_DstBlend === 10 ? 'alpha' : m.f_SrcBlend === 5 && m.f_DstBlend === 10 ? 'alpha' : null,
      blendSrc: m.f_SrcBlend ?? null,
      blendDst: m.f_DstBlend ?? null,
      pan: m.pan || null,
      kw: m.kw || '',
      // 扭曲强度真值 = _DistortionIntensity；_DistortionEnable 是 inspector 开关，HLSL 未引用，
      // 不能当强度（本批全 0，错挂会把 0.1/0.03 的强度吞掉）。
      distort: Number(m.f_DistortionIntensity) || 0,
      // _DetailDistortionChannel：DetailNoise 参与扭曲的通道权重（本批 #7/#8/#10 取 R）。
      distortChannel: m.c_DetailDistortionChannel || null,
      // _DetailNoisePanning：DetailNoise UV 随时间平移；_DetailNoise_ST：噪声图自身 tiling/offset。
      distortPan: Array.isArray(m.detailNoisePan) ? m.detailNoisePan.slice(0, 2) : null,
      distortST: Array.isArray(m.detailNoise?.st) ? m.detailNoise.st.slice(0, 2) : null,
      distortOff: Array.isArray(m.detailNoise?.of) ? m.detailNoise.of.slice(0, 2) : null,
      hdrWhite: m.c_WhiteColor ? m.c_WhiteColor.slice(0, 3) : null
    }

    // _DetailNoise 贴图槽：内置真图 / 库内贴图解析进 effects.textures，渲染端按 distortTexId 取。
    // 该槽同时服务 UV 扭曲与（后续可接的）顶点偏移/抠形；强度为 0 时着色器分支自然关闭。
    const dSlot = m.detailNoise || null
    const dBuiltin = builtinNameOf(dSlot)
    const dLib = dBuiltin ? null : resolveTexSlot(dSlot)
    if (dBuiltin) {
      const did = pushBuiltinTexture(eff, o, dBuiltin, false)
      if (did) o.mat.distortTexId = did
    } else if (dLib) {
      o.mat.distortTexId = pushLibTexture(eff, dLib)
    }
    if (m.st) o.render.uvScale = m.st
    if (m.of) o.render.uvOffset = m.of

    // 材质为空（prefab 里 renderer 没挂材质）时 Unity 会走内置 Default-Particle（柔光点），
    // 真图直连 builtin/；缺失写 textureError 并计数，不回退应用侧近似图。
    if (!o.mat.texName) {
      const builtinOk = pushBuiltinTexture(eff, o, 'Default-Particle')
      if (builtinOk) o.mat.textureId = o.render.textureId
      o.mat.channel = [1, 1, 1, 0]
      o.mat.alphaCh = [0, 0, 0, 1]
      // Unity 内置 Default-Particle 是 alpha 混合（不是加色），所以它只是一层灰纱；
      // 一旦按加色画，几十个大贴片会直接糊成纯白铺满画面
      o.mat.blend = 'alpha'
      o.mat.blendSrc = 5
      o.mat.blendDst = 10
      o.render.blend = 'alpha'
    }

    // _AlphaOverride 第二张贴图：探针槽 m.alphaOverride = {name, guid}（兼容旧键 m.alphaTex / m.alphaTexGuid）。
    // 名字/guid 直拷留痕；只有 keyword 命中 _USEALPHAOVERRIDE 且能解析到库内贴图才写 alphaTexId；
    // 解析不到留空，不回退白色/柔光兜底（形状由 alpha 通道裁形，错兜底会画成实心方块）。
    const useAlphaOv = /_USEALPHAOVERRIDE/.test(String(m.kw || ''))
    const aoSlot = m.alphaOverride || (m.alphaTex ? { name: m.alphaTex, guid: m.alphaTexGuid } : null)
    const aoBuiltin = builtinNameOf(aoSlot)
    const aoResolved = aoBuiltin ? null : resolveTexSlot(aoSlot)
    o.mat.alphaTexName = aoSlot?.name ?? null
    o.mat.alphaTexGuid = aoSlot?.guid ?? null
    if (useAlphaOv && aoBuiltin && !o.mat.alphaTexId) {
      // AlphaOverride 槽命中内置贴图：真图直连 builtin/，缺失写报错不兜底。
      if (pushBuiltinTexture(eff, o, aoBuiltin)) o.mat.alphaTexId = texId(aoBuiltin)
      o.mat.alphaOv = m.c_AlphaOverrideChannel || [0, 0, 0, 1]
      stats.alphaTex = (stats.alphaTex || 0) + 1
    } else if (useAlphaOv && aoResolved && !o.mat.alphaTexId) {
      const id2 = texId(aoResolved)
      o.mat.alphaTexId = id2
      o.mat.alphaOv = m.c_AlphaOverrideChannel || [0, 0, 0, 1]
      eff.textures = eff.textures || []
      if (!eff.textures.some((t) => t.id === id2)) {
        eff.textures.push({
          id: id2,
          name: aoResolved,
          gen: '',
          params: { seed: 1, contrast: 1, softness: 0.5 },
          dataUrl: '/unity-presets/textures/' + encodeURIComponent(aoResolved) + '.png'
        })
      }
      stats.alphaTex = (stats.alphaTex || 0) + 1
    }
  }
  fs.writeFileSync(effPath, JSON.stringify(eff))
  stats.files++
}

console.log(JSON.stringify(stats))
