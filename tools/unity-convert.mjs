#!/usr/bin/env node
/**
 * unity-dump.json → FastVFX 工程（.vfx.json）
 *
 * unity-dump.json 由 tools/unity-dump.py 生成：已经扁平化过的 Unity 数据，
 * 每个粒子系统一段，曲线统一成 { time, value } 采样点，颜色统一成 [r,g,b,a] 0..1。
 *
 * 用法：
 *   node tools/unity-convert.mjs <unity-dump.json> [输出目录]
 *   node tools/unity-convert.mjs --selftest        # 用内置样例跑一遍，不需要 Unity 包
 *
 * 产出：
 *   <name>.vfx.json    可直接在编辑器「打开」里导入
 *   <name>-report.md   逐系统的映射 / 近似 / 丢弃清单
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SAMPLES = 9

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const hex2 = (v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')
const rgbHex = (c) => `#${hex2(c?.[0] ?? 1)}${hex2(c?.[1] ?? 1)}${hex2(c?.[2] ?? 1)}`

let uidSeq = 0
const uid = (p) => `${p}${Date.now().toString(36).slice(-3)}${(uidSeq++).toString(36)}`

/* ----------------------------- 曲线 / 颜色 ----------------------------- */

/** 统一曲线形态：数组采样点 / Unity MinMaxCurve / 常数 */
function pointsOf(src, duration = 1) {
  if (src == null) return null
  if (typeof src === 'number') return [{ t: 0, v: src }, { t: 1, v: src }]
  if (Array.isArray(src)) {
    const pts = src
      .filter((p) => p && Number.isFinite(num(p.t ?? p.time, NaN)))
      .map((p) => ({ t: clamp(num(p.t ?? p.time), 0, 1), v: num(p.v ?? p.value) }))
    return pts.length ? pts : null
  }
  if (src.points) return pointsOf(src.points, duration)
  if (src.m_MinMaxCurve) return pointsOf(src.m_MinMaxCurve, duration)
  if (src.m_Curve) {
    const inner = src.m_Curve
    const arr = Array.isArray(inner) ? inner : Array.isArray(inner.m_Curve) ? inner.m_Curve : null
    if (arr) {
      const total = num(src.m_Curve?.m_Curve?.length ? duration : duration, duration) || 1
      const keys = arr
        .map((k) => ({
          t: clamp(num(k.time ?? k.m_Time) / (src.timeInSecs ? total : 1), 0, 1),
          v: num(k.value ?? k.m_Value)
        }))
        .sort((a, b) => a.t - b.t)
      if (keys.length) return keys
    }
    if (typeof src.m_Curve === 'number') return pointsOf(src.m_Curve, duration)
  }
  if (typeof src.min === 'number' || typeof src.max === 'number') {
    const lo = num(src.min, num(src.max, 0))
    const hi = num(src.max, num(src.min, 0))
    return [{ t: 0, v: (lo + hi) / 2 }, { t: 1, v: (lo + hi) / 2 }]
  }
  return null
}

/** 采样成固定点数，转成 FastVFX 的 Curve（t 归一化 0..1） */
function curve(src, fallback, duration = 1) {
  const pts = pointsOf(src, duration)
  if (!pts) return { points: fallback.map(([t, v]) => ({ t, v })) }
  if (pts.length === 1) return { points: [{ t: 0, v: pts[0].v }, { t: 1, v: pts[0].v }] }
  // 稀疏关键帧补到 SAMPLES 个采样点，保证编辑器里曲线形态接近原版
  const out = []
  for (let i = 0; i < SAMPLES; i++) {
    const t = i / (SAMPLES - 1)
    out.push({ t, v: sampleAt(pts, t) })
  }
  return { points: out }
}

function sampleAt(pts, t) {
  if (t <= pts[0].t) return pts[0].v
  const last = pts[pts.length - 1]
  if (t >= last.t) return last.v
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    if (t >= a.t && t <= b.t) {
      const k = b.t - a.t < 1e-6 ? 0 : (t - a.t) / (b.t - a.t)
      return a.v + (b.v - a.v) * k
    }
  }
  return last.v
}

/** Unity 的 MinMax：区间两端各取一条曲线 */
function rangeOf(src, duration) {
  // dump 里 range 字段就是 [lo, hi] 两个数字，别当成采样点数组
  if (Array.isArray(src) && src.every((v) => typeof v === 'number')) {
    return [Math.min(...src), Math.max(...src)]
  }
  if (src && typeof src === 'object' && !Array.isArray(src)) {
    const lo = pointsOf(src.min, duration)
    const hi = pointsOf(src.max, duration)
    if (lo && hi) {
      const minV = Math.min(...lo.map((p) => p.v))
      const maxV = Math.max(...hi.map((p) => p.v))
      return [minV, maxV]
    }
  }
  const one = pointsOf(src, duration)
  if (!one) return [0, 0]
  const vs = one.map((p) => p.v)
  return [Math.min(...vs), Math.max(...vs)]
}

/** 颜色：支持数组渐变 / Unity 渐变（m_ColorKeys + m_AlphaKeys） */
function gradient(src, fallback) {
  const stops = []
  const push = (t, c, a) => {
    const tt = clamp(num(t), 0, 1)
    const al = a == null ? 1 : clamp(num(a), 0, 1)
    stops.push({ t: tt, color: rgbHex(Array.isArray(c) ? c : [1, 1, 1]), a: al < 0.999 ? al : undefined })
  }
  if (Array.isArray(src)) {
    for (const s of src) push(s.t ?? s.time, s.color ?? s.c, s.a ?? (s.color ? s.color[3] : 1))
  } else if (src && (src.colorKeys || src.m_ColorKeys || src.stops)) {
    const keys = src.colorKeys || src.m_ColorKeys || src.stops || []
    const alphas = src.alphaKeys || src.m_AlphaKeys || []
    for (const k of keys) {
      const col = k.color ?? k.m_Color ?? k.c
      const c = Array.isArray(col)
        ? col
        : [num(col?.r, 1), num(col?.g, 1), num(col?.b, 1)]
      push(k.time ?? k.m_Time, c, 1)
    }
    for (const k of alphas) {
      if (!stops.length) {
        push(k.time ?? k.m_Time, [1, 1, 1], k.alpha ?? k.m_Alpha)
      }
    }
    // 把 alpha 并到最近的色标上
    for (const k of alphas) {
      const t = clamp(num(k.time ?? k.m_Time), 0, 1)
      let best = stops[0]
      for (const s of stops) if (Math.abs(s.t - t) < Math.abs(best.t - t)) best = s
      const al = clamp(num(k.alpha ?? k.m_Alpha, 1), 0, 1)
      if (al < 0.999) best.a = al
    }
  }
  if (stops.length >= 2) {
    stops.sort((a, b) => a.t - b.t)
    return { stops }
  }
  return { stops: fallback.map(([t, color]) => ({ t, color })) }
}

/* ----------------------------- 枚举映射 ----------------------------- */

const SHAPE_MAP = {
  sphere: 'sphere',
  hemisphere: 'sphere',
  cone: 'cone',
  box: 'box',
  mesh: 'sphere',
  conevolume: 'cone',
  circle: 'circle',
  circleedge: 'ring',
  donut: 'ring',
  rectangle: 'box',
  edge: 'ring'
}

function mapShape(s) {
  const raw = String(s?.type ?? s?.shapeType ?? s ?? 'sphere').toLowerCase().replace(/[^a-z]/g, '')
  return { shape: SHAPE_MAP[raw] || 'sphere', known: raw in SHAPE_MAP }
}

function mapBlend(mat) {
  const kw = JSON.stringify(mat?.keywords || mat?.shaderKeywords || mat?.shaderName || '').toLowerCase()
  if (kw.includes('additive') || kw.includes('add')) return 'additive'
  if (kw.includes('multiply') || kw.includes('mul')) return 'multiply'
  if (kw.includes('alpha') || kw.includes('transparent') || kw.includes('premultiplied')) return 'alpha'
  return 'additive'
}

/* ----------------------------- 单个粒子系统 ----------------------------- */

function convertSystem(sys, ctx) {
  const report = { name: sys.name || sys.gameObject || 'Unity 发射器', mapped: [], approx: [], dropped: [] }
  const duration = Math.max(0.1, num(sys.lengthInSec, num(sys.duration, 2)))
  const maxCount = clamp(num(sys.maxParticles, 2000), 10, 20000)
  const shape = mapShape(sys.shape)
  const lifetime = sys.lifetime ? rangeOf(sys.lifetime, duration) : [0.6, 1.2]
  const speed = sys.speed ? rangeOf(sys.speed, duration) : [1, 2]
  const sizeRange = sys.size ? rangeOf(sys.size, duration) : [0.3, 0.6]
  const em = sys.emission || {}
  const bursts = Array.isArray(em.bursts) ? em.bursts : []
  const burstCount = bursts.length ? Math.max(...bursts.map((b) => num(b.count, 10))) : Math.max(1, Math.round(num(em.rate, maxCount / 2) * 0.2))
  const burstGap = bursts.length > 1
    ? Math.max(0.02, ...bursts.slice(1).map((b, i) => num(b.time, 0) - num(bursts[i].time, 0)))
    : num(sys.loopInterval, 0)

  const renderMode = String(sys.renderMode || '').toLowerCase()
  const isMesh = renderMode === 'mesh'
  // Unity 的渲染模式决定贴片怎么摆，不能只分"网格/贴片"两类
  const modeKind = isMesh
    ? 'mesh'
    : renderMode === 'horizontalbillboard'
      ? 'horizontal'
      : renderMode === 'verticalbillboard'
        ? 'vertical'
        : renderMode === 'none'
          ? 'none'
          : renderMode === 'stretch'
            ? 'stretch'
            : 'billboard'
  const meshGeo = isMesh ? guessMeshGeo(sys) : 'shard'

  const gradFallback = [
    [0, '#ffffff'],
    [0.5, '#ffd9a0'],
    [1, '#2a0a00']
  ]
  const colorSrc = sys.colorOverLifetime || sys.startColor
  if (sys.colorOverLifetime) report.mapped.push('Color over Lifetime → 生命内颜色渐变')
  else if (sys.startColor) report.approx.push('只有 Start Color，渐变按首帧单色近似')

  const vel = sys.velocity
  const velCurves = {}
  let velOk = false
  if (vel) {
    for (const axis of ['x', 'y', 'z']) {
      const pts = pointsOf(vel[axis], duration)
      if (pts) {
        velCurves[axis] = pts
        velOk = true
      }
    }
    if (velOk) report.mapped.push('Velocity over Lifetime → velOverLife 三轴曲线')
    if (String(vel.space || '').toLowerCase().includes('local')) {
      report.approx.push('Velocity over Lifetime 是 Local 空间，转换后按世界空间使用（方向可能偏转）')
    }
    if (vel.orbital || vel.radial) report.dropped.push('Velocity over Lifetime 的 Orbital / Radial 分量')
  }

  const noise = sys.noise
  const noiseOn = !!noise && num(noise.strength, 0) > 0
  if (noiseOn) report.mapped.push('Noise → 分层噪声（强度/频率/滚动/阻尼/倍频）')

  const sheet = sys.textureSheet
  const cols = num(sheet?.cols, 0)
  const rows = num(sheet?.rows, 0)
  const fbOn = sheet && (cols > 1 || rows > 1)
  if (fbOn) report.mapped.push(`Texture Sheet Animation → 序列帧 ${cols}×${rows}`)

  const col = sys.collision
  const collideOn = !!col && (col.enabled === undefined || col.enabled)
  if (collideOn) {
    report.approx.push('Collision（Plane / World）→ 只保留地面高度与反弹系数，世界碰撞体不还原')
    report.dropped.push('Collision 的 Collider 引用、Lifetime Loss、Quality')
  }

  const rot = sys.rotation
  const ang = rot ? rangeOf(rot.speed ?? rot.angularVelocity, duration) : [0, 0]

  const doc = {
    id: uid('p'),
    kind: 'particles',
    name: sys.name || sys.gameObject || 'Unity 发射器',
    visible: sys.visible !== false,
    transform: {
      position: sys.position ? [num(sys.position[0]), num(sys.position[1]), num(sys.position[2])] : [0, 0, 0],
      rotation: sys.rotationEuler ? sys.rotationEuler.map((v) => num(v)) : [0, 0, 0],
      scale: sys.scale ? sys.scale.map((v) => (Math.abs(num(v)) < 1e-6 ? 1 : num(v))) : [1, 1, 1]
    },
    emission: {
      rate: bursts.length ? 0 : Math.max(0, num(em.rate, 0)),
      // Unity Start Delay：不还原会让所有层在 t=0 同时起爆，时序与层次全错
      delay: Math.max(0, num(sys.startDelay?.[1], 0)),
      duration: num(sys.duration, 0),
      loop: sys.looping !== false,
      burst: bursts.length > 0 || num(sys.burstAtStart, 0) > 0,
      burstCount,
      burstInterval: burstGap,
      lifetimeMin: Math.max(0.02, lifetime[0]),
      lifetimeMax: Math.max(lifetime[0] + 0.01, lifetime[1]),
      shape: shape.shape,
      radius: Math.max(0.001, num(sys.shape?.radius, 0.1)),
      size: sys.shape?.box ? sys.shape.box.map((v) => num(v)) : [1, 0.2, 1],
      coneAngle: clamp(num(sys.shape?.angle, 0), 0, 90),
      surface: !!sys.shape?.surface
    },
    motion: {
      speedMin: speed[0],
      speedMax: speed[1],
      direction: [0, 1, 0],
      spread: shape.shape === 'cone' ? 0 : clamp(num(sys.shape?.angle, 18), 0, 180),
      gravity: [0, num(sys.gravityModifier, 0) * -9.81, 0],
      damping: num(sys.damping, 0.2),
      turbulence: 0,
      turbulenceScale: 1.2,
      radial: 0,
      swirl: 0
    },
    sizeBase: Math.max(0.01, sizeRange[1] || 0.4),
    clusters: 1,
    clusterRadius: 0,
    sizeCurve: curve(sys.sizeOverLifetime, [
      [0, sizeRange[0] / (sizeRange[1] || 1) || 1],
      [1, 1]
    ], duration),
    speedCurve: { points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
    spinCurve: { points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
    gradient: gradient(colorSrc, gradFallback),
    brightness: mapBlend(sys.material) === 'additive' ? 1.4 : 1,
    spin: {
      angleMin: num(sys.startRotation?.[0], 0),
      angleMax: num(sys.startRotation?.[1], 0),
      speedMin: ang[0],
      speedMax: ang[1],
      align: num(sys.renderAlignment ?? sys.renderAlign, 0),
      // Unity 只有 Render Mode = StretchedBillboard 才沿速度拉伸；
      // 普通 Billboard 带 m_LengthScale 也不会拉伸，照抄会把贴片拉成几十米长条。
      stretch: modeKind === 'stretch' ? clamp(num(sys.lengthScale, 1), 0, 2.5) : 0
    },
    render: {
      textureId: ctx.textureIdBySystem(sys),
      blend: mapBlend(sys.material),
      maxCount,
      opacity: 1,
      fadeIn: 0.1,
      fadeOut: 0.3,
      mode: modeKind === 'mesh' ? 'mesh' : 'billboard',
      // Unity Render Mode：horizontal = 水平躺地，vertical = 竖直绕 Y 轴朝相机
      orient: modeKind === 'horizontal' ? 'flat' : modeKind === 'vertical' ? 'vertical' : 'billboard',
      hidden: modeKind === 'none',
      meshGeo,
      meshAsset: sys.meshName || '',
      // 网格来源 guid：库里据此精确定位 FBX，避免同名近似匹配挂错模型
      meshGuid: sys.meshGuid || '',
      // 材质 Tiling/Offset：Unity 用 ST 选贴图区域，不还原 UV 必错
      uvScale: Array.isArray(sys.uvScale) && sys.uvScale.length === 2 ? sys.uvScale.map(Number) : [1, 1],
      uvOffset: Array.isArray(sys.uvOffset) && sys.uvOffset.length === 2 ? sys.uvOffset.map(Number) : [0, 0],
      // Unity 的 startSize 只给 X，Y/Z 单独给；比例不还原会把长条贴片渲成正方形。
      // 注意：只有 startSize3D 打开时 Y/Z 才生效，否则 Unity 用 X 作为统一尺寸。
      sizeAspect: [
        1,
        sys.size3D
          ? Math.max(0.05, Math.min(20, num(sys.sizeY?.[1], sizeRange[1]) / Math.max(1e-4, sizeRange[1] || 1)))
          : 1
      ],
      flipbook: {
        enabled: !!fbOn,
        cols: Math.max(1, cols || 1),
        rows: Math.max(1, rows || 1),
        holdLast: num(sheet?.cycleCount, 1) >= 1,
        fps: Math.max(1, num(sheet?.fps, 20))
      }
    },
    velOverLife: {
      enabled: velOk,
      x: curve(velCurves.x, [[0, 0], [1, 0]], duration),
      y: curve(velCurves.y, [[0, 0], [1, 0]], duration),
      z: curve(velCurves.z, [[0, 0], [1, 0]], duration)
    },
    noise: {
      enabled: noiseOn,
      strength: num(noise?.strength, 0.8),
      frequency: num(noise?.frequency, 1.6),
      scroll: num(noise?.scroll, 0.5),
      damping: num(noise?.damping, 0.4),
      octaves: clamp(Math.round(num(noise?.octaves, 3)), 1, 4)
    },
    collide: {
      enabled: collideOn,
      floor: num(col?.floor, 0),
      bounce: clamp(num(col?.bounce, 0.3), 0, 1),
      friction: clamp(num(col?.friction, 0.7), 0, 1),
      kill: !!col?.kill
    },
    sub: { enabled: false, targetId: '', trigger: num(sys.subHitGround) ? 'ground' : 'death', count: 5, inherit: 0.3, spread: 45 }
  }

  // 光照 / 拖尾 / 自定义 shader 这类没有可迁移语义的模块，明确记账
  if (!shape.known) report.approx.push(`形状 ${sys.shape?.type ?? '?'} → 按球体近似`)
  if (sys.trails) report.dropped.push('Trails 模块')
  if (sys.lights) report.dropped.push('Lights 模块')
  if (sys.renderMode && !isMesh && String(sys.renderMode).toLowerCase().includes('billboard')) report.mapped.push('Render Mode Billboard')
  if (isMesh) report.approx.push(`Mesh 渲染模式 → 实体几何 ${meshGeo}（Unity 自定义 mesh 不随参数走）`)
  if (sys.material?.shaderName) report.dropped.push(`自定义 Shader「${sys.material.shaderName}」（只能用内置混合模式近似）`)

  return { doc, report, sys }
}

function guessMeshGeo(sys) {
  const hint = `${sys.meshName || ''} ${sys.name || ''}`.toLowerCase()
  if (/cube|box|block|砖|方/.test(hint)) return 'box'
  if (/crystal|gem|ice|冰|晶/.test(hint)) return 'crystal'
  if (/rock|stone|debris|石|碎/.test(hint)) return 'rock'
  return 'shard'
}

function textureIdBySystem(sys) {
  // 材质没有 _MainTex 时 Unity 实际渲染的是顶点色/程序化软边，
  // 用内置「火焰」贴图会把 1/4 的系统都糊成火舌，改用柔光圆。
  if (!sys.texture) return 'tex_glow'
  const slug = String(sys.texture).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
  return `tex_u_${slug}`
}

/* ----------------------------- 工程组装 ----------------------------- */

function convertDump(dump, opts = {}) {
  const baseDir = opts.baseDir || '.'
  const textures = []
  const bySlug = new Map()
  for (const t of dump.textures || []) {
    const slug = String(t.name || t.file || 'tex').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
    if (!slug || bySlug.has(slug)) continue
    let dataUrl = t.dataUrl
    if (!dataUrl && t.file) {
      const abs = path.resolve(baseDir, t.file)
      if (fs.existsSync(abs)) {
        const ext = path.extname(abs).toLowerCase() === '.jpg' ? 'jpeg' : 'png'
        dataUrl = `data:image/${ext};base64,${fs.readFileSync(abs).toString('base64')}`
      }
    }
    const asset = { id: `tex_u_${slug}`, name: t.name || slug, gen: '', params: { seed: 1, contrast: 1, softness: 0.5 }, dataUrl }
    bySlug.set(slug, asset.id)
    textures.push(asset)
  }

  const objects = []
  const reports = []
  const sysByName = new Map()
  for (const sys of dump.particles || []) {
    const name = sys.name || sys.gameObject || ''
    const ctx = {
      textureIdBySystem: (s) => {
        if (!s.texture) return 'tex_glow'
        const slug = String(s.texture).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
        return bySlug.get(slug) || `tex_u_${slug}`
      }
    }
    const { doc, report } = convertSystem(sys, ctx)
    objects.push(doc)
    reports.push(report)
    if (name) sysByName.set(String(name).toLowerCase(), doc)
  }

  // 第二遍：子发射按名字接线（Unity 侧存的是引用，dump 里只剩目标名）
  for (const sys of dump.particles || []) {
    const subs = sys.subEmitters || []
    if (!subs.length) continue
    const owner = objects.find((o) => o.name === (sys.name || sys.gameObject))
    if (!owner) continue
    const target = subs.find((s) => s.target)
    const hit = target ? sysByName.get(String(target.target).toLowerCase()) : null
    if (hit && hit.id !== owner.id) {
      owner.sub.enabled = true
      owner.sub.targetId = hit.id
      owner.sub.trigger = String(target.trigger || 'death').includes('ground') ? 'ground' : 'death'
      owner.sub.count = clamp(num(target.count, 5), 1, 40)
      owner.sub.inherit = clamp(num(target.inherit, 0.3), 0, 1)
      owner.sub.spread = clamp(num(target.spread, 45), 0, 180)
      reports.find((r) => r.name === owner.name)?.mapped.push(`Sub Emitters → 「${hit.name}」(${owner.sub.trigger})`)
    } else {
      reports.find((r) => r.name === owner.name)?.dropped.push('Sub Emitters 目标未在 dump 里找到')
    }
  }

  const duration = Math.max(
    0.5,
    ...objects.map((o) => {
      const e = o.emission
      return Math.max(0, num(e.duration, 0)) + Math.max(e.lifetimeMax, 0.5)
    }),
    num(dump.duration, 2)
  )

  // Unity 特效的世界尺寸常常只有 0.1~1 米（挂在角色骨骼上），
  // 用固定相机必然糊成一团。这里按实际内容包围盒自动取景。
  const bbox = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
  for (const o of objects) {
    if (o.render.hidden) continue
    const p = o.transform.position
    const sc = o.transform.scale
    const sMax = Math.max(...o.sizeCurve.points.map((q) => Math.abs(q.v)), 1)
    const half = Math.abs(o.sizeBase) * sMax * Math.max(...sc.map(Math.abs)) * 0.5
    const travel = Math.abs(o.motion.speedMax) * Math.max(0, o.emission.lifetimeMax) * Math.max(...sc.map(Math.abs)) * 0.5
    const r = Math.max(half, 0.02) + travel + Math.abs(o.emission.radius || 0)
    for (let i = 0; i < 3; i++) {
      bbox.min[i] = Math.min(bbox.min[i], p[i] - r)
      bbox.max[i] = Math.max(bbox.max[i], p[i] + r)
    }
  }
  const hasBox = Number.isFinite(bbox.min[0])
  const center = hasBox ? [0, 1, 2].map((i) => (bbox.min[i] + bbox.max[i]) / 2) : [0, 1, 0]
  const radius = hasBox
    ? Math.max(0.05, Math.hypot(bbox.max[0] - bbox.min[0], bbox.max[1] - bbox.min[1], bbox.max[2] - bbox.min[2]) / 2)
    : 1
  const dist = Math.max(0.4, radius * 2.4 / Math.tan((46 * Math.PI) / 360))

  const doc = {
    version: 1,
    name: dump.name || opts.name || 'Unity 还原特效',
    duration: Number(duration.toFixed(2)),
    loop: true,
    bg: '#08090f',
    grid: true,
    bloom: true,
    bloomStrength: 0.5,
    camera: { position: [0, 2.2, 6.2], target: [0, 1, 0], fov: 46 },
    objects,
    tracks: [],
    textures,
    modelAssets: []
  }
  fitCamera(doc)

  return { doc, reports, textures }
}

/**
 * 按实际内容包围盒自动取景：Unity 特效的世界尺寸从 0.1 到几十米不等，
 * 固定相机必然要么糊成一团要么看不见。库里缩放归一化之后要再调用一次。
 */
export function fitCamera(doc) {
  const objs = (doc.objects || []).filter((o) => o.kind === 'particles' && !(o.render && o.render.hidden))
  if (!objs.length) return
  const samples = []
  for (const o of objs) {
    const p = o.transform?.position || [0, 0, 0]
    const sc = o.transform?.scale || [1, 1, 1]
    const sMax = Math.max(...(o.sizeCurve?.points || []).map((q) => Math.abs(q.v)), 1)
    const scl = Math.max(...sc.map(Math.abs), 1e-4)
    const half = Math.abs(Number(o.sizeBase) || 0.3) * sMax * scl * 0.5
    // 只按寿命前 35% 的位移取景：Unity 里大量粒子靠阻尼/重力减速，
    // 拿满寿命位移算包围盒会把镜头推到几十米外，特效看起来又小又空。
    const travel = Math.abs(Number(o.motion?.speedMax) || 0) * Math.max(0, Number(o.emission?.lifetimeMax) || 0) * 0.35 * scl
    const spread = Math.abs(Number(o.emission?.radius) || 0) * scl
    const r = Math.max(half, 0.02) + travel + spread
    samples.push({ p, r, half })
  }
  if (!samples.length) return
  // 取景以「最大粒子尺寸」为主：Unity 特效的视觉主体是尺寸最大的那层贴片，
  // 高速小火星飞出很远但只有几像素，用它算包围盒会把镜头推到几十米外。
  const sorted = [...samples].sort((a, b) => a.r - b.r)
  const mid = sorted[Math.floor(sorted.length / 2)]
  const center = [...mid.p]
  let radius = 0
  for (const s of samples) {
    const d = Math.hypot(s.p[0] - center[0], s.p[1] - center[1], s.p[2] - center[2])
    radius = Math.max(radius, d + s.half + Math.min(s.r - s.half, 0.6) * 0.5)
  }
  radius = Math.max(0.06, radius * 0.8)
  const fov = 46
  const dist = Math.max(0.25, radius * 1.35 / Math.tan((fov * Math.PI) / 360))
  doc.camera = {
    position: [
      Number((center[0] + dist * 0.30).toFixed(4)),
      Number((center[1] + dist * 0.18).toFixed(4)),
      Number((center[2] + dist * 0.95).toFixed(4))
    ],
    target: center.map((v) => Number(v.toFixed(4))),
    fov
  }
  return doc.camera
}

function reportMarkdown(name, reports, dump) {
  const lines = [`# ${name} 转换报告`, '']
  lines.push(`- 粒子系统：${reports.length} 个`)
  lines.push(`- 贴图：${(dump.textures || []).length} 张`)
  const global = []
  if ((dump.particles || []).some((p) => p.material?.shaderName)) global.push('存在自定义 Shader，只能用内置加色/透明/正片叠底近似，外观需人工对照')
  if ((dump.particles || []).some((p) => p.trails)) global.push('存在 Trails 模块，未还原')
  if ((dump.particles || []).some((p) => p.lights)) global.push('存在 Lights 模块，未还原')
  if ((dump.particles || []).some((p) => String(p.renderMode || '').toLowerCase().includes('mesh'))) global.push('存在 Mesh 渲染模式的粒子，几何换成内置图元近似')
  if (global.length) {
    lines.push('', '## 全局限制', '')
    for (const g of global) lines.push(`- ${g}`)
  }
  for (const r of reports) {
    lines.push('', `## ${r.name}`, '')
    if (r.mapped.length) for (const m of r.mapped) lines.push(`- ✅ ${m}`)
    if (r.approx.length) for (const m of r.approx) lines.push(`- ≈ ${m}`)
    if (r.dropped.length) for (const m of r.dropped) lines.push(`- ✕ ${m}`)
    if (!r.mapped.length && !r.approx.length && !r.dropped.length) lines.push('- 无模块可映射')
  }
  return lines.join('\n') + '\n'
}

/* ----------------------------- CLI ----------------------------- */

const isMain = (() => {
  try {
    return !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  } catch {
    return false
  }
})()

function run(input, outDir, opts = {}) {
  const dump = JSON.parse(fs.readFileSync(input, 'utf8'))
  const { doc, reports, textures } = convertDump(dump, { baseDir: path.dirname(path.resolve(input)), ...opts })
  fs.mkdirSync(outDir, { recursive: true })
  const slug = (opts.slug || doc.name || 'unity-effect').replace(/[\\/:*?"<>|\s]+/g, '-')
  const jsonPath = path.join(outDir, `${slug}.vfx.json`)
  const mdPath = path.join(outDir, `${slug}-report.md`)
  fs.writeFileSync(jsonPath, JSON.stringify(doc, null, 2))
  fs.writeFileSync(mdPath, reportMarkdown(doc.name, reports, dump))
  return { jsonPath, mdPath, doc, reports, textures }
}

export { convertDump, reportMarkdown, convertSystem }

const args = process.argv.slice(2)
if (!isMain) {
  // 被 tools/unity-library.mjs 之类 import 时只提供函数，不跑 CLI
} else if (args[0] === '--selftest') {
  const sample = path.join(HERE, 'fixtures', 'unity-dump-sample.json')
  const out = path.join(HERE, 'fixtures', 'out')
  const r = run(sample, out, { slug: 'unity-sample' })
  console.log(`✓ ${r.jsonPath}`)
  console.log(`✓ ${r.mdPath}`)
  console.log(`  对象 ${r.doc.objects.length}，贴图 ${r.doc.textures.length}，时长 ${r.doc.duration}s`)
  for (const rep of r.reports) {
    console.log(
      `  ${rep.name}: mapped ${rep.mapped.length} / approx ${rep.approx.length} / dropped ${rep.dropped.length}`
    )
  }
  process.exit(0)
} else if (!args[0]) {
  console.error('用法：node tools/unity-convert.mjs <unity-dump.json> [输出目录]  |  --selftest')
  process.exit(1)
} else {
  const out = args.find((a) => !a.startsWith('--') && a !== args[0]) || path.join(path.dirname(args[0]), 'fastvfx-out')
  const slugArg = args.find((a) => a.startsWith('--slug='))
  const r = run(args[0], out, slugArg ? { slug: slugArg.slice('--slug='.length) } : {})
  console.log(`✓ ${r.jsonPath}`)
  console.log(`✓ ${r.mdPath}`)
}
