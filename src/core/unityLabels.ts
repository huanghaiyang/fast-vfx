/**
 * Unity 属性面板与时间轴共用的中文名表。
 *
 * 只做「英文 key → 中文名」的静态映射，不携带任何数值语义：
 * 数值一律来自 api 真值 / particleDoc.tracks，本文件不参与换算。
 * key 与 unityDocFromApi.ts 的 DESCRIPTORS / TRACK_GROUPS 契约一致，改名会直接失配（无回退猜测）。
 */
import type { CurveTrack, ParticleDoc } from './types'

/** Unity 模块开关的中文名（modules.* 的 8 个标准键 + moduleEnabled 的补充键） */
export const MODULE_ZH: Record<string, string> = {
  emission: '发射',
  shape: '发射形状',
  colorOverLifetime: '生命期颜色',
  sizeOverLifetime: '生命期尺寸',
  rotationOverLifetime: '生命期旋转',
  velocityOverLifetime: '生命期速度',
  forceOverLifetime: '生命期受力',
  limitVelocityOverLifetime: '限速',
  textureSheetAnimation: '序列帧',
  trails: '拖尾',
  noise: '噪声',
  rotationBySpeed: '按速度旋转',
  sizeBySpeed: '按速度尺寸',
  colorBySpeed: '按速度颜色'
}

/** 轨道 key → 中文名（顺序与 unityDocFromApi 的 DESCRIPTORS 对齐） */
export const TRACK_ZH: Record<string, string> = {
  lifetime: '初始寿命',
  startSize: '初始尺寸',
  'startSize.x': '初始尺寸 X',
  'startSize.y': '初始尺寸 Y',
  'startSize.z': '初始尺寸 Z',
  startRotation: '初始旋转',
  'startRotation.x': '初始旋转 X',
  'startRotation.y': '初始旋转 Y',
  'startRotation.z': '初始旋转 Z',
  startColor: '初始颜色',
  startSpeed: '初始速度',
  gravity: '重力系数',
  gravityCurve: '重力系数曲线',

  rate: '发射速率',
  rateMultiplier: '速率倍率',
  rateOverTime: '按时间发射率',
  rateOverDistance: '按距离发射率',

  sizeOL: '生命期尺寸曲线',
  'sizeOLAxes.x': '生命期尺寸 X',
  'sizeOLAxes.y': '生命期尺寸 Y',
  'sizeOLAxes.z': '生命期尺寸 Z',
  colorOL: '生命期颜色渐变',

  rotOL: '生命期旋转 Z（旧）',
  'rotationOL.x': '生命期旋转 X',
  'rotationOL.y': '生命期旋转 Y',
  'rotationOL.z': '生命期旋转 Z',

  'velocityOL.x': '生命期速度 X',
  'velocityOL.y': '生命期速度 Y',
  'velocityOL.z': '生命期速度 Z',
  'velocityOL.orbitalX': '轨道速度 X',
  'velocityOL.orbitalY': '轨道速度 Y',
  'velocityOL.orbitalZ': '轨道速度 Z',
  'velocityOL.orbitalOffsetX': '轨道圆心 X',
  'velocityOL.orbitalOffsetY': '轨道圆心 Y',
  'velocityOL.orbitalOffsetZ': '轨道圆心 Z',
  'velocityOL.radial': '径向速度',
  'velocityOL.speedModifier': '速度倍率',

  'forceOL.x': '受力 X',
  'forceOL.y': '受力 Y',
  'forceOL.z': '受力 Z',
  'forceOL.space': '受力空间',
  'forceOL.randomized': '随机受力方向',

  limitVelocityOL: '速度上限',
  'limitVelocityOL.drag': '阻尼',
  'limitVelocityOL.limitX': '速度上限 X',
  'limitVelocityOL.limitY': '速度上限 Y',
  'limitVelocityOL.limitZ': '速度上限 Z',
  'limitVelocityOL.dampen': '衰减系数',
  'limitVelocityOL.separateAxes': '分轴限速',
  'limitVelocityOL.multiplyDragByParticleSize': '阻尼×粒子尺寸',
  'limitVelocityOL.multiplyDragByParticleVelocity': '阻尼×粒子速度',

  'trails.lifetime': '拖尾寿命',
  'trails.widthOverTrail': '拖尾宽度曲线',
  'trails.colorOverTrail': '拖尾颜色渐变',
  'trails.colorOverLifetime': '拖尾生命期颜色',

  'noise.strength': '噪声强度',
  'noise.strengthX': '噪声强度 X',
  'noise.strengthY': '噪声强度 Y',
  'noise.strengthZ': '噪声强度 Z',
  'noise.frequency': '噪声频率',
  'noise.scrollSpeed': '噪声滚动速度',
  'noise.damping': '噪声阻尼',
  'noise.octaveCount': '噪声层数',
  'noise.octaveMultiplier': '噪声层倍率',
  'noise.octaveScale': '噪声层缩放',
  'noise.remap': '噪声重映射',
  'noise.positionAmount': '噪声位移量',
  'noise.rotationAmount': '噪声旋转量',
  'noise.sizeAmount': '噪声尺寸量',

  'tas.frameOverTime': '序列帧进度',
  'tas.startFrame': '序列帧起始帧',
  'tas.cycleCount': '序列帧循环数',
  'tas.rowMode': '序列帧行模式',
  'tas.rowIndex': '序列帧行号',
  'tas.numTilesX': '序列帧列数',
  'tas.numTilesY': '序列帧行数',
  'tas.fps': '序列帧帧率',
  'tas.speedRange': '序列帧速度范围',

  colorBySpeed: '按速度颜色',
  sizeBySpeed: '按速度尺寸',
  'sizeBySpeed.x': '按速度尺寸 X',
  'sizeBySpeed.y': '按速度尺寸 Y',
  'sizeBySpeed.z': '按速度尺寸 Z',
  'rotationBySpeed.x': '按速度旋转 X',
  'rotationBySpeed.y': '按速度旋转 Y',
  'rotationBySpeed.z': '按速度旋转 Z',
  'sizeBySpeed.range': '尺寸速度区间',
  'colorBySpeed.range': '颜色速度区间',
  'rotationBySpeed.range': '旋转速度区间'
}

/** 轨道的中文名；表里没有就退回 api 自带 label（绝不编造翻译） */
export function trackZh(t: CurveTrack): string {
  return TRACK_ZH[t.key] || t.label || t.key
}

/**
 * 取轨道的关键帧（min/max 双轨中较"有内容"的一条）：
 * 曲线模式两边同形，优先 max；只有 min 有关键帧时用 min。渐变轨不给伪 k 帧（返回空）。
 * 关键帧的 t 是**粒子寿命进度 0..1**，不是文档时间。
 */
export function trackKeys(t: CurveTrack): Array<{ t: number; v: number }> {
  if (t.kind === 'gradient') return []
  const a = t.max?.keys || []
  const b = t.min?.keys || []
  const src = a.length >= b.length ? a : b
  return src.map((k) => ({ t: Number(k.t) || 0, v: Number(k.v) || 0 }))
}

/** 轨道关键帧数（渐变轨换算成色键 + 透明键的总数） */
export function trackKeyCount(t: CurveTrack): number {
  if (t.kind === 'gradient') {
    const g = t.gradient || t.gradientMax || null
    return (g?.colorKeys?.length || 0) + (g?.alphaKeys?.length || 0)
  }
  return trackKeys(t).length
}

/** 轨道形态的中文说明（区分「常量无帧」与「曲线有帧」，不再一律叫缺失） */
export function trackShapeZh(t: CurveTrack): string {
  if (t.kind === 'gradient') {
    const g = t.gradient || t.gradientMax || null
    const n = (g?.colorKeys?.length || 0) + (g?.alphaKeys?.length || 0)
    return n ? `渐变 · ${n} 键` : '渐变 · 常值'
  }
  const n = trackKeyCount(t)
  if (n) return `${t.mode || 'Curve'} · ${n} 键`
  const c = t.constants
  if (c && c.constant != null) return '常量'
  return '常值（Unity 未写关键帧）'
}

/**
 * 一个 Unity 粒子层里**真正有关键帧**的轨道（按 DESCRIPTORS 顺序）。
 * 常量轨（Unity 里 legit 没有 k 帧）不进来，避免把常量冒充成缺失；
 * Unity 中未启用的模块（modules[x]===false）也不进来 —— 渲染侧已忽略，列出来只会误导。
 */
export function unityKeyedTracks(p: ParticleDoc): CurveTrack[] {
  const tracks = (p as unknown as { tracks?: CurveTrack[] }).tracks
  if (!Array.isArray(tracks)) return []
  const mods = ((p as unknown as { modules?: Record<string, boolean> }).modules || {}) as Record<string, boolean>
  return tracks.filter((t) => {
    if (t.module && mods[t.module] === false) return false
    return trackKeyCount(t) > 0
  })
}

export interface UnityModuleRow {
  module: string
  label: string
  /** 该模块下有关键帧的曲线条数 */
  curves: number
  /** 关键帧总数（曲线取 k 帧数，渐变取色键+透明键） */
  keys: number
  /** 泳道上要画的刻度（寿命进度 0..1，去重后升序） */
  ticks: number[]
}

/**
 * 把「按曲线」的 Unity 轨道折成「按模块」一行，给时间轴用：
 * 一层 89 条描述符里绝大多数是 2 帧直线默认值，逐条列出会把时间轴撑成几百行，
 * 按模块折叠后每层只剩真正参与渲染的几组。
 */
export function unityModuleRows(p: ParticleDoc): UnityModuleRow[] {
  const keyed = unityKeyedTracks(p)
  const groups = new Map<string, CurveTrack[]>()
  for (const t of keyed) {
    const m = t.module || '其他'
    const arr = groups.get(m) || []
    arr.push(t)
    groups.set(m, arr)
  }
  const rows: UnityModuleRow[] = []
  for (const [module, list] of groups) {
    let keys = 0
    let widest: CurveTrack | null = null
    for (const t of list) {
      const n = trackKeyCount(t)
      keys += n
      if (!widest || n > trackKeyCount(widest)) widest = t
    }
    const ticks = new Set<number>()
    for (const t of list) {
      for (const k of trackKeys(t)) ticks.add(Math.round(Math.min(1, Math.max(0, k.t)) * 1000) / 1000)
    }
    rows.push({
      module,
      label: `${MODULE_ZH[module] || module} · ${keys} 键`,
      curves: list.length,
      keys,
      ticks: widest ? [...ticks].sort((a, b) => a - b) : []
    })
  }
  return rows
}
