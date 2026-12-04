/**
 * Unity 曲线轨道运行时求值器（`ParticleDoc.tracks`，契约见 tools/unity-tracks-build.mjs）。
 *
 * 与渲染用派生 LUT（sizeCurve / overLife.* / colorLife）并存：本模块直接消费探针导出的
 * 原始 MinMaxCurve / MinMaxGradient 轨道，按 Unity Shuriken 语义在粒子生命归一化时间
 * t01 ∈ [0,1] 上采样（不是全局时间）。
 *
 * 随机口径：TwoConstants / TwoCurves / TwoColors / TwoGradients 的随机槽必须在粒子
 * spawn 时分配一次并保存（slot），不能每帧重roll；随机数一律走项目分流 `rnd()`，
 * 不使用 Math.random。
 */
import type { CurveTrack, CurveTrackAnim, CurveTrackGradient } from './types'
import { rnd } from './rng'

/** `?legacyZeroCurveMultiplier=1`：恢复旧版把合法 0 倍率改成 1 的行为。 */
const LEGACY_ZERO_CURVE_MULTIPLIER =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyZeroCurveMultiplier=1\b/.test((globalThis as any).location.search || '')

/** `?legacyCurveWeightMode=1`：忽略 weightedMode，恢复旧版始终消费切线权重。 */
const LEGACY_CURVE_WEIGHT_MODE =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyCurveWeightMode=1\b/.test((globalThis as any).location.search || '')

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)

/** 按 key 建索引；下游行为用 `liveTrack(doc, key)` 取真值轨。 */
export function trackMap(doc: { tracks?: CurveTrack[] } | null | undefined): Map<string, CurveTrack> {
  const m = new Map<string, CurveTrack>()
  for (const t of doc?.tracks ?? []) {
    if (t && t.key) m.set(t.key, t)
  }
  return m
}

/**
 * 真值轨判定：source=api 且 track.enabled !== false。
 * export-missing（legacy 未导出 / 曲线轨空 / 单关键帧）一律不消费，保留旧字段回退，
 * 不把空轨当常数轨使用。模块开关由调用方按 `modules` 门控。
 */
export function liveTrack(t: CurveTrack | undefined | null): CurveTrack | null {
  if (!t) return null
  if (t.source !== 'api') return null
  if (t.enabled === false) return null
  return t
}

function num(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/**
 * Unity AnimationCurve 段内插值。
 *
 * 切线口径（Unity `Keyframe.inTangent/outTangent`，单位 dv/dt）：
 * `weightedMode=None(0)` 时权重不参与求值，固定使用 1/3；In/Out/Both 暂沿用旧加权算法，
 * 把贝塞尔控制点沿 x 轴偏移 w·dx（完整 Unity 加权切线语义仍待逐模式真值复核）：
 *   c1 = (a.t + w0·dx, a.v + w0·dx·a.outT)
 *   c2 = (b.t - w1·dx, b.v - w1·dx·b.inT)
 * 再按归一化 u 做三次 de Casteljau。首尾键外推取端点（preWrap/postWrap 在生命归一化
 * 区间内不参与；Loop/PingPong 语义未在本批真值出现，登记为缺口）。
 */
export function evalAnimCurve(curve: CurveTrackAnim | null | undefined, t01: number): number {
  if (!curve || !Array.isArray(curve.keys) || curve.keys.length === 0) return 1
  const keys = curve.keys
  const t = clamp01(t01)
  if (t <= keys[0].t) return keys[0].v
  const last = keys[keys.length - 1]
  if (t >= last.t) return last.v
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]
    const b = keys[i + 1]
    if (t >= a.t && t <= b.t) {
      const dx = b.t - a.t
      if (dx < 1e-6) return b.v
      const u = (t - a.t) / dx
      // WeightedMode.None(0) 的权重值不参与求值；In/Out/Both 暂沿用原加权算法。
      const weightedOut = LEGACY_CURVE_WEIGHT_MODE || (a.weightedMode ?? 0) !== 0
      const weightedIn = LEGACY_CURVE_WEIGHT_MODE || (b.weightedMode ?? 0) !== 0
      const w0 = weightedOut && a.outW > 0 ? a.outW : 1 / 3
      const w1 = weightedIn && b.inW > 0 ? b.inW : 1 / 3
      const c1y = a.v + w0 * dx * a.outT
      const c2y = b.v - w1 * dx * b.inT
      const iu = 1 - u
      return (
        iu * iu * iu * a.v +
        3 * iu * iu * u * c1y +
        3 * iu * u * u * c2y +
        u * u * u * b.v
      )
    }
  }
  return last.v
}

/** 常数轨取标量：constant 优先，回退 constantMax / constantMin。 */
function constantScalar(t: CurveTrack): number {
  const c = t.constants
  if (!c) return 0
  if (typeof c.constant === 'number') return c.constant
  return num(c.constantMax ?? c.constantMin ?? c.constant)
}

/** 标量轨原始值（bool / number / string / 数组直取，不做数值强转）。 */
export function scalarRaw(track: CurveTrack | null | undefined): unknown {
  return track?.constants?.constant
}

/** 标量轨数值：非有限回退 fallback。 */
export function scalarNum(track: CurveTrack | null | undefined, fallback = 0): number {
  const v = num(track?.constants?.constant)
  return Number.isFinite(v) ? v : fallback
}

/** 标量轨布尔：true / "true" / 1 视为真；缺省 fallback。 */
export function scalarBool(track: CurveTrack | null | undefined, fallback = false): boolean {
  const v = track?.constants?.constant
  if (v == null) return fallback
  if (typeof v === 'boolean') return v
  if (typeof v === 'number') return v !== 0
  return String(v).toLowerCase() === 'true'
}

/** 标量轨二元数组（如 speedRange [min,max]）；非数组回退 fallback。 */
export function scalarArr(
  track: CurveTrack | null | undefined,
  fallback: [number, number]
): [number, number] {
  const v = track?.constants?.constant
  if (Array.isArray(v) && v.length >= 2) return [num(v[0]), num(v[1])]
  return fallback
}

/**
 * 采样 MinMaxCurve 轨（标量）。
 *
 * mode 语义（Unity ParticleSystemCurveMode）：
 *  - Constant：取常数；
 *  - TwoConstants：每粒子 [constantMin, constantMax] 随机（slot 固定于 spawn）；
 *  - Curve：取 max 曲线；
 *  - TwoCurves：min/max 两条曲线之间按 slot 随机；
 *  - null/未知：按常数 max 兜底，不造曲线系数。
 *
 * @param t01 生命归一化时间 0..1
 * @param slot 粒子 spawn 时分配的随机槽 0..1；缺省时现 roll（仅用于非粒子上下文）
 * @returns 采样值 × multiplier
 */
export function evalMinMax(track: CurveTrack | null | undefined, t01: number, slot?: number): number {
  if (!track) return 1
  const mode = track.mode ?? 'Constant'
  const rawMultiplier = track.multiplier == null ? 1 : Number(track.multiplier)
  const finiteMultiplier = Number.isFinite(rawMultiplier) ? rawMultiplier : 1
  const mult = LEGACY_ZERO_CURVE_MULTIPLIER ? finiteMultiplier || 1 : finiteMultiplier
  const s = slot ?? rnd()
  let v: number
  switch (mode) {
    case 'TwoConstants': {
      const c = track.constants
      const lo = num(c?.constantMin ?? c?.constant)
      const hi = num(c?.constantMax ?? c?.constant)
      v = lo + (hi - lo) * s
      break
    }
    case 'TwoCurves': {
      const lo = evalAnimCurve(track.min, t01)
      const hi = evalAnimCurve(track.max, t01)
      v = lo + (hi - lo) * s
      break
    }
    case 'Curve':
      v = track.max ? evalAnimCurve(track.max, t01) : evalAnimCurve(track.min, t01)
      break
    case 'Constant':
    default:
      v = constantScalar(track)
      break
  }
  return v * mult
}

function asColorArray(v: unknown): [number, number, number, number] | null {
  if (!Array.isArray(v) || v.length < 3) return null
  return [num(v[0]), num(v[1]), num(v[2]), v.length >= 4 ? num(v[3]) : 1]
}

/** 常数 Color 轨（mode Color / TwoColors / RandomColor）。 */
function constantColor(t: CurveTrack): [number, number, number, number] | null {
  const c = t.constants
  if (!c) return null
  return asColorArray(c.constant ?? c.constantMax ?? c.constantMin)
}

function lerpColor(
  a: [number, number, number, number],
  b: [number, number, number, number],
  s: number
): [number, number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * s,
    a[1] + (b[1] - a[1]) * s,
    a[2] + (b[2] - a[2]) * s,
    a[3] + (b[3] - a[3]) * s
  ]
}

/** 渐变键之间线性插值（Unity GradientMode.Blend 语义；颜色键与 alpha 键分开采样）。 */
export function sampleGradient(
  g: CurveTrackGradient | null | undefined,
  t01: number
): [number, number, number, number] {
  const fallback: [number, number, number, number] = [1, 1, 1, 1]
  if (!g || !Array.isArray(g.colorKeys) || g.colorKeys.length === 0) return fallback
  const t = clamp01(t01)
  const ck = g.colorKeys.slice().sort((a, b) => a.t - b.t)
  let rgb: [number, number, number, number]
  if (t <= ck[0].t) {
    rgb = [ck[0].r, ck[0].g, ck[0].b, ck[0].a ?? 1]
  } else {
    const last = ck[ck.length - 1]
    if (t >= last.t) {
      rgb = [last.r, last.g, last.b, last.a ?? 1]
    } else {
      rgb = [1, 1, 1, 1]
      for (let i = 0; i < ck.length - 1; i++) {
        const a = ck[i]
        const b = ck[i + 1]
        if (t >= a.t && t <= b.t) {
          const dx = Math.max(1e-6, b.t - a.t)
          const u = (t - a.t) / dx
          rgb = [
            a.r + (b.r - a.r) * u,
            a.g + (b.g - a.g) * u,
            a.b + (b.b - a.b) * u,
            (a.a ?? 1) + ((b.a ?? 1) - (a.a ?? 1)) * u
          ]
          break
        }
      }
    }
  }
  // alphaKeys 独立轨道：有就覆盖颜色键自带的 a。
  if (Array.isArray(g.alphaKeys) && g.alphaKeys.length) {
    const ak = g.alphaKeys.slice().sort((a, b) => a.t - b.t)
    if (t <= ak[0].t) rgb[3] = ak[0].a
    else if (t >= ak[ak.length - 1].t) rgb[3] = ak[ak.length - 1].a
    else {
      for (let i = 0; i < ak.length - 1; i++) {
        const a = ak[i]
        const b = ak[i + 1]
        if (t >= a.t && t <= b.t) {
          const dx = Math.max(1e-6, b.t - a.t)
          rgb[3] = a.a + (b.a - a.a) * ((t - a.t) / dx)
          break
        }
      }
    }
  }
  return rgb
}

/**
 * 采样 MinMaxGradient 轨（RGBA 0..1，原始字节口径，不做 sRGB→linear 转换）。
 *
 *  - Gradient：取 gradient；
 *  - TwoGradients：gradientMin / gradientMax 之间按 slot 随机；
 *  - Color：常数色；
 *  - TwoColors / RandomColor：constantMin / constantMax 颜色之间按 slot 随机。
 */
export function evalGradient(
  track: CurveTrack | null | undefined,
  t01: number,
  slot?: number
): [number, number, number, number] {
  if (!track) return [1, 1, 1, 1]
  const mode = track.mode ?? 'Color'
  const s = slot ?? rnd()
  switch (mode) {
    case 'Gradient':
      return sampleGradient(track.gradient, t01)
    case 'TwoGradients': {
      const lo = sampleGradient(track.gradientMin, t01)
      const hi = sampleGradient(track.gradientMax, t01)
      return lerpColor(lo, hi, s)
    }
    case 'TwoColors':
    case 'RandomColor': {
      const lo = asColorArray(track.constants?.constantMin) ?? [1, 1, 1, 1]
      const hi = asColorArray(track.constants?.constantMax) ?? [1, 1, 1, 1]
      return lerpColor(lo, hi, s)
    }
    case 'Color':
    default:
      return constantColor(track) ?? [1, 1, 1, 1]
  }
}
