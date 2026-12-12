/**
 * Unity api raw dump → 运行时 EffectDoc 的内存级纯函数转换器。
 *
 * 输入：`public/unity-presets/unity-api/<slug>.json` 原始 dump（`{prefab,id,systems}`）。
 * 输出：与运行时 schema 完全兼容的 EffectDoc（objects / tracks / textures / 顶层元信息）。
 *
 * 纯函数契约：
 *  - 无副作用、无写盘、无网络请求；不读 `effects/*.vfx.json` 作输入或兜底。
 *  - 同一 api 输入两次调用，输出深度相等（无 Date / Math.random / 全局可变状态）。
 *  - 所有随机槽在运行时由分流 RNG 分配；本模块只做字段翻译，不取随机值。
 *
 * 参考映射起点：`tools/unity-apply-api.mjs`（旧离线转换器）。本实现修掉其已知偏差：
 *  - mainTexGuid 为空时不再强制回退 Default-Particle 白面片；
 *  - burst 计数按 api `count` 区间/常数真值，不把 1 重映射成 30；
 *  - shape radius / startSpeed 直取 api 真值，不叠 0.1 / 5 的旧兜底；
 *  - size 直接来自 api `size`，不再叠 legacy meshScale 倍率；
 *  - colorOL / startColor 按 MinMaxGradient 真值翻译，不做 YAML 重映射。
 */
import type {
  ColorStop,
  CurveTrack,
  Custom1Component,
  EffectDoc,
  ParticleDoc,
  TextureAsset,
  Vec3
} from './types'

// ---------------------------------------------------------------------------
// 索引类型（与 public/unity-presets 下的 json 形状对齐；宽松标注，避免强耦合）
// ---------------------------------------------------------------------------
export interface ConverterIndexes {
  meshesIndex?: {
    byGuid?: Record<string, Array<{ name?: string; file?: string }>>
    meshes?: Record<string, { file?: string }>
  }
  texturesIndex?: {
    textures?: Record<string, { guid?: string; file?: string; srgb?: boolean; normal?: boolean; wrap?: string; wrapU?: string; wrapV?: string; filterMode?: number; enableMipMap?: number }>
  }
  manifest?: {
    effects?: Array<{ id: string; name: string; duration?: number; file: string }>
  }
}

type AnyObj = Record<string, any>

// ---------------------------------------------------------------------------
// 内置贴图注册表（与 tools/unity-builtin-probe.mjs 同口径）
// ---------------------------------------------------------------------------
const BUILTIN_NAMES = new Set([
  'Default-Particle',
  'Default-White',
  'Default-Black',
  'Default-Gray',
  'Default-NormalMap',
  'Default-CubeMap',
  'Default-Diffuse',
  'Default-Bump',
  'Default-Custom'
])
const RE_ZERO_GUID = /^0{32}$/
const RE_BUILTIN_EXTRA_GUID = /^0{16}f000000000000000$/

function builtinNameOf(slot: any): string | null {
  if (!slot || typeof slot !== 'object') return null
  const guid = slot.guid ? String(slot.guid) : ''
  const name = slot.name ? String(slot.name) : null
  if (RE_ZERO_GUID.test(guid) || RE_BUILTIN_EXTRA_GUID.test(guid)) return name || 'Default-Particle'
  if (name && (BUILTIN_NAMES.has(name) || name.startsWith('Default-'))) return name
  return null
}

/** tex_u_<slug>：与离线转换器 / 运行时贴图 id 约定一致 */
function texId(name: string): string {
  return (
    'tex_u_' +
    String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
  )
}

// ---------------------------------------------------------------------------
// MinMaxCurve / MinMaxGradient 取值工具
// ---------------------------------------------------------------------------
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 常数/曲线轨上界：max 优先，缺失回退 constant；都缺失回退 0 */
function mmMax(r: any): number {
  if (!r || typeof r !== 'object') return 0
  if (isFiniteNum(r.max)) return r.max
  if (isFiniteNum(r.constant)) return r.constant
  return 0
}

/** MinMaxCurve 双值：mode 2/3 才是双值，否则两端都取上界 */
function twoVal(r: any): [number, number] {
  if (!r || typeof r !== 'object') return [0, 0]
  if (Number(r.mode) >= 2) return [Number(r.min) || 0, mmMax(r)]
  return [mmMax(r), mmMax(r)]
}

const round4 = (v: number): number => +(Number(v) || 0).toFixed(4)

function rgba(a: any): [number, number, number, number] {
  return [
    +(Number(a?.[0]) || 0).toFixed(4),
    +(Number(a?.[1]) || 0).toFixed(4),
    +(Number(a?.[2]) || 0).toFixed(4),
    +(Number(a?.[3] ?? 1) || 0).toFixed(4)
  ]
}

// ---------------------------------------------------------------------------
// Shape 枚举（ParticleSystemShapeType 真值，旧表 4/12 误映射已纠正）
// ---------------------------------------------------------------------------
const SHAPE: Record<number, string> = {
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
const SHELL_TYPES = [1, 3, 7, 9, 11, 15, 16]

// r269：Unity ParticleSystemRenderMode 的 1 是 **StretchedBillboard**（api 里 renderModeName:"Stretch"），
// 以前把它和 0 一样记成 'billboard'，Unity 属性面板因此把拉伸层显示成「贴片（面向相机）」，
// 任何读 render.mode 的下游（导出、保存再读）也跟着当普通贴片。这里按 Unity 语义拆开。
const RENDER_MODE: Record<number, string> = {
  0: 'billboard',
  1: 'stretch',
  2: 'horizontal',
  3: 'vertical',
  4: 'mesh',
  5: 'billboard'
}

// ---------------------------------------------------------------------------
// tracks 轨道契约（移植自 tools/unity-tracks-build.mjs，保持字段名冻结）
// ---------------------------------------------------------------------------
const CURVE_MODE_NAME: Record<number, string> = { 0: 'Constant', 1: 'Curve', 2: 'TwoCurves', 3: 'TwoConstants' }
const GRAD_MODE_NAME: Record<number, string> = { 0: 'Color', 1: 'Gradient', 2: 'TwoColors', 3: 'TwoGradients', 4: 'RandomColor' }

const VEL_CHANNELS: Array<[string, string]> = [
  ['x', 'linearX'], ['y', 'linearY'], ['z', 'linearZ'],
  ['orbitalX', 'orbitalX'], ['orbitalY', 'orbitalY'], ['orbitalZ', 'orbitalZ'],
  ['orbitalOffsetX', 'orbitalOffsetX'], ['orbitalOffsetY', 'orbitalOffsetY'], ['orbitalOffsetZ', 'orbitalOffsetZ'],
  ['radial', 'radial'], ['speedModifier', 'speedModifier']
]

interface TrackDescriptor {
  key: string
  label: string
  api: string
  kind: 'curve' | 'gradient' | 'scalar' | 'scalarArr'
  mod?: string
}

const DESCRIPTORS: TrackDescriptor[] = [
  { key: 'lifetime', label: 'Start Lifetime', api: 'lifetime', kind: 'curve' },
  { key: 'startSize', label: 'Start Size', api: 'size', kind: 'curve' },
  { key: 'startSize.x', label: 'Start Size X', api: 'sizeX', kind: 'curve' },
  { key: 'startSize.y', label: 'Start Size Y', api: 'sizeY', kind: 'curve' },
  { key: 'startSize.z', label: 'Start Size Z', api: 'sizeZ', kind: 'curve' },
  { key: 'startRotation', label: 'Start Rotation', api: 'startRotation', kind: 'curve' },
  { key: 'startRotation.x', label: 'Start Rotation X', api: 'startRotationX', kind: 'curve' },
  { key: 'startRotation.y', label: 'Start Rotation Y', api: 'startRotationY', kind: 'curve' },
  { key: 'startRotation.z', label: 'Start Rotation Z', api: 'startRotationZ', kind: 'curve' },
  { key: 'startColor', label: 'Start Color', api: 'startColor', kind: 'gradient' },
  { key: 'startSpeed', label: 'Start Speed', api: 'speed', kind: 'curve' },
  { key: 'gravity', label: 'Gravity Modifier', api: 'gravity', kind: 'scalar' },
  { key: 'gravityCurve', label: 'Gravity Modifier Curve', api: 'gravityCurve', kind: 'curve' },

  { key: 'rate', label: 'Emission Rate', api: 'rate', kind: 'scalar', mod: 'emission' },
  { key: 'rateMultiplier', label: 'Rate Multiplier', api: 'rateMultiplier', kind: 'scalar', mod: 'emission' },
  { key: 'rateOverTime', label: 'Rate Over Time', api: 'rateOverTime', kind: 'curve', mod: 'emission' },
  { key: 'rateOverDistance', label: 'Rate Over Distance', api: 'rateOverDistance', kind: 'curve', mod: 'emission' },

  { key: 'sizeOL', label: 'Size over Lifetime', api: 'sizeOL', kind: 'curve', mod: 'sizeOverLifetime' },
  { key: 'sizeOLAxes.x', label: 'SizeOL Axes X', api: 'sizeOLAxes.x', kind: 'curve', mod: 'sizeOverLifetime' },
  { key: 'sizeOLAxes.y', label: 'SizeOL Axes Y', api: 'sizeOLAxes.y', kind: 'curve', mod: 'sizeOverLifetime' },
  { key: 'sizeOLAxes.z', label: 'SizeOL Axes Z', api: 'sizeOLAxes.z', kind: 'curve', mod: 'sizeOverLifetime' },

  { key: 'colorOL', label: 'Color over Lifetime', api: 'colorOL', kind: 'gradient', mod: 'colorOverLifetime' },

  { key: 'rotOL', label: 'Rotation over Lifetime Z (legacy)', api: 'rotOL', kind: 'curve', mod: 'rotationOverLifetime' },
  { key: 'rotationOL.x', label: 'RotationOL X', api: 'rotationOL.x', kind: 'curve', mod: 'rotationOverLifetime' },
  { key: 'rotationOL.y', label: 'RotationOL Y', api: 'rotationOL.y', kind: 'curve', mod: 'rotationOverLifetime' },
  { key: 'rotationOL.z', label: 'RotationOL Z', api: 'rotationOL.z', kind: 'curve', mod: 'rotationOverLifetime' },

  ...VEL_CHANNELS.map(([ch, label]) => ({
    key: `velocityOL.${ch}`, label: `Velocity OL · ${label}`, api: `velocityOL.${ch}`,
    kind: 'curve' as const, mod: 'velocityOverLifetime'
  })),

  { key: 'forceOL.x', label: 'Force OL · X', api: 'forceOL.x', kind: 'curve', mod: 'forceOverLifetime' },
  { key: 'forceOL.y', label: 'Force OL · Y', api: 'forceOL.y', kind: 'curve', mod: 'forceOverLifetime' },
  { key: 'forceOL.z', label: 'Force OL · Z', api: 'forceOL.z', kind: 'curve', mod: 'forceOverLifetime' },
  { key: 'forceOL.space', label: 'Force OL · Space', api: 'forceOL.space', kind: 'scalar', mod: 'forceOverLifetime' },
  { key: 'forceOL.randomized', label: 'Force OL · Randomized Direction', api: 'forceOL.randomized', kind: 'scalar', mod: 'forceOverLifetime' },

  { key: 'limitVelocityOL', label: 'Limit Velocity OL · Limit', api: 'limitVelocityOL.limit', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.drag', label: 'Limit Velocity OL · Drag', api: 'limitVelocityOL.drag', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.limitX', label: 'Limit Velocity OL · Limit X', api: 'limitVelocityOL.limitX', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.limitY', label: 'Limit Velocity OL · Limit Y', api: 'limitVelocityOL.limitY', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.limitZ', label: 'Limit Velocity OL · Limit Z', api: 'limitVelocityOL.limitZ', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.dampen', label: 'Limit Velocity OL · Dampen', api: 'limitVelocityOL.dampen', kind: 'scalar', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.separateAxes', label: 'Limit Velocity OL · Separate Axes', api: 'limitVelocityOL.separateAxes', kind: 'scalar', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.multiplyDragByParticleSize', label: 'Limit Velocity OL · Drag × Particle Size', api: 'limitVelocityOL.multiplyDragByParticleSize', kind: 'scalar', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.multiplyDragByParticleVelocity', label: 'Limit Velocity OL · Drag × Particle Velocity', api: 'limitVelocityOL.multiplyDragByParticleVelocity', kind: 'scalar', mod: 'limitVelocityOverLifetime' },

  { key: 'trails.lifetime', label: 'Trails · Lifetime', api: 'trails.lifetime', kind: 'curve', mod: 'trails' },
  { key: 'trails.widthOverTrail', label: 'Trails · Width over Trail', api: 'trails.widthOverTrail', kind: 'curve', mod: 'trails' },
  { key: 'trails.colorOverTrail', label: 'Trails · Color over Trail', api: 'trails.colorOverTrail', kind: 'gradient', mod: 'trails' },
  { key: 'trails.colorOverLifetime', label: 'Trails · Color over Lifetime', api: 'trails.colorOverLifetime', kind: 'gradient', mod: 'trails' },

  { key: 'noise.strength', label: 'Noise · Strength', api: 'noise.strength', kind: 'curve', mod: 'noise' },
  { key: 'noise.strengthX', label: 'Noise · Strength X', api: 'noise.strengthX', kind: 'curve', mod: 'noise' },
  { key: 'noise.strengthY', label: 'Noise · Strength Y', api: 'noise.strengthY', kind: 'curve', mod: 'noise' },
  { key: 'noise.strengthZ', label: 'Noise · Strength Z', api: 'noise.strengthZ', kind: 'curve', mod: 'noise' },
  { key: 'noise.frequency', label: 'Noise · Frequency', api: 'noise.frequency', kind: 'scalar', mod: 'noise' },
  { key: 'noise.scrollSpeed', label: 'Noise · Scroll Speed', api: 'noise.scrollSpeed', kind: 'curve', mod: 'noise' },
  { key: 'noise.damping', label: 'Noise · Damping', api: 'noise.damping', kind: 'scalar', mod: 'noise' },
  { key: 'noise.octaveCount', label: 'Noise · Octave Count', api: 'noise.octaveCount', kind: 'scalar', mod: 'noise' },
  { key: 'noise.octaveMultiplier', label: 'Noise · Octave Multiplier', api: 'noise.octaveMultiplier', kind: 'scalar', mod: 'noise' },
  { key: 'noise.octaveScale', label: 'Noise · Octave Scale', api: 'noise.octaveScale', kind: 'scalar', mod: 'noise' },
  { key: 'noise.remap', label: 'Noise · Remap', api: 'noise.remap', kind: 'curve', mod: 'noise' },
  { key: 'noise.positionAmount', label: 'Noise · Position Amount', api: 'noise.positionAmount', kind: 'curve', mod: 'noise' },
  { key: 'noise.rotationAmount', label: 'Noise · Rotation Amount', api: 'noise.rotationAmount', kind: 'curve', mod: 'noise' },
  { key: 'noise.sizeAmount', label: 'Noise · Size Amount', api: 'noise.sizeAmount', kind: 'curve', mod: 'noise' },

  { key: 'tas.frameOverTime', label: 'TAS · Frame over Time', api: 'textureSheetAnimation.frameOverTime', kind: 'curve', mod: 'textureSheetAnimation' },
  { key: 'tas.startFrame', label: 'TAS · Start Frame', api: 'textureSheetAnimation.startFrame', kind: 'curve', mod: 'textureSheetAnimation' },
  { key: 'tas.cycleCount', label: 'TAS · Cycle Count', api: 'textureSheetAnimation.cycleCount', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.rowMode', label: 'TAS · Row Mode', api: 'textureSheetAnimation.rowMode', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.rowIndex', label: 'TAS · Row Index', api: 'textureSheetAnimation.rowIndex', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.numTilesX', label: 'TAS · Num Tiles X', api: 'textureSheetAnimation.numTilesX', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.numTilesY', label: 'TAS · Num Tiles Y', api: 'textureSheetAnimation.numTilesY', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.fps', label: 'TAS · FPS', api: 'textureSheetAnimation.fps', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.speedRange', label: 'TAS · Speed Range', api: 'textureSheetAnimation.speedRange', kind: 'scalarArr', mod: 'textureSheetAnimation' },

  { key: 'colorBySpeed', label: 'Color by Speed', api: 'colorBySpeed.color', kind: 'gradient', mod: 'colorBySpeed' },
  { key: 'sizeBySpeed', label: 'Size by Speed', api: 'sizeBySpeed.size', kind: 'curve', mod: 'sizeBySpeed' },
  { key: 'sizeBySpeed.x', label: 'Size by Speed X', api: 'sizeBySpeed.x', kind: 'curve', mod: 'sizeBySpeed' },
  { key: 'sizeBySpeed.y', label: 'Size by Speed Y', api: 'sizeBySpeed.y', kind: 'curve', mod: 'sizeBySpeed' },
  { key: 'sizeBySpeed.z', label: 'Size by Speed Z', api: 'sizeBySpeed.z', kind: 'curve', mod: 'sizeBySpeed' },
  { key: 'rotationBySpeed.x', label: 'Rotation by Speed X', api: 'rotationBySpeed.x', kind: 'curve', mod: 'rotationBySpeed' },
  { key: 'rotationBySpeed.y', label: 'Rotation by Speed Y', api: 'rotationBySpeed.y', kind: 'curve', mod: 'rotationBySpeed' },
  { key: 'rotationBySpeed.z', label: 'Rotation by Speed Z', api: 'rotationBySpeed.z', kind: 'curve', mod: 'rotationBySpeed' },
  { key: 'sizeBySpeed.range', label: 'Size by Speed · Speed Range', api: 'sizeBySpeed.range', kind: 'scalarArr', mod: 'sizeBySpeed' },
  { key: 'colorBySpeed.range', label: 'Color by Speed · Speed Range', api: 'colorBySpeed.range', kind: 'scalarArr', mod: 'colorBySpeed' },
  { key: 'rotationBySpeed.range', label: 'Rotation by Speed · Speed Range', api: 'rotationBySpeed.range', kind: 'scalarArr', mod: 'rotationBySpeed' }
]

function resolvePath(obj: any, dotted: string): any {
  let v = obj
  for (const p of dotted.split('.')) {
    if (v == null) return undefined
    v = v[p]
  }
  return v
}

function normAnimCurve(c: any, legacyKeys?: any[]): CurveTrack['min'] {
  if (c && Array.isArray(c.keys)) {
    return {
      length: isFiniteNum(c.length) ? c.length : c.keys.length,
      preWrap: isFiniteNum(c.preWrap) ? c.preWrap : 8,
      postWrap: isFiniteNum(c.postWrap) ? c.postWrap : 8,
      keys: c.keys.map((k: any) => ({
        t: Number(k.t) || 0,
        v: Number(k.v) || 0,
        inT: Number(k.inT) || 0,
        outT: Number(k.outT) || 0,
        inW: Number(k.inW ?? 0.333333),
        outW: Number(k.outW ?? 0.333333),
        weightedMode: Number(k.weightedMode ?? 0)
      }))
    }
  }
  if (Array.isArray(legacyKeys) && legacyKeys.length) {
    return {
      length: legacyKeys.length,
      preWrap: 8,
      postWrap: 8,
      keys: legacyKeys.map((k: any[]) => ({
        t: Number(k[0]) || 0,
        v: Number(k[1]) || 0,
        inT: Number(k[2]) || 0,
        outT: Number(k[3]) || 0,
        inW: 0.333333,
        outW: 0.333333,
        weightedMode: 0
      }))
    }
  }
  return null
}

/**
 * Unity MinMaxCurve → 紧凑 Custom1 分量。
 *
 * dump 里 `Range()` 的形状是 `{modeName, curveMultiplier, constant, constantMin, constantMax,
 * minCurve:{keys:[{t,v,...}]}, maxCurve:{...}}`；这里只保留渲染要用的部分：
 * 模式名、常数/区间、倍率、以及 [t,v] 键对（t 已归一化到 0~1 寿命）。
 */
function custom1Component(raw: AnyObj | undefined): Custom1Component {
  const c: AnyObj = raw && typeof raw === 'object' ? raw : {}
  // 4 元组 [t, v, inT, outT]：side table 自带 slope，老 dump 缺时 inT/outT 为 0（Hermite 退化为线性）。
  const keysOf = (cu: any): number[][] => {
    const ks = cu && Array.isArray(cu.keys) ? cu.keys : []
    return ks.map((k: any) => {
      if (Array.isArray(k)) {
        const t = Number(k[0]) || 0
        const v = Number(k[1]) || 0
        // 老格式可能只有 [t, v] 两列，slope 留给 0
        return [t, v, Number(k[2]) || 0, Number(k[3]) || 0]
      }
      return [Number(k.t) || 0, Number(k.v) || 0, Number(k.inT) || 0, Number(k.outT) || 0]
    })
  }
  // mode=Curve 的键在 `curve` 上（minCurve 为空）；TwoCurves 才用 curveMin/curveMax。
  // 老 dump 只有 minCurve，保留回退链，避免历史 json 静默变成空曲线。
  const main = keysOf(c.curve)
  const min = keysOf(c.curveMin)
  const maxK = keysOf(c.curveMax)
  return {
    mode: String(c.modeName || 'Constant'),
    constant: Number(c.constant) || 0,
    constantMin: Number(c.constantMin) || 0,
    constantMax: Number(c.constantMax) || 0,
    multiplier: Number.isFinite(Number(c.curveMultiplier)) ? Number(c.curveMultiplier) : 1,
    keys: main.length ? main : min,
    keysMax: maxK.length ? maxK : null
  }
}

function normGradient(g: any): CurveTrack['gradient'] {
  if (!g) return null
  if (Array.isArray(g.colorKeys)) {
    return {
      colorKeys: g.colorKeys.map((k: any) => ({
        t: Number(k.t) || 0, r: Number(k.r) || 0, g: Number(k.g) || 0,
        b: Number(k.b) || 0, a: Number(k.a) ?? 1
      })),
      alphaKeys: (Array.isArray(g.alphaKeys) ? g.alphaKeys : []).map((k: any) => ({
        t: Number(k.t) || 0, a: Number(k.a) ?? 1
      })),
      mode: g.mode || 'Blend',
      colorSpace: g.colorSpace || 'Uninitialized'
    }
  }
  if (Array.isArray(g.c) || Array.isArray(g.a)) {
    const cLen = Array.isArray(g.c) ? g.c.length : 0
    return {
      colorKeys: (g.c || []).map((k: any[], i: number) => ({
        t: Number(k[3] ?? (cLen > 1 ? i / (cLen - 1) : 0)) || 0,
        r: Number(k[0]) || 0, g: Number(k[1]) || 0, b: Number(k[2]) || 0, a: 1
      })),
      alphaKeys: (g.a || []).map((k: any[]) => ({ t: Number(k[1]) || 0, a: Number(k[0]) ?? 1 })),
      mode: 'Blend',
      colorSpace: 'Uninitialized'
    }
  }
  return null
}

/**
 * Unity 渐变（rich colorKeys/alphaKeys 或 compact c/a）→ legacy stops。
 * 键位时间取 Unity gradient 的 ctime（色键 t / alpha 键 t），不硬编码 0/1、
 * 也不等距均分；t=0 初值 stop 的 alpha 取 startColor max 端。渐变字段整体缺失时
 * 返回 null，由调用方标 export-missing，不编键位。
 */
function stopsFromUnityGradient(
  raw: any,
  fallback: [number, number, number, number]
): { stops: ColorStop[]; source: 'api' | 'export-missing' } | null {
  const g = normGradient(raw)
  if (!g) return null
  const ck = g.colorKeys || []
  const ak = g.alphaKeys || []
  if (!ck.length && !ak.length) return { stops: [], source: 'export-missing' }
  const times = [...new Set(
    [...ck.map((k: any) => k.t), ...ak.map((k: any) => k.t)]
      .filter((t: number) => isFiniteNum(t) && t >= 0 && t <= 1)
  )].sort((a: number, b: number) => a - b)
  if (!times.length) return { stops: [], source: 'export-missing' }

  const rgbAt = (t: number): [number, number, number] => {
    let pick = ck[0]
    for (const k of ck) if (k.t <= t + 1e-6) pick = k; else break
    return [Number(pick?.r) || 0, Number(pick?.g) || 0, Number(pick?.b) || 0]
  }
  const aAt = (t: number): number => {
    let pick = ak[0]
    for (const k of ak) if (k.t <= t + 1e-6) pick = k; else break
    return pick ? Number(pick.a) : fallback[3]
  }
  const hexOf = (rgb: [number, number, number]): string => {
    const c = rgb.map((v) => Math.round(Math.min(1, Math.max(0, Number(v) || 0)) * 255))
    return '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('')
  }

  const stops: ColorStop[] = times.map((t: number) => {
    const [r, gv, b] = rgbAt(t)
    return { t: round4(t), color: hexOf([r, gv, b]), a: round4(Math.min(1, Math.max(0, Number(aAt(t)) ?? fallback[3]))), k: 1 }
  })
  // 首键时间 >0 时补 t=0 初值 stop：颜色取首色键，alpha 取 startColor max 端。
  if (stops[0].t > 0) {
    const [r, gv, b] = rgbAt(0)
    stops.unshift({ t: 0, color: hexOf([r, gv, b]), a: round4(fallback[3] ?? 1), k: 1 })
  }
  return { stops, source: 'api' }
}

function enabledOf(s: AnyObj, modKey?: string, nested?: AnyObj): boolean | null {
  if (modKey) {
    if (s.moduleEnabled && modKey in s.moduleEnabled) return !!s.moduleEnabled[modKey]
    if (s.modules && modKey in s.modules) return !!s.modules[modKey]
  }
  if (nested && typeof nested === 'object' && 'enabled' in nested) return !!nested.enabled
  return null
}

function absentTrack(d: TrackDescriptor, enabled: boolean | null, reason: string): CurveTrack {
  const kind = d.kind === 'gradient' ? 'gradient' : d.kind === 'scalar' || d.kind === 'scalarArr' ? 'constant' : 'minmax'
  return {
    key: d.key,
    label: d.label,
    module: d.mod || null,
    enabled,
    api: d.api,
    mode: null,
    kind,
    multiplier: 1,
    ...(d.kind === 'gradient' ? {} : { constants: { constant: null, constantMin: null, constantMax: null } }),
    source: 'export-missing',
    note: reason
  }
}

function buildCurveTrack(d: TrackDescriptor, raw: any, enabled: boolean | null, sysRich: boolean): CurveTrack {
  if (raw == null || typeof raw !== 'object') return absentTrack(d, enabled, sysRich ? 'api 字段缺失' : 'legacy dump 未导出该模块')
  const mode = isFiniteNum(raw.mode) ? raw.mode : null
  const modeName = raw.modeName || CURVE_MODE_NAME[mode ?? 0] || 'Constant'
  const rawMultiplier = Number(raw.curveMultiplier ?? raw.mult ?? 1)
  const multiplier = Number.isFinite(rawMultiplier) ? rawMultiplier : 1
  const min = normAnimCurve(raw.minCurve)
  const max = normAnimCurve(raw.maxCurve, Array.isArray(raw.keys) ? raw.keys : undefined)

  const track: AnyObj = {
    key: d.key,
    label: d.label,
    module: d.mod || null,
    enabled,
    api: d.api,
    mode: modeName,
    multiplier
  }

  if (mode === 1 || mode === 2) {
    const minLen = min ? min.keys.length : 0
    const maxLen = max ? max.keys.length : 0
    track.kind = 'minmax'
    track.min = min
    track.max = max
    if (minLen < 2 && maxLen < 2) {
      track.source = 'export-missing'
      track.note = `api keys.length min=${minLen} max=${maxLen}（曲线轨空或单关键帧）`
    } else {
      track.source = 'api'
      if (!min || !max) track.note = `api 仅导出单侧轨（min=${minLen} max=${maxLen}，legacy dump 缺另一侧）`
    }
  } else {
    track.kind = mode === 3 ? 'random' : 'constant'
    const num = (v: unknown) => (isFiniteNum(v) ? v : null)
    track.constants = {
      constant: num(raw.constant ?? raw.max),
      constantMin: num(raw.constantMin ?? raw.min),
      constantMax: num(raw.constantMax ?? raw.max)
    }
    track.source = 'api'
    if (track.constants.constant == null && track.constants.constantMin == null && track.constants.constantMax == null) {
      track.note = 'api 未导出常数轨值（legacy dump 缺 min/max）'
    } else if (
      isFiniteNum(track.constants.constantMin) && isFiniteNum(track.constants.constantMax) &&
      track.constants.constantMin > track.constants.constantMax
    ) {
      track.note = 'Unity 原值 min>max（探针直拷，转换器未交换）'
    }
  }
  return track as CurveTrack
}

function buildGradientTrack(d: TrackDescriptor, raw: any, enabled: boolean | null, sysRich: boolean): CurveTrack {
  if (raw == null || typeof raw !== 'object') return absentTrack(d, enabled, sysRich ? 'api 字段缺失' : 'legacy dump 未导出该模块')
  const mode = isFiniteNum(raw.mode) ? raw.mode : null
  const modeName = raw.modeName || GRAD_MODE_NAME[mode ?? 0] || 'Color'
  const track: AnyObj = {
    key: d.key,
    label: d.label,
    module: d.mod || null,
    enabled,
    api: d.api,
    mode: modeName,
    multiplier: 1
  }

  if (mode === 1 || mode === 3) {
    const gradient = normGradient(raw.gradient || raw.grad)
    track.kind = 'gradient'
    track.gradient = gradient
    if (mode === 3) {
      track.gradientMin = normGradient(raw.gradientMin)
      track.gradientMax = normGradient(raw.gradientMax)
    }
    if (!gradient) {
      track.source = 'export-missing'
      track.note = 'api 渐变轨为空'
    } else {
      track.source = 'api'
    }
  } else {
    track.kind = mode === 2 || mode === 4 ? 'random' : 'constant'
    track.constants = {
      constant: raw.colorMax ?? raw.max ?? null,
      constantMin: raw.colorMin ?? raw.min ?? null,
      constantMax: raw.colorMax ?? raw.max ?? null
    }
    track.source = 'api'
  }
  return track as CurveTrack
}

function buildScalarTrack(d: TrackDescriptor, raw: any, enabled: boolean | null): CurveTrack {
  if (raw == null || raw === undefined) return absentTrack(d, enabled, 'api 字段缺失')
  return {
    key: d.key,
    label: d.label,
    module: d.mod || null,
    enabled,
    api: d.api,
    mode: 'Constant',
    kind: 'constant',
    multiplier: 1,
    constants: { constant: raw, constantMin: null, constantMax: null },
    source: 'api'
  }
}

function buildScalarArrTrack(d: TrackDescriptor, raw: any, enabled: boolean | null): CurveTrack {
  if (!Array.isArray(raw) || raw.length < 2) return absentTrack(d, enabled, 'api 非数组轨')
  return {
    key: d.key,
    label: d.label,
    module: d.mod || null,
    enabled,
    api: d.api,
    mode: 'Constant',
    kind: 'constant',
    multiplier: 1,
    constants: { constant: [Number(raw[0]) || 0, Number(raw[1]) || 0], constantMin: null, constantMax: null },
    source: 'api'
  }
}

/** 为单个 api system 生成 tracks 数组（契约与离线 unity-tracks-build.mjs 一致） */
function buildTracks(s: AnyObj): CurveTrack[] {
  if (!s || typeof s !== 'object') return []
  const sysRich = !!(s.moduleEnabled || s.forceOL !== undefined)
  const tracks: CurveTrack[] = []
  for (const d of DESCRIPTORS) {
    const raw = resolvePath(s, d.api)
    const parentApi = d.api.split('.').slice(0, -1).join('.')
    const nested = parentApi ? resolvePath(s, parentApi) : undefined
    const enabled = enabledOf(s, d.mod, nested)
    let track: CurveTrack
    if (d.kind === 'gradient') track = buildGradientTrack(d, raw, enabled, sysRich)
    else if (d.kind === 'scalar') track = buildScalarTrack(d, raw, enabled)
    else if (d.kind === 'scalarArr') track = buildScalarArrTrack(d, raw, enabled)
    else track = buildCurveTrack(d, raw, enabled, sysRich)
    tracks.push(track)
  }
  return tracks
}

// ---------------------------------------------------------------------------
// 确定性 id（FNV-1a，纯函数；同名系统按出现次序消歧）
// ---------------------------------------------------------------------------
function fnv1aHex(input: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

// ---------------------------------------------------------------------------
// 单个 system → ParticleDoc
// ---------------------------------------------------------------------------
interface TextureRegistry {
  textures: TextureAsset[]
  guidToName: Map<string, string>
  nameToEntry: Map<string, AnyObj>
}

function resolveLibName(reg: TextureRegistry, slot: any): string | null {
  if (!slot || typeof slot !== 'object') return null
  if (builtinNameOf(slot)) return null
  const guid = String(slot.guid || '')
  if (slot.name) {
    const byName = reg.nameToEntry.get(String(slot.name).toLowerCase())
    if (byName) return byName.name
  }
  if (guid && reg.guidToName.has(guid)) return reg.guidToName.get(guid) || null
  return null
}

function pushLibTexture(reg: TextureRegistry, name: string): string {
  const id = texId(name)
  if (!reg.textures.some((t) => t.id === id)) {
    const entry = reg.nameToEntry.get(name.toLowerCase())
    reg.textures.push({
      id,
      name,
      gen: '',
      params: { seed: 1, contrast: 1, softness: 0.5 },
      dataUrl: '/unity-presets/textures/' + encodeURIComponent(name) + '.png',
      srgb: entry?.srgb !== false,
      normal: !!entry?.normal,
      clamp: entry?.wrap === 'clamp',
      // r152：逐轴还原 Unity 导入设置（wrapU / wrapV）。单轴 clamp 的贴图此前被当两轴 Repeat。
      clampU: entry?.wrapU ? entry.wrapU === 'clamp' : entry?.wrap === 'clamp',
      clampV: entry?.wrapV ? entry.wrapV === 'clamp' : entry?.wrap === 'clamp',
      enableMipMap: entry?.enableMipMap,
      filterMode: entry?.filterMode
    })
  }
  return id
}

function pushBuiltinTexture(reg: TextureRegistry, name: string): string {
  const id = texId(name)
  if (!reg.textures.some((t) => t.id === id)) {
    reg.textures.push({
      id,
      name,
      gen: 'builtin',
      params: { seed: 1, contrast: 1, softness: 0.5 },
      dataUrl: '/unity-presets/textures/builtin/' + encodeURIComponent(name) + '.png'
    })
  }
  return id
}

function defaultParticleBase(name: string): ParticleDoc {
  return {
    id: '',
    kind: 'particles',
    name,
    visible: true,
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    emission: {
      rate: 180,
      duration: 0,
      loop: true,
      burst: false,
      burstCount: 200,
      burstInterval: 1.2,
      lifetimeMin: 0.7,
      lifetimeMax: 1.3,
      shape: 'cone',
      radius: 0.25,
      size: [1, 0.2, 1],
      coneAngle: 14,
      surface: false
    },
    motion: {
      speedMin: 0.8,
      speedMax: 1.8,
      direction: [0, 1, 0],
      spread: 18,
      gravity: [0, 0, 0],
      damping: 0.4,
      turbulence: 0,
      turbulenceScale: 1.2,
      radial: 0,
      swirl: 0
    },
    sizeBase: 0.4,
    clusters: 1,
    clusterRadius: 0,
    sizeCurve: { points: [{ t: 0, v: 0.35 }, { t: 0.25, v: 1 }, { t: 1, v: 0.6 }] },
    speedCurve: { points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
    spinCurve: { points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
    gradient: { stops: [{ t: 0, color: '#fff2c4' }, { t: 0.35, color: '#ffa02c' }, { t: 0.8, color: '#ff3b0d' }, { t: 1, color: '#2a0a00' }] },
    brightness: 1.4,
    spin: { angleMin: 0, angleMax: 360, speedMin: -60, speedMax: 60, align: 0, stretch: 0 },
    render: {
      textureId: 'tex_flame',
      blend: 'additive',
      maxCount: 2000,
      opacity: 1,
      fadeIn: 0.12,
      fadeOut: 0.35,
      mode: 'billboard',
      meshGeo: 'shard',
      flipbook: { enabled: false, cols: 4, rows: 4, holdLast: true, fps: 20 }
    },
    collide: { enabled: false, floor: 0, bounce: 0.35, friction: 0.7, kill: false },
    velOverLife: {
      enabled: false,
      x: { points: [{ t: 0, v: 0 }, { t: 1, v: 0 }] },
      y: { points: [{ t: 0, v: 0 }, { t: 1, v: 0 }] },
      z: { points: [{ t: 0, v: 0 }, { t: 1, v: 0 }] }
    },
    noise: { enabled: false, strength: 0.8, frequency: 1.6, scroll: 0.5, damping: 0.4, octaves: 3 },
    sub: { enabled: false, targetId: '', trigger: 'death', count: 6, inherit: 0.4, spread: 55 }
  }
}

function convertSystem(s: AnyObj, reg: TextureRegistry, meshesIndex: ConverterIndexes['meshesIndex'], occurrence: Map<string, number>): ParticleDoc {
  const name = String(s.name || 'system')
  const base: AnyObj = defaultParticleBase(name)

  // 身份与确定性 id
  const key = s.goPath || name
  const occ = occurrence.get(key) ?? 0
  occurrence.set(key, occ + 1)
  base.id = `p${fnv1aHex(key)}${occ > 0 ? '_' + occ : ''}`

  // 可见性
  const on = !!s.active && !!s.rendererEnabled
  base.visible = on
  ;(base as AnyObj).offReason = on ? null : s.active ? 'renderer-off' : 'gameobject-off'

  // 位姿
  const pos = Array.isArray(s.worldPos) && s.worldPos.length ? s.worldPos : Array.isArray(s.localPos) ? s.localPos : null
  if (pos) base.transform.position = pos.map(round4) as Vec3
  if (Array.isArray(s.localRot)) base.transform.rotation = s.localRot.map(round4) as Vec3
  const scale = Array.isArray(s.lossyScale) && s.lossyScale.length ? s.lossyScale : Array.isArray(s.localScale) ? s.localScale : null
  if (scale) base.transform.scale = scale.map(round4) as Vec3
  if (Array.isArray(s.worldPos)) base.unityWorldPos = s.worldPos.map(round4)

  // 模块开关：modules 为主，moduleEnabled 补缺键
  const modules: AnyObj = { ...(s.modules && typeof s.modules === 'object' ? s.modules : {}) }
  if (s.moduleEnabled && typeof s.moduleEnabled === 'object') {
    for (const [k, v] of Object.entries(s.moduleEnabled)) if (!(k in modules)) modules[k] = v
  }
  base.modules = modules

  // ---- 发射 ----
  const emission: AnyObj = base.emission
  const [lmin, lmax] = twoVal(s.lifetime)
  emission.lifetimeMin = round4(Math.min(lmin, lmax) || 0)
  emission.lifetimeMax = round4(Math.max(lmin, lmax) || 0)
  emission.duration = round4(s.duration ?? 0)
  emission.loop = !!s.looping
  emission.rate = round4(s.rateMultiplier ?? 0)
  emission.maxCount = s.maxParticles
  emission.maxParticles = s.maxParticles
  const [dmin, dmax] = twoVal(s.delay)
  emission.delay = round4(dmax || 0)

  const bursts = Array.isArray(s.bursts) ? s.bursts : []
  emission.burst = bursts.length > 0
  base.bursts = bursts.map((b: AnyObj) => ({
    t: round4(Number(b.t) || 0),
    mode: b.count && isFiniteNum(b.count.mode) ? b.count.mode : 0,
    countConstant: round4(Number(b.count?.constant) || 0),
    countMin: round4(Number(b.count?.min) || 0),
    countMax: round4(Number(b.count?.max) || 0),
    cycles: isFiniteNum(b.cycles) ? b.cycles : 1
  }))
  if (bursts.length) {
    const first = bursts.reduce((a: AnyObj, b: AnyObj) => ((Number(b.count?.max) || 0) >= (Number(a.count?.max) || 0) ? b : a))
    emission.burstCount = Math.round(Number(first.count?.max) || 0)
    emission.burstTime = round4(Number(first.t) || 0)
  }

  // ---- 形状 ----
  const sh: AnyObj = s.shape || {}
  emission.shape = SHAPE[Number(sh.type)] || emission.shape
  ;(base as AnyObj).shapeTypeName = typeof sh.shapeTypeName === 'string' && sh.shapeTypeName ? sh.shapeTypeName : null
  ;(base as AnyObj).shapeEnum = isFiniteNum(sh.type) ? sh.type : null
  // radius 直取 api 真值；缺失留空，不编 0.1 兜底
  emission.radius = sh.radius != null ? round4(Math.max(0.0001, Number(sh.radius) || 0)) : emission.radius
  emission.surface = SHELL_TYPES.includes(Number(sh.type))
  emission.radiusThickness = sh.radiusThickness != null ? Number(sh.radiusThickness) : emission.surface ? 0 : 1
  emission.coneAngle = round4(Number(sh.angle) || 0)
  emission.arc = round4(Number(sh.arc) ?? 360)
  emission.spread = emission.arc
  emission.shapeScale = Array.isArray(sh.scale) ? sh.scale.map(round4) : undefined
  emission.shapePosition = Array.isArray(sh.position) ? sh.position.map(round4) : [0, 0, 0]
  emission.shapeRotation = Array.isArray(sh.rotation) ? sh.rotation.map(round4) : [0, 0, 0]
  emission.length = sh.length != null ? Number(sh.length) : null
  emission.arcMode = isFiniteNum(sh.arcMode) ? sh.arcMode : null
  emission.donutRadius = sh.donutRadius != null ? Number(sh.donutRadius) : null

  // ---- 运动 ----
  const motion: AnyObj = base.motion
  const spd = s.speed ?? s.startSpeed
  const [spmin, spmax] = twoVal(spd)
  motion.speedMin = round4(spmin || 0)
  motion.speedMax = round4(spmax || 0)
  motion.gravity = isFiniteNum(s.gravity) ? s.gravity : [0, 0, 0]
  base.simSpace = s.simSpace

  // ---- 尺寸（直取 api size，不叠 legacy meshScale）----
  const sizeSrc: AnyObj = s.size || s.sizeX || {}
  const sizeMax = mmMax(sizeSrc)
  base.sizeBase = sizeMax > 0 ? round4(sizeMax) : base.sizeBase
  base.sizeMin = round4(Number(sizeSrc.min) || 0)
  base.size = {
    mode: isFiniteNum(sizeSrc.mode) ? sizeSrc.mode : isFiniteNum(s.sizeX?.mode) ? s.sizeX.mode : 0,
    min: round4(Number(sizeSrc.min) || 0),
    max: round4(sizeMax)
  }
  if (typeof s.startRotation3D === 'boolean') base.startRotation3D = s.startRotation3D
  base.size3D = !!s.size3D
  if (base.size3D) {
    base.sizeY = round4(mmMax(s.sizeY))
    base.sizeZ = round4(mmMax(s.sizeZ))
    // r114：逐轴曲线模式也要带走 —— 仅存 max 会把 TwoConstants [1,1.6] 压成恒 1.6，
    // 拉伸层的 quad 长度就会一直顶在上界（arpg_arcane_aura idx5 实测 1.48× 偏长）。
    const axisTrack = (t: any) => (t && isFiniteNum(t.mode) ? {
      mode: t.mode,
      min: round4(Number(t.min) || 0),
      max: round4(mmMax(t))
    } : null)
    base.sizeYT = axisTrack(s.sizeY)
    base.sizeZT = axisTrack(s.sizeZ)
  }

  // ---- startRotation（弧度 → 角度）----
  if (s.startRotation && isFiniteNum(s.startRotation.max)) {
    const rad2deg = (v: number) => +((Number(v) || 0) * 180 / Math.PI).toFixed(4)
    base.spin.angleMin = rad2deg(s.startRotation.min)
    base.spin.angleMax = rad2deg(s.startRotation.max)
  }

  // ---- startColor（MinMaxGradient：mode 0 Color / 1 Gradient / 2 TwoColors / 3 TwoGradients / 4 RandomColor）----
  if (s.startColor) {
    base.startColor = {
      mode: s.startColor.mode,
      min: rgba(s.startColor.min),
      max: rgba(s.startColor.max),
      grad: s.startColor.gradient || s.startColor.grad || null,
      gradientMin: s.startColor.gradientMin || null,
      gradientMax: s.startColor.gradientMax || null
    }
  }

  // ---- colorOverLifetime ----
  const colorOL: AnyObj = s.colorOL || {}
  if (colorOL.grad && Array.isArray(colorOL.grad.c) && colorOL.grad.c.length) {
    base.colorLife = { c: colorOL.grad.c, a: colorOL.grad.a }
  }
  // stops 重建：mesh / billboard 同律。colorOL 渐变优先（rich gradient → compact grad），
  // 键位时间取 Unity gradient ctime（色键 t / alpha 键 t），不硬编码 0/1、不等距均分；
  // t=0 初值 stop 的 alpha 取 startColor max 端。colorOL 缺渐变时退回 startColor 渐变；
  // 两者都缺，保留 defaultParticleBase 的火焰兜底 stops 并标 fallback-flame。
  const r: AnyObj = s.render || {}
  const scMax = rgba(s.startColor?.max)
  const olStops = stopsFromUnityGradient(colorOL.gradient || colorOL.grad, scMax)
  if (olStops) {
    base.gradient = { stops: olStops.stops, source: olStops.source }
  } else if (s.startColor && (s.startColor.gradient || s.startColor.grad)) {
    const scStops = stopsFromUnityGradient(s.startColor.gradient || s.startColor.grad, scMax)
    if (scStops) base.gradient = { stops: scStops.stops, source: scStops.source }
  }
  if (!base.gradient.source) base.gradient.source = 'fallback-flame'

  // ---- SizeOL / RotOL / VelocityOL / ForceOL / LimitVelocityOL 留痕 ----
  if (s.sizeOL && Array.isArray(s.sizeOL.keys) && s.sizeOL.keys.length) {
    base.sizeOL = {
      mode: Number(s.sizeOL.mode) || 1,
      mult: Number(s.sizeOL.mult) || 1,
      keys: s.sizeOL.keys.map((k: any[]) => k.map(Number))
    }
  }
  // r119：`sizeOLAxes.separateAxes` 必须带进文档 —— 为 true 时 Unity 只按 X/Y/Z 三条独立曲线
  // 缩放对应轴（标量 sizeOL.keys 被忽略）。arpg_arcane_aura idx5/6 命中该分支：
  // 真值 s3=0.598,1.076,1（t=0.4），Y 曲线 0.596→1 与 X 曲线 1→0.812 形状完全不同，
  // 若继续拿标量曲线三轴同乘，竖直羽长会把 0.88 的 Y 系数换成 0.96 的标量系数。
  if (s.sizeOLAxes && typeof s.sizeOLAxes === 'object') {
    base.sizeOL = { ...(base.sizeOL || {}), separateAxes: !!s.sizeOLAxes.separateAxes }
  }
  // r270 实测注记：`sizeCurve` 不是渲染输入。贴片走 quarks 路径，起始尺寸只吃 `size/sizeX/sizeY`
  // （quarksBridge 的 sizeXGen/sizeYGen 按 TwoConstants 随机），生命内倍率吃 `sizeOL` 行为；
  // 这里若把 sizeOL 回填成 sizeCurve，画面逐像素不变（aura idx6 同机位 A/B: diff_px=0），
  // 只会让 fx 属性页显示一条与渲染无关的曲线，故保持原状。
  if (s.rotOL) {
    base.overLife = {
      ...(base.overLife || {}),
      rot: { mode: Number(s.rotOL.mode) || 0, mult: Number(s.rotOL.mult) || 1, keys: Array.isArray(s.rotOL.keys) ? s.rotOL.keys.map((k: any[]) => k.map(Number)) : [] }
    }
  }
  if (s.velocityOL && typeof s.velocityOL === 'object') base.velocityOL = s.velocityOL
  if (s.forceOL && typeof s.forceOL === 'object') base.forceOL = s.forceOL
  if (s.limitVelocityOL && typeof s.limitVelocityOL === 'object') base.limitVelocityOL = s.limitVelocityOL

  // ---- Custom Data（Custom1 自定义顶点流）----
  // 这些粒子渲染器启用的是 Custom1XYZW 而不是 UV2，而 UberFXSG 的 IN.uv0 = (UV.xy, UV2.zw)，
  // 所以 TEXCOORD0.zw 绑的是 Custom1：x 进颜色链 `×(uv0.z+1)`，y 进 erosion 阈值 `remap(uv0.w−1)`。
  // 之前整条链按「静态噪声阈值」实现，方向对但幅度全错（见 pipeline-cutover §14.17）。
  const cd: AnyObj | null = s.customData && typeof s.customData === 'object' ? s.customData : null
  if (cd && cd.enabled) {
    const ca: any[] = Array.isArray(cd.custom1) ? cd.custom1 : []
    base.custom1 = {
      enabled: true,
      numComponents: Number(cd.comp1) || ca.length,
      x: custom1Component(ca[0]),
      y: custom1Component(ca[1]),
      z: custom1Component(ca[2]),
      w: custom1Component(ca[3])
    }
  }

  // ---- Noise ----
  const nz: AnyObj = s.noise || {}
  base.noise = {
    enabled: !!modules.noise && !!nz.enabled,
    strength: round4(mmMax(nz.strength)),
    frequency: Number(nz.frequency) || 1,
    scroll: round4(mmMax(nz.scrollSpeed)),
    damping: nz.damping !== false,
    octaves: Math.max(1, Math.round(Number(nz.octaveCount) || 1))
  }

  // ---- Trails ----
  const tr: AnyObj | null = s.trails && typeof s.trails === 'object' ? s.trails : null
  if (tr) {
    const trNum = (v: unknown) => (isFiniteNum(Number(v)) ? Number(v) : null)
    base.trails = {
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

  // ---- 渲染器 ----
  const render: AnyObj = base.render
  render.unityMode = r.mode
  // Unity ParticleSystemRenderer.renderMode = None(5)：渲染器不绘制粒子本体。
  // 全库 626 个这种层里 186 个是 trail-only（由 Trails 模块画丝带），其余是纯容器/占位层
  // （rate=0 或渲染器关），Unity 里一像素都不出。quarks 没有 None 渲染模式，故这里留痕，
  // 由 quarksBridge 判「照常模拟但不进批次」——见 `noDraw`。
  render.hidden = Number(r.mode) === 5
  render.mode = RENDER_MODE[Number(r.mode)] || render.mode
  render.minParticleSize = r.minPS
  render.maxParticleSize = r.maxPS
  render.pivot = Array.isArray(r.pivot) ? r.pivot.map(round4) : undefined
  render.align = isFiniteNum(r.align) ? r.align : 0
  render.alignName = r.alignmentName ?? null
  render.sortingFudge = isFiniteNum(r.sortingFudge) ? r.sortingFudge : 0
  render.lengthScale = isFiniteNum(r.lengthScale) ? r.lengthScale : 1
  render.velocityScale = isFiniteNum(r.velocityScale) ? r.velocityScale : 0
  render.normalDirection = isFiniteNum(r.normalDirection) ? r.normalDirection : 1
  emission.normalDirection = render.normalDirection
  render.mesh = r.mesh ?? null
  render.meshGuid = r.meshGuid ?? null
  render.meshBounds = r.meshBounds ?? null
  // meshAsset：按 guid 从网格索引取 .bin 文件名（留痕；运行时 getMesh 也可直查 guid）
  if (r.meshGuid && meshesIndex?.byGuid?.[r.meshGuid]?.[0]?.file) {
    render.meshAsset = meshesIndex.byGuid[r.meshGuid][0].file
  }

  // ---- 材质 + 贴图槽 ----
  const mats: AnyObj[] = Array.isArray(s.mats) ? s.mats : []
  const m0 = mats.find((m) => m && (m.tex || m.mainTex || m.shader)) || mats[0] || {}
  // Piloto Studio/Uber Cubemap 是独立 shader：mainTex=null，颜色源在 texSlots._Cubemap、
  // alpha 源在 texSlots._AlphaOverride；65/65 mainTex 全空、61/65 无 _USEALPHAOVERRIDE keyword。
  // 我们的 GLSL 管线按 sampler2D 消费，把 _Cubemap 当作普通 2D 纹理（Unity 侧是 Panorama/Atlas 导出）。
  const isUberCubemap = /Uber Cubemap/.test(String(m0.shader || ''))
  const texSlots = m0.texSlots && typeof m0.texSlots === 'object' ? m0.texSlots : {}

  // PBR FX / PBR Simple 材质的 albedo 不在 _MainTex，而在 texSlots._BaseColorMap（全库 327 个材质）。
  // 这不是「近似图回退」：它是同一材质的真实 albedo 槽。缺这条通路时 textureId 为空，
  // 整层被画成白色不透明面片——`rock_pulsing_wall` 的 Ground_decal5_pbr_alpha 就是一整块白矩形，
  // 而 Unity 里是带 _ALPHATEST_ON 的贴花（GroundDecal5_diff）。
  const baseColorSlot = texSlots._BaseColorMap && typeof texSlots._BaseColorMap === 'object'
    ? (texSlots._BaseColorMap as AnyObj)
    : null
  // Uber Cubemap 颜色槽：忽略 mainTex/baseColor，直接取 _Cubemap。
  const cubemapSlot = isUberCubemap && texSlots._Cubemap && typeof texSlots._Cubemap === 'object'
    ? (texSlots._Cubemap as AnyObj)
    : null
  const useBaseColorSlot = !m0.mainTex && typeof m0.tex !== 'string' && !!baseColorSlot && !cubemapSlot
  const mainSlot = cubemapSlot || m0.mainTex || (useBaseColorSlot ? baseColorSlot : null)
  const bareTex = typeof m0.tex === 'string' ? m0.tex : null
  const builtinMain = builtinNameOf(mainSlot) || (bareTex ? builtinNameOf({ name: bareTex }) : null)
  const libMain = bareTex ? resolveLibName(reg, { name: bareTex }) : resolveLibName(reg, mainSlot)

  let mainTexId = ''
  if (builtinMain) {
    mainTexId = pushBuiltinTexture(reg, builtinMain)
  } else if (libMain) {
    mainTexId = pushLibTexture(reg, libMain)
  }
  render.textureId = mainTexId

  const blendSrc = m0.f_SrcBlend ?? null
  const blendDst = m0.f_DstBlend ?? null
  const blend =
    blendSrc === 1 && blendDst === 1 ? 'additive'
    : blendSrc === 1 && blendDst === 10 ? 'alpha'
    : blendSrc === 5 && blendDst === 10 ? 'alpha'
    : null
  render.blend = blend || render.blend

  // DetailNoise（扭曲噪声图）
  const dSlot = m0.detailNoise || null
  const dBuiltin = builtinNameOf(dSlot)
  const dLib = dBuiltin ? null : resolveLibName(reg, dSlot)
  let distortTexId: string | undefined
  if (dBuiltin) distortTexId = pushBuiltinTexture(reg, dBuiltin)
  else if (dLib) distortTexId = pushLibTexture(reg, dLib)

  // AlphaOverride 槽：常规 shader 仅 keyword 命中且可解析时绑定；Uber Cubemap 始终绑定
  // （61/65 无 _USEALPHAOVERRIDE keyword，但 _AlphaOverride 是其 alpha 唯一来源）。
  const useAlphaOv = /_USEALPHAOVERRIDE/.test(String(m0.kw || '')) || isUberCubemap
  const aoSlot = m0.alphaOverride
    || (texSlots._AlphaOverride && typeof texSlots._AlphaOverride === 'object' ? texSlots._AlphaOverride : null)
    || (m0.alphaTex ? { name: m0.alphaTex, guid: m0.alphaTexGuid } : null)
  const aoBuiltin = builtinNameOf(aoSlot)
  const aoLib = aoBuiltin ? null : resolveLibName(reg, aoSlot)
  let alphaTexId: string | undefined
  if (useAlphaOv && aoBuiltin) alphaTexId = pushBuiltinTexture(reg, aoBuiltin)
  else if (useAlphaOv && aoLib) alphaTexId = pushLibTexture(reg, aoLib)

  base.mat = {
    name: m0.name || null,
    texName: bareTex || mainSlot?.name || null,
    textureId: mainTexId,
    // 主贴图从哪个槽取的：mainTex（UberFXSG 常规） / tex（扁平字段） / _BaseColorMap（PBR FX 系） / _Cubemap（Uber Cubemap）
    texSlot: bareTex ? 'tex' : cubemapSlot ? '_Cubemap' : useBaseColorSlot ? '_BaseColorMap' : mainSlot ? 'mainTex' : null,
    mainTexName: mainSlot?.name ?? null,
    mainTexGuid: mainSlot?.guid ?? null,
    detailNoiseName: dSlot?.name ?? null,
    detailNoiseGuid: dSlot?.guid ?? null,
    detailMask: m0.detailMask?.name ?? null,
    channel: m0.c_MainTextureChannel || null,
    alphaCh: m0.c_MainAlphaChannel || null,
    alphaOv: null,
    ramp: [m0.c_WhiteColor, m0.c_MidColor, m0.c_LastColor].filter(Boolean).map((c: any[]) => c.slice(0, 3)),
    // Unity HLSL L954-958：`_USERAMP` keyword 命中时，三色带结果**整段替换**主体 RGB，
    // 上面的 detail 乘/加链结果被丢弃。门控是 keyword（全库 142 材质命中；`userRamp`
    // 浮点恒 1，没有区分度）。两个中点与去饱和只在 .mat YAML 里，由 ramp-mid.json 侧表补。
    rampOn: /_USERAMP/.test(String(m0.kw || '')),
    rampLast: Array.isArray(m0.c_LastColor) ? m0.c_LastColor.slice(0, 3) : null,
    rampMid: Array.isArray(m0.c_MidColor) ? m0.c_MidColor.slice(0, 3) : null,
    rampWhite: Array.isArray(m0.c_WhiteColor) ? m0.c_WhiteColor.slice(0, 3) : null,
    rampMidPos: typeof m0.f_MiddlePointPos === 'number' ? m0.f_MiddlePointPos : null,
    rampMidPos1: typeof m0.f_MiddlePointPos1 === 'number' ? m0.f_MiddlePointPos1 : null,
    desat: typeof m0.f_Desaturate === 'number' ? m0.f_Desaturate : 0,
    useramp: m0.userRamp ?? m0.f_USERAMP ?? 0,
    clip: m0.f_AlphaClip ? { on: m0.f_AlphaClip > 0.5, cutoff: m0.f_Alpha_Clip_Threshold ?? m0.f_AlphaCutoff ?? 0.5 } : null,
    fresnel: m0.f_Fresnel > 0.5 ? { power: m0.f_FresnelPower ?? 1, scale: m0.f_FresnelScale ?? 1 } : null,
    softFade: m0.f_SoftFadeFactor ?? 1,
    blend,
    blendSrc,
    blendDst,
    pan: Array.isArray(m0.pan) ? m0.pan : null,
    kw: m0.kw || '',
    distort: Number(m0.f_DistortionIntensity) || 0,
    distortChannel: m0.c_DetailDistortionChannel || null,
    // Unity _DetailDisolveChannel（HLSL L1039 的 ChannelPickerClamped 遮罩）与扰动通道是
    // **两个独立字段**：Fleks_Shiny_Additive 是 distort=[0,0,0,0] / dissolve=[0,0,0,1]，
    // mini_shock 的 Fuzz* 恰好相反。桥接层此前只能回退 distortChannel，抠形取错通道——
    // 全 0 通道会让 smoothstep(-0.25,1,0)=0.104，整层被压到 1/10。
    dissolveCh: m0.c_DetailDisolveChannel || null,
    // Unity HLSL L914-953 的 RGB 细节链：_DetailMultiplyChannel / _DetailAdditiveChannel
    // 都作用在同一张 _DetailNoise 采样上（与扰动/侵蚀共用一次采样）。
    // 两通道全 0 时 L925 的 branch 走 1.0、加法项为 0，等价于不参与。
    detailMul: m0.c_DetailMultiplyChannel || null,
    detailAdd: m0.c_DetailAdditiveChannel || null,
    // Unity HLSL L925：mulTerm = Saturation(noise×mask, 1 − _MultiplyNoiseDesaturation)
    // desat=0 → 恒等（直接乘）；desat=1 → 完全去饱和（luma 标量广播，避免单通道 mask 把 RGB 卡死）。
    // silver idx12 Clair_Coaster_Offset.mat 的 desat=1.0 + mask.b=0 → Unity B 通道不死、Web 死 → cyanPx=0。
    // 全库 1305 .mat：749 非零（640=1.0），默认 0（未导出时保守假设恒等）。
    detailMulDesat: Number(m0.f_MultiplyNoiseDesaturation) || 0,
    // Unity HLSL L1050 左右：_DetailVertexOffsetChannel 是 DetailNoise 采样通道掩码（float4）。
    // 非默认值的材质：[0,1,0.5,0] 约占一半，[0,1,0,0] 占另一半——Y 通道主导、Z 半偏移。
    // 全库 143 材质非默认，分布在 ~15 preset。默认 [1,0,0,0] 等价于取 DetailNoise.r 偏移 X 方向。
    vertexOffsetCh: m0.c_DetailVertexOffsetChannel || null,
    // _Disolve_Fade_Range 未进 unity-api dump（只在 MatProbe allProps 里），缺省由桥接层取 [-0.25,1]。
    dissolveRange: Array.isArray(m0.f_Disolve_Fade_Range) ? m0.f_Disolve_Fade_Range.slice(0, 2) : null,
    distortPan: Array.isArray(m0.detailNoisePan) ? m0.detailNoisePan.slice(0, 2) : null,
    // Unity _AlphaOverridePanning：AO 遮罩贴图的 UV 滚动速度（HLSL uv0 + time·panning）。
    // 仅 keyword 命中且挂了 AO 贴图时消费；随 kind 一起带出供桥接层装配。
    alphaOvPan: Array.isArray(m0.alphaOverridePan) ? m0.alphaOverridePan.slice(0, 2) : null,
    // Unity _AlphaOverride 贴图槽 Tiling/Offset（HLSL 走 Texture2D 节点：uv0 * ST + OF）。
    // 真值见 rock_pulsing_wall idx07/19：st [1.2,0.8] / of [-0.12,0.2]；其余层均为单位。
    alphaOvST: Array.isArray(aoSlot?.st) ? aoSlot.st.slice(0, 2) : null,
    alphaOvOff: Array.isArray(aoSlot?.of) ? aoSlot.of.slice(0, 2) : null,
    distortST: Array.isArray(dSlot?.st) ? dSlot.st.slice(0, 2) : null,
    distortOff: Array.isArray(dSlot?.of) ? dSlot.of.slice(0, 2) : null,
    hdrWhite: m0.c_WhiteColor ? m0.c_WhiteColor.slice(0, 3) : null,
    alphaTexName: aoSlot?.name ?? null,
    alphaTexGuid: aoSlot?.guid ?? null,
    ...(distortTexId ? { distortTexId } : {}),
    ...(alphaTexId ? { alphaTexId, alphaOv: m0.c_AlphaOverrideChannel || [0, 0, 0, 1] } : {})
  }

  // UV tiling / offset
  if (m0.st) render.uvScale = m0.st
  if (m0.of) render.uvOffset = m0.of

  // ---- TAS → flipbook ----
  const tas: AnyObj = s.textureSheetAnimation || {}
  const cols = Math.max(1, Number(tas.numTilesX) || 1)
  const rows = Math.max(1, Number(tas.numTilesY) || 1)
  if (tas.enabled && (cols > 1 || rows > 1)) {
    render.flipbook = {
      enabled: true,
      cols,
      rows,
      holdLast: true,
      fps: Number(tas.fps) || 20,
      cycles: Number(tas.cycleCount) || 1,
      // Unity TAS：WholeSheet 按整张图集逐帧推进；SingleRow 才由 rowMode 选行、帧在该行内推进。
      // api dump 的 tas.animation / timeMode 直接带出，消费侧据此决定帧索引跨度（总帧数 vs 列数）。
      animation: tas.animation || 'WholeSheet',
      timeMode: tas.timeMode || 'Lifetime'
    }
  }

  // ---- tracks 全量重建 ----
  base.tracks = buildTracks(s)

  // r113：拉伸 quad 逐层落位由 Unity 几何侧表注入（unityLibrary.mergeStretchGeometry），
  // 只有 StretchedBillBoard 层有意义；缺条目时留 undefined，渲染侧回退 0.663。
  if (Number.isFinite(Number(s.stretchAnchor))) {
    base.stretchAnchor = Number(s.stretchAnchor)
  }

  return base as ParticleDoc
}

// ---------------------------------------------------------------------------
// 顶层转换
// ---------------------------------------------------------------------------
export interface ApiRawDoc {
  prefab?: string
  id?: string
  systems?: AnyObj[]
  [k: string]: any
}

export function apiRawToRuntimeDoc(api: ApiRawDoc, indexes: ConverterIndexes = {}): EffectDoc {
  const { meshesIndex, texturesIndex, manifest } = indexes
  // api id 可能带序号前缀（`4_aoe_spear_sword_blue`）；manifest 权威 id 去前缀匹配一次。
  const apiSlug = String(api.id || '').replace(/^\d+_/, '')
  const entry =
    manifest?.effects?.find((e) => e.id === api.id) ||
    manifest?.effects?.find((e) => e.id === apiSlug) ||
    null

  // 贴图注册表：guid → 库内基名；小写名 → 索引条目
  const textures: TextureAsset[] = []
  const guidToName = new Map<string, string>()
  const nameToEntry = new Map<string, AnyObj>()
  for (const [name, e] of Object.entries(texturesIndex?.textures || {})) {
    const entry2 = e as AnyObj
    nameToEntry.set(name.toLowerCase(), { ...entry2, name })
    if (entry2?.guid) guidToName.set(String(entry2.guid), name)
  }
  const reg: TextureRegistry = { textures, guidToName, nameToEntry }

  const occurrence = new Map<string, number>()
  const systems = Array.isArray(api.systems) ? api.systems : []
  const objects = systems.map((s) => convertSystem(s, reg, meshesIndex, occurrence))

  return {
    version: 1,
    name: entry?.name || api.id || 'Unity Effect',
    duration: entry?.duration ?? 3,
    loop: true,
    // 背景色对齐 Unity 参考帧的清屏色：BatchRenderVFX 的 RefCamera 用
    // `new Color(0.02f, 0.02f, 0.03f, 1)`（ARGB32 8-bit → 5/5/8）。我方原值 #08090f(8,9,15)
    // 比真值亮 1.6~2×，在 embers 这类「画面几乎全黑、只有几个亮点」的 preset 上把 meanLum
    // 从 0.0227 抬到 0.0362（差值 0.0157 ≈ 背景差 0.0157），属系统性口径偏移而非粒子亮度差。
    bg: '#050508',
    grid: false,
    bloom: true,
    bloomStrength: 0,
    camera: { position: [0, 2.2, 6], target: [0, 1, 0], fov: 45 },
    objects,
    tracks: [],
    textures,
    modelAssets: []
  }
}
