/**
 * Unity 语义 → three.quarks 系统桥接层
 *
 * 迁移自 three.quarks（源码已 vendored 到 src/vendor/quarks），
 * 目的是拿到 Unity Shuriken 的完整渲染语义：
 * 6 种 RenderMode、UV tile（sprite sheet）、soft particle、stretched billboard。
 *
 * 数据侧仍用我们自己的 ParticleDoc（来自 Unity YAML 还原），这里只做参数翻译。
 */
import * as THREE from 'three'
import * as Q from '../vendor/quarks/three/index'
import { uberfxTexKey } from '../vendor/quarks/three/uberfxTex'
import { getMesh, alignMeshAxis } from './unityMeshes'
import { setStream, resetStream, rnd } from './rng'
import { trackMap, liveTrack, evalMinMax, evalGradient, clamp01, scalarNum, scalarBool, scalarArr } from './curves'
import type { CurveTrack, Custom1Component, Custom1Track } from './types'

// ---------------------------------------------------------------------------
// r67 · P0-2 全量手性转换
//
// Unity VFX 是左手系（X 右 / Y 上 / Z 前），three 是右手系（X 右 / Y 上 / Z 后）。
// 相机 X 取反（legacyCameraHandedness）在 L2092 已做；但物体 transform.position.x、
// transform.rotation、velocityOverLifetime.x、shape.position.x / rotation.x / mesh 顶点
// 都没做镜像 → 全库 27% (4797/17621) 系统有非零 rotation / offset，其中 94% (4521) 是旋转。
//
// 数学：绕 Y 旋转 θ 的物体在右手系应渲染成 -θ（或 X 轴镜像 = 旋转轴 x 取反）；
// position.x 直接取反；velocityOL / shape 的 x 分量取反；mesh 顶点 x 取反。
//
// 默认开启。`?legacyObjectHandedness=1` 关闭。
// ---------------------------------------------------------------------------
const LEGACY_OBJECT_HAND =
  typeof location !== 'undefined' &&
  /[?&]legacyObjectHandedness=1\b/.test(location.search || '')

const HAND_X = LEGACY_OBJECT_HAND ? 1 : -1

// r76：Custom1 曲线插值默认改 Unity Hermite（含 inT/outT slope）；
// `?legacyCustom1Linear=1` 强制回退旧线性（与修复前像素逐位吻合）。
const LEGACY_C1_LINEAR =
  typeof location !== 'undefined' &&
  /[?&]legacyCustom1Linear=1\b/.test(location.search || '')

// ---------------------------------------------------------------------------
// Unity Custom Data → Custom1 逐粒子曲线（UberFXSG 的 uv0.zw）
//
// 这些粒子渲染器启用的是 `Custom1XYZW` 而不是 UV2，Unity 于是把 Custom1 绑到 TEXCOORD0.zw，
// 而 UberFXSG 的 `IN.uv0` 就是 `(UV.xy, UV2.zw)` —— 也就是 uv0.z/w 其实是 Custom1.x/y：
//   uv0.z → 颜色链 `表面RGB × (uv0.z + 1)`（HLSL L967-970）
//   uv0.w → erosion 阈值 `remap(uv0.w − 1)`（HLSL L1003-1019）
// 二者都由 Custom Data 模块按归一化寿命生成（Curve/TwoConstants/Constant），因此可以按 age 复现。
// 真值取证：Assets/Editor/CustomDataProbe.cs + pipeline-cutover.md §14.17。
// ---------------------------------------------------------------------------
const C1_STEPS = 33

/**
 * Unity AnimationCurve 的 Hermite 平滑插值。
 *
 * 键是 4 元组 [t, v, inT, outT]：outT 是从该键离开的切线，inT 是进入下一键的切线。
 * 当 slope 都为 0（老格式或未加权曲线）时 Hermite 退化为线性。
 * preWrap/postWrap 默认 Clamp → t<keys[0].t 或 t>=keys[last].t 时取端点值。
 */
function sampleC1KeysHermite(keys: number[][], t: number): number {
  if (!keys.length) return 0
  if (keys.length === 1) return keys[0][1]
  // 找 i 使得 keys[i][0] <= t < keys[i+1][0]
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] <= t) i++
  const k0 = keys[i]
  const k1 = keys[i + 1]
  const t0 = k0[0]
  const v0 = k0[1]
  const t1 = k1[0]
  const v1 = k1[1]
  const span = t1 - t0
  if (span <= 1e-6) return v1
  const u = Math.min(1, Math.max(0, (t - t0) / span))
  // Hermite 基函数
  const u2 = u * u
  const u3 = u2 * u
  const h00 = 2 * u3 - 3 * u2 + 1
  const h10 = u3 - 2 * u2 + u
  const h01 = -2 * u3 + 3 * u2
  const h11 = u3 - u2
  const outT0 = k0[2] || 0 // 离开 k0 的切线（side table 字段 outT）
  const inT1 = k1[3] || 0 // 进入 k1 的切线（side table 字段 inT）
  return h00 * v0 + h10 * outT0 * span + h01 * v1 + h11 * inT1 * span
}

/** 关键帧线性采样（仅 legacyCustom1Linear=1 时回退用）。 */
function sampleC1KeysLinear(keys: number[][], t: number): number {
  if (!keys.length) return 0
  if (keys.length === 1) return keys[0][1]
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] <= t) i++
  const t0 = keys[i][0]
  const v0 = keys[i][1]
  const t1 = keys[i + 1][0]
  const v1 = keys[i + 1][1]
  const span = t1 - t0
  if (span <= 1e-6) return v1
  const f = Math.min(1, Math.max(0, (t - t0) / span))
  return v0 + (v1 - v0) * f
}

/** 默认 Hermite；`?legacyCustom1Linear=1` 强制线性。 */
function sampleC1Keys(keys: number[][], t: number): number {
  return LEGACY_C1_LINEAR ? sampleC1KeysLinear(keys, t) : sampleC1KeysHermite(keys, t)
}

/** 单个 Custom1 分量在归一化寿命 t 处的值。 */
function evalCustom1(c: Custom1Component | undefined, t: number): number {
  if (!c) return 0
  const mult = Number.isFinite(c.multiplier) ? c.multiplier : 1
  if (c.mode === 'Curve' || c.mode === 'TwoCurves') {
    if (!c.keys.length) return 0
    return mult * sampleC1Keys(c.keys, t)
  }
  if (c.mode === 'TwoConstants') {
    // Unity 逐粒子在 [min,max] 上均匀取一个稳定随机；这里取中值（无逐粒子随机槽可用），
    // 当 min==max（绝大多数材质）时与真值完全一致。
    return (c.constantMin + c.constantMax) / 2
  }
  return c.constant
}

/** 把一个系统的 Custom1 分量烘成两条长度 C1_STEPS 的采样表，供 BaseSpriteBatch 逐粒子查表。 */
function bakeCustom1(c1: Custom1Track | undefined): { xTable: Float32Array; yTable: Float32Array } | null {
  if (!c1 || !c1.enabled) return null
  const xTable = new Float32Array(C1_STEPS)
  const yTable = new Float32Array(C1_STEPS)
  for (let i = 0; i < C1_STEPS; i++) {
    const t = i / (C1_STEPS - 1)
    xTable[i] = evalCustom1(c1.x, t)
    yTable[i] = evalCustom1(c1.y, t)
  }
  return { xTable, yTable }
}

type AnyDoc = any

/**
 * 回归线对照开关：`?legacySize=1` 走旧尺寸语义（反序 min>max 压成上界常数；
 * Stretched 长轴按旧 spin.stretch 复算）。默认新语义；只在系统构建时读一次 URL，
 * 不进入 RNG 流，不影响 seed 幂等。
 */
const LEGACY_SIZE =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacySize=1\b/.test((globalThis as any).location.search || '')

/**
 * 回归线对照开关：`?legacyLinearCurve=1` 把 Size over Lifetime 的曲线退回「两键线性插值」。
 * 起因（r90）：Unity 的曲线是带切线的三次 Hermite，api dump 的 `maxCurve.keys` 里 inT/outT
 * 一直都在，但 loader 只取了 (t,v) 丢了切线 ⇒ 我方线性插值系统性偏大。
 * 实证：idx18 的 sizeOL 键是 (0,0.5795,outT=0)、(1,1,inT=1)，Unity `Evaluate` 在 t=0.75 给
 * 0.7937，线性给 0.8949；按 Hermite 重算正好 0.7937。
 */
const LEGACY_LINEAR_CURVE =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyLinearCurve=1\b/.test((globalThis as any).location.search || '')

/**
 * 回归线对照开关：`?legacyEmitCeil=1` 恢复上游 quarks 的 `Math.ceil(waitEmiting)` 进位口径。
 * 起因（r91）：Unity 的 rate-over-time 是累加到 1 才生（floor）。idx18 t=0.8 实证 Unity 19 片
 * （年龄 0.04…0.76，startDelay=0、rate=25 Constant），我方 ceil 口径在第一个 tick 就生一片 ⇒ 20 片
 * （0.04…0.80），每帧恒多一片且最老一片年龄偏大一个 1/rate。
 */
const LEGACY_EMIT_CEIL =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyEmitCeil=1\b/.test((globalThis as any).location.search || '')

/**
 * 回归线对照开关：`?legacyTrailShape=1` 关掉 Unity TrailModule 的逐点语义
 * （widthOverTrail / colorOverTrail / sizeAffectsWidth / inheritParticleColor），
 * 退回「宽度=粒子尺寸、颜色=粒子色」的旧行为。只用于 A/B 抓帧，不进入 RNG 流。
 */
const LEGACY_TRAIL_SHAPE =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyTrailShape=1\b/.test((globalThis as any).location.search || '')

// 回归线对照开关：`?legacyColorOLGrad=1` 关掉「colorOverLifetime TwoGradients 逐粒子
// min/max 双渐变 lerp」，退回 gradientOf(doc) 的单条渐变（r71 前行为）。默认新语义。
const LEGACY_COLOR_OL_GRAD =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyColorOLGrad=1\b/.test((globalThis as any).location.search || '')

/**
 * 回归线对照开关：`?legacyLocalDecal=1` 关掉「无网格 Local/World Billboard 的水平贴片语义」，
 * 退回 three.quarks 的正对相机 BillBoard。默认新语义；只在系统构建时读一次 URL，
 * 不进入 RNG 流，不影响 seed 幂等。r42 的 A/B 取证用。
 */
const LEGACY_LOCAL_DECAL =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyLocalDecal=1\b/.test((globalThis as any).location.search || '')

/**
 * r43 缺口 25 回归线对照开关：`?legacyMeshDecal=1` 关掉「Mesh + RenderAlignment=Velocity(4)
 * 的网格长轴逐帧对齐速度」与「原生 Mesh 不套 lengthScale」，退回 r42 的单位四元数 +
 * lengthScale 沿 Z 拉伸（石块保持原生竖直姿态）。默认新语义；只在系统构建时读一次 URL，
 * 不进入 RNG 流，不影响 seed 幂等。
 */
const LEGACY_MESH_DECAL =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyMeshDecal=1\b/.test((globalThis as any).location.search || '')

/**
 * r43 缺口 22 回归线对照开关：`?legacySoftSize=1` 关掉「api RenderMode=Stretch(1) +
 * size3D 的长度轴语义」，退回 r42 的 Stretch→BillBoard 分流（startSizeY 被
 * particle_vert 当成 quad 屏幕高度）。默认新语义；只在系统构建时读一次 URL。
 */
const LEGACY_SOFT_SIZE =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacySoftSize=1\b/.test((globalThis as any).location.search || '')

/**
 * r53 / ROADMAP P1-5 回归线对照开关：`?legacyMeshLocalBounds=1` 关掉
 * 「原生 Mesh + RenderAlignment=Local/World + pivot.z≠0 时，用 Unity 运行时 meshBounds
 * 直接对齐网格几何」的新语义，退回 r42 的 transformedMesh（uniform=meshBoundsMaxAxis、
 * 叠加 lengthScale 沿 Z 拉伸、pivot 按 (pv-0.5) 三轴平移、pivot.z 被丢弃）。
 *
 * 真值取证（tmp-r53/idx12-*）：silver_shootingstar idx12 `Clair_Coaster_Offset` 的
 * Unity meshBounds.min/max = [-0.5766,-0.5377,-0.1031] / [0.6073,0.6715,1.2626]；
 * bin 几何按 size 逐轴缩放后 X/Y 已逐位吻合，只有 Z 差 +1.2018，恰等于
 * pivot.z(0.88) × meshBounds.z(1.365735)。旧实现把 pivot.z 硬编码成 0（见下方 pivot3），
 * 又用 (pivot-0.5) 三轴平移把几何沿 X 推走 -1.3657，再叠加 lengthScale=2 沿 Z 拉伸，
 * 于是紧凑的 twirl 线圈被拉成 3 条大 S 飘带（cover 10.64× / bboxW 2.54×）。
 * 默认新语义；只在系统构建时读一次 URL，不进入 RNG 流，不影响 seed 幂等。
 */
const LEGACY_MESH_LOCAL_BOUNDS =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyMeshLocalBounds=1\b/.test((globalThis as any).location.search || '')

/**
 * r56 / P2-2 回归线对照开关：`?legacyZeroSpeedStretch=1` 关掉 Unity StretchedBillBoard
 * 完整语义（速度只定方向、长度=size×lengthScale），退回 r43~r55 的 ZERO_SPEED_EPS=5e-3 +
 * speedFactor=0→BaseSpriteBatch 兜底 0.001 的行为。与 SpriteBatch.ts 的同名开关联动：
 * 它关掉 shader 的 ZERO_SPEED_STRETCH define，这里把 speedFactor 设回 0 触发 vendor 兜底。
 * 默认新语义；只在系统构建时读一次 URL，不进入 RNG 流，不影响 seed 幂等。
 */
const LEGACY_ZERO_SPEED_STRETCH =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyZeroSpeedStretch=1\b/.test((globalThis as any).location.search || '')

/**
 * r73 回归线对照：converter 把 Unity Horizontal/VerticalBillboard 写成字符串，
 * 旧分流只识别数字 2/3，导致 named mode 落回 BillBoard。
 * `?legacyNamedRenderMode=1` 保留旧行为；默认按字符串恢复水平/竖直语义。
 */
const LEGACY_NAMED_RENDER_MODE =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyNamedRenderMode=1\b/.test((globalThis as any).location.search || '')

/** `?legacyStartRotation3D=1`：Mesh 初始姿态退回旧的单标量随机旋转。 */
const LEGACY_START_ROTATION_3D =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyStartRotation3D=1\b/.test((globalThis as any).location.search || '')

/**
 * `?legacyEulerCurveAxes=1`：Mesh 初始姿态 Euler 轴在 Curve/TwoCurves 模式下退回旧路径。
 * 默认开启接入——Curve → PiecewiseBezier，TwoCurves → 自定义 LerpCurvesGenerator。
 */
const LEGACY_EULER_CURVE_AXES =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyEulerCurveAxes=1\b/.test((globalThis as any).location.search || '')

/**
 * r57 / P2-1 → r68 曾默认 0.77（= 1/1.3，抵消 r57 观察到的 flipbook sprite ~1.3× 偏大）。
 * r78 逐层复查：没有任何一层支持 0.77；r83 全幅抽样（holy_trail / rock_pulsing_wall /
 * silver_shootingstar / blood_cross_explosions × t=0.2/0.8/1.6，cam46，seed 1234）显示
 * 1.0 在 cover / bright60 / bbox 上全面不差于 0.77，holy 与 rpw 明显更接近 Unity 真值
 * ⇒ r83 起默认 1.0，0.77 的偏差来源已在语义层（spriteSize / 图集裁切）单独定位，不再用
 * 全局系数掩盖。`?spriteSizeCal=<factor>` 保留为回退开关（如 `?spriteSizeCal=0.77`）。
 * 应用范围：全部粒子系统的 startSize 三轴（sizeXGen / sizeYGen / sizeZGen）。
 */
/** r86：Unity (One, OneMinusSrcAlpha) 的直通颜色语义＝叠加式混合，用 `?blendOne=1` 做 A/B。 */
const BLEND_ONE =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]blendOne=1\b/.test((globalThis as any).location.search || '')

const SPRITE_SIZE_CAL = (() => {
  if (typeof globalThis === 'undefined' || typeof (globalThis as any).location === 'undefined') return 1
  const m = /[?&]spriteSizeCal=([0-9.]+)/.exec((globalThis as any).location.search || '')
  const v = m ? Number(m[1]) : 1
  return Number.isFinite(v) && v > 0 ? v : 1
})()

/** 用 doc 里的曲线点做插值，等价于 Unity 的 MinMaxCurve 采样 */
class CurveFn {
  readonly type = 'function'
  private pts: { t: number; v: number; inT?: number; outT?: number }[]
  constructor(points?: { t: number; v: number; inT?: number; outT?: number }[], fallback = 1) {
    const pts = (points || []).filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v))
    this.pts = pts.length ? pts.slice().sort((a, b) => a.t - b.t) : [{ t: 0, v: fallback }, { t: 1, v: fallback }]
  }
  startGen() {}
  genValue(_memory: unknown, t: number) {
    const pts = this.pts
    if (t <= pts[0].t) return pts[0].v
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      if (t >= a.t && t <= b.t) {
        const dx = b.t - a.t
        // r90：带切线时按 Unity 的 AnimationCurve 语义做三次 Hermite（段左端用 a.outT、
        // 右端用 b.inT，dx 缩放回时间域）。两点都缺切线才退线性，保证无切线的派生曲线不变。
        if (dx > 1e-6 && Number.isFinite(a.outT) && Number.isFinite(b.inT)) {
          const u = (t - a.t) / dx
          const u2 = u * u
          const u3 = u2 * u
          const h00 = 2 * u3 - 3 * u2 + 1
          const h10 = u3 - 2 * u2 + u
          const h01 = -2 * u3 + 3 * u2
          const h11 = u3 - u2
          return h00 * a.v + h10 * dx * (a.outT as number) + h01 * b.v + h11 * dx * (b.inT as number)
        }
        const k = dx < 1e-6 ? 0 : (t - a.t) / dx
        return a.v + (b.v - a.v) * k
      }
    }
    return pts[pts.length - 1].v
  }
  toJSON() {
    return { type: 'function' }
  }
  clone() {
    return new CurveFn(this.pts)
  }
}

/**
 * Unity burst 计数 RandomBetweenTwoConstants：每次 burst 触发时在 [min,max] 内取一个
 * 整数（含两端）。随机槽在 startGen 时从本系统流取一次，restart 后由 ParticleSystem.restart
 * 重新 startGen 复位；不随帧重取，也不依赖调用顺序。流绑定由引擎 stepQuarks 逐系统切流保证。
 */
class BurstCountGen {
  readonly type = 'value'
  private indexCount = -1
  constructor(public a: number, public b: number) {}
  startGen(memory: any) {
    this.indexCount = memory.length
    memory.push(rnd())
  }
  genValue(memory: any): number {
    if (this.indexCount === -1) this.startGen(memory)
    const r = memory[this.indexCount] ?? 0
    const lo = Math.min(this.a, this.b)
    const hi = Math.max(this.a, this.b)
    const n = Math.floor(lo + r * (hi - lo + 1))
    return Math.min(hi, Math.max(lo, n))
  }
  toJSON() {
    return { type: 'BurstCount', a: this.a, b: this.b }
  }
  clone() {
    return new BurstCountGen(this.a, this.b)
  }
}

function hexToVec3(hex: string, alpha = 1): THREE.Vector4 {
  // Unity 的粒子顶点色是 8bit 直接进 shader 当线性系数用（不做 sRGB→linear），
  // 所以这里也必须按原始字节取，不能让 THREE.Color 走色彩管理转换 ——
  // 一旦转换，火焰的 (0.71,0.12,0.004) 会变成 (0.46,0.014,~0)，
  // 红绿比从 6:1 拉到 33:1，加色叠多少层都出不来 Unity 那种黄绿。
  const h = String(hex || '#ffffff').replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, 'f').slice(0, 6)
  const r = parseInt(full.slice(0, 2), 16) / 255
  const g = parseInt(full.slice(2, 4), 16) / 255
  const b = parseInt(full.slice(4, 6), 16) / 255
  return new THREE.Vector4(
    Number.isFinite(r) ? r : 1,
    Number.isFinite(g) ? g : 1,
    Number.isFinite(b) ? b : 1,
    alpha
  )
}

/**
 * startColor 端值清洗：api min 端常带未初始化垃圾值（如 -1.348e24 / 1.240e36）。
 * 通道非有限或越界（RGB [0,4]、alpha [0,1]）时回退 max 端同通道，不让垃圾值进 lerp。
 */
function sanitizeStartColor(raw: any, fallback: THREE.Vector4): THREE.Vector4 {
  const out = fallback.clone()
  if (Array.isArray(raw)) {
    for (let i = 0; i < 4; i++) {
      const v = Number(raw[i])
      const ok = i === 3
        ? Number.isFinite(v) && v >= 0 && v <= 1
        : Number.isFinite(v) && v >= 0 && v <= 4
      if (ok) out.setComponent(i, v)
    }
  }
  return out
}

/** Unity MinMaxGradient 原始渐变（rich colorKeys/alphaKeys 或 compact c/a）→ quarks Gradient。 */
function gradientFromRaw(raw: any): Q.Gradient | null {
  if (!raw) return null
  let ck: any[] | null = null
  let ak: any[] | null = null
  if (Array.isArray(raw.colorKeys)) {
    ck = raw.colorKeys
    ak = raw.alphaKeys || []
  } else if (Array.isArray(raw.c) || Array.isArray(raw.a)) {
    const cLen = Array.isArray(raw.c) ? raw.c.length : 0
    ck = (raw.c || []).map((k: any[], i: number) => ({
      t: Number(k[3] ?? (cLen > 1 ? i / (cLen - 1) : 0)),
      r: Number(k[0]) || 0, g: Number(k[1]) || 0, b: Number(k[2]) || 0, a: 1
    }))
    ak = (raw.a || []).map((k: any[]) => ({ t: Number(k[1]) || 0, a: Number(k[0]) ?? 1 }))
  }
  if (!ck && !ak) return null
  const color = (ck || []).map((k: any) => [
    new THREE.Vector3(Number(k.r) || 0, Number(k.g) || 0, Number(k.b) || 0),
    Number(k.t) || 0
  ]) as [THREE.Vector3, number][]
  const alpha = (ak || []).map((k: any) => [Number(k.a) ?? 1, Number(k.t) || 0]) as [number, number][]
  if (!alpha.length) alpha.push([1, 0], [1, 1])
  return new Q.Gradient(color as any, alpha as any)
}

/**
 * startColor TwoColors（mode 2 / 4）：单随机标量整体 lerp RGBA。随机槽在 startGen 压进
 * particle.memory（与 BurstCountGen 同范式），粒子生命期内固定，不随帧重取；流由系统
 * 分流 RNG 绑定，restart 由 system.restart 包层 resetStream 复位。
 * 注：Unity TwoColors 为单个随机系数整体插值 RGBA（非逐通道独立）；逐通道独立语义
 * 未在本机 Unity 源码复核，按单 scalar 实现并留痕。
 */
class StartColorRandomOnce {
  readonly type = 'function'
  private idx = -1
  constructor(private min: THREE.Vector4, private max: THREE.Vector4) {}
  startGen(memory: any): void {
    this.idx = memory.length
    memory.push(rnd())
  }
  genColor(memory: any, color: any): any {
    if (this.idx === -1) this.startGen(memory)
    const r = memory[this.idx] ?? 0
    color.set(
      this.min.x + (this.max.x - this.min.x) * r,
      this.min.y + (this.max.y - this.min.y) * r,
      this.min.z + (this.max.z - this.min.z) * r,
      this.min.w + (this.max.w - this.min.w) * r
    )
    return color
  }
  toJSON(): any { return { type: 'StartColorRandomOnce' } }
  clone(): StartColorRandomOnce { return new StartColorRandomOnce(this.min.clone(), this.max.clone()) }
}

/**
 * startColor RandomColor（Unity MinMaxGradient.mode 4）：**逐通道独立**在 [min,max] 取随机值。
 * Unity 的 mode 2 TwoColors 是单 scalar 整体 lerp RGBA，mode 4 RandomColor 则是四个通道
 * 各自 Random.Range，二者不可混用（旧实现把 mode 4 也走单 scalar，颜色散布被锁在一条线上）。
 * 每个通道的随机槽在 startGen 压进 particle.memory，生命期内固定，restart 由分流 RNG 复位。
 */
class StartColorPerChannelRandom {
  readonly type = 'function'
  private idx = -1
  constructor(private min: THREE.Vector4, private max: THREE.Vector4) {}
  startGen(memory: any): void {
    this.idx = memory.length
    for (let i = 0; i < 4; i++) memory.push(rnd())
  }
  genColor(memory: any, color: any): any {
    if (this.idx === -1) this.startGen(memory)
    color.set(
      this.min.x + (this.max.x - this.min.x) * (memory[this.idx] ?? 0),
      this.min.y + (this.max.y - this.min.y) * (memory[this.idx + 1] ?? 0),
      this.min.z + (this.max.z - this.min.z) * (memory[this.idx + 2] ?? 0),
      this.min.w + (this.max.w - this.min.w) * (memory[this.idx + 3] ?? 0)
    )
    return color
  }
  toJSON(): any { return { type: 'StartColorPerChannelRandom' } }
  clone(): StartColorPerChannelRandom { return new StartColorPerChannelRandom(this.min.clone(), this.max.clone()) }
}

/** startColor Gradient（mode 1）：每粒子随机取一个生命时间 t，槽位压进 memory，生命期内固定。 */
class StartColorGradientOnce {
  readonly type = 'function'
  private idx = -1
  constructor(private g: Q.Gradient) {}
  startGen(memory: any): void {
    this.idx = memory.length
    memory.push(rnd())
  }
  genColor(memory: any, color: any): any {
    if (this.idx === -1) this.startGen(memory)
    this.g.genColor(memory, color, memory[this.idx] ?? 0)
    return color
  }
  toJSON(): any { return { type: 'StartColorGradientOnce' } }
  clone(): StartColorGradientOnce { return new StartColorGradientOnce(this.g.clone() as Q.Gradient) }
}

/** startColor TwoGradients（mode 3）：每粒子随机选一条渐变（槽位 0），再随机取样 t（槽位 1），生命期内固定。 */
class StartColorTwoGradientOnce {
  readonly type = 'function'
  private iPick = -1
  private iT = -1
  constructor(private g1: Q.Gradient, private g2: Q.Gradient) {}
  startGen(memory: any): void {
    this.iPick = memory.length
    memory.push(rnd())
    this.iT = memory.length
    memory.push(rnd())
  }
  genColor(memory: any, color: any): any {
    if (this.iPick === -1) this.startGen(memory)
    const pick = memory[this.iPick] ?? 0
    const tt = memory[this.iT] ?? 0
    ;(pick < 0.5 ? this.g1 : this.g2).genColor(memory, color, tt)
    return color
  }
  toJSON(): any { return { type: 'StartColorTwoGradientOnce' } }
  clone(): StartColorTwoGradientOnce {
    return new StartColorTwoGradientOnce(this.g1.clone() as Q.Gradient, this.g2.clone() as Q.Gradient)
  }
}

/**
 * startColor MinMaxGradient 生成器装配：
 *  mode 0 Color → ConstantColor(max 端)；
 *  mode 2 TwoColors → 单 scalar 整体 lerp（memory 槽）；
 *  mode 4 RandomColor → 逐通道独立随机（4 个 memory 槽，见 StartColorPerChannelRandom）；
 *  mode 1 Gradient → 随机 t 取样渐变（memory 槽）；
 *  mode 3 TwoGradients → 随机选渐变 + 随机 t（两个 memory 槽）。
 */
function startColorGen(doc: AnyDoc): any {
  const sc = (doc as any).startColor
  const fallback = new THREE.Vector4(1, 1, 1, 1)
  const max = sanitizeStartColor(sc?.max, fallback)
  const mode = Number(sc?.mode) || 0
  if (mode === 1 || mode === 3) {
    const gMax = gradientFromRaw(sc?.gradientMax || sc?.grad || sc?.gradient)
    if (mode === 3) {
      const gMin = gradientFromRaw(sc?.gradientMin) || gMax
      if (gMin && gMax) return new StartColorTwoGradientOnce(gMin, gMax)
    } else if (gMax) {
      return new StartColorGradientOnce(gMax)
    }
    return new Q.ConstantColor(max as any)
  }
  if (mode === 4) {
    // RandomColor 与 TwoColors 的散布律不同：逐通道独立，不能压成同一条 lerp 线。
    const min = sanitizeStartColor(sc?.min, max)
    return new StartColorPerChannelRandom(min, max)
  }
  if (mode === 2) {
    const min = sanitizeStartColor(sc?.min, max)
    return new StartColorRandomOnce(min, max)
  }
  return new Q.ConstantColor(max as any)
}

function gradientOf(doc: AnyDoc): Q.Gradient {
  // 优先 api 直拷的 colorLife：c = [r,g,b,t] 色键（本预设 RGB 恒白），a = [alpha,t] 键；
  // legacy doc.gradient.stops 是导出端按 startColor 上色的兜底，直接用会把 colorOL 当
  // startColor 再乘一遍，RGB 被平方（#2/#10 实测 RGB ≈ startColor²）。
  const cl = (doc as any).colorLife
  if (cl && Array.isArray(cl.c) && cl.c.length) {
    // c = [r,g,b,t]（k[3] 是色键生命时间，探针/烘焙脚本 unity-bake-color.mjs:59 实读）；
    // 时间取 k[3]，缺失/越界才按键位均分兜底；a = [alpha,t]。
    const color = cl.c
      .map((k: any[], i: number) => {
        const tRaw = Number(k[3])
        const t = Number.isFinite(tRaw) && tRaw >= 0 && tRaw <= 1
          ? tRaw
          : cl.c.length === 1 ? 0 : i / (cl.c.length - 1)
        return [
          new THREE.Vector3(Number(k[0]) || 0, Number(k[1]) || 0, Number(k[2]) || 0),
          t
        ] as [THREE.Vector3, number]
      })
      .sort((p, q) => p[1] - q[1])
    const alpha = (Array.isArray(cl.a) && cl.a.length
      ? cl.a
      : [[1, 0], [1, 1]]
    )
      .map((k: any[], i: number) => [Number(k[0]) ?? 1, Number(k[1] != null ? k[1] : i / (cl.a.length - 1))] as [number, number])
      .sort((p, q) => p[1] - q[1])
    return new Q.Gradient(color as any, alpha as any)
  }
  const stops = (doc?.gradient?.stops || []) as { t: number; color?: string; a?: number; k?: number }[]
  const list = stops.length
    ? stops.slice().sort((a, b) => a.t - b.t)
    : [{ t: 0, color: '#ffffff', a: 1 }, { t: 1, color: '#ffffff', a: 0 }]
  // 层亮度：quarks 路径根本没有读 doc.brightness（只有自研粒子后端用），
  // 于是所有"调亮度"的 patch 在这条路上完全无效。这里把它折进色带（允许 >1 的 HDR 值）。
  const bright = Math.max(0.01, Number((doc as any).brightness) || 1)
  const color: Array<[THREE.Vector3, number]> = list.map((s) => {
    const v = hexToVec3(s.color || '#ffffff')
    // k 是 Unity 三色带的 HDR 峰值（火焰白点 8×红）：加色叠加后由 8bit 帧缓冲截断成黄绿，
    // 这里必须把峰值乘回去，否则只剩一个压暗的纯红
    const k = Math.max(1, Number(s.k) || 1) * bright
    return [new THREE.Vector3(v.x * k, v.y * k, v.z * k), s.t] as [THREE.Vector3, number]
  })
  const alpha: Array<[number, number]> = list.map((s) => [s.a === undefined ? 1 : s.a, s.t] as [number, number])
  return new Q.Gradient(color as any, alpha)
}

const DEG = Math.PI / 180

/**
 * 把 vendor emitter 包一层，在 initialize 之后做后置处理（朝向/对齐覆盖等）。
 * 坐标系口径以探针实测为准（docs/unity-probe/shape-semantics.json，Unity 2022.3.62）：
 * Unity 默认形状都在本地 XY 平面、法线 +Z；Hemisphere 占 +Z 半空间；Edge 沿本地 X。
 * 与 vendor quarks 的轴向一致，不需要平面翻转。
 */
function wrapEmitter(base: any, map?: (p: any) => void): any {
  return {
    type: base.type,
    initialize(p: any, state: any) {
      base.initialize(p, state)
      map?.(p)
    },
    update(system: any, delta: number) {
      if (typeof base.update === 'function') base.update(system, delta)
    },
    toJSON() {
      return base.toJSON()
    },
    clone() {
      return wrapEmitter(base.clone(), map)
    }
  }
}

/**
 * Unity SingleSidedEdge（边）：一条沿本地 X 的线段。
 * 探针 3b.1 分离实验（radius/length 独立变化）：全长恒等于 2·radius，`length` 字段对边长零贡献；
 * 故这里只按 radius 定全长，不消费 `emission.length`。粒子沿本地 +Y 发射。
 */
class EdgeEmitter {
  type = 'singleSidedEdge'
  constructor(public length: number) {}
  initialize(p: any) {
    p.position.set((rnd() - 0.5) * this.length, 0, 0)
    p.velocity.set(0, 1, 0).multiplyScalar(p.startSpeed)
  }
  update() {}
  toJSON() {
    return { type: this.type, length: this.length }
  }
  clone() {
    return new EdgeEmitter(this.length)
  }
}

/**
 * Unity Rectangle（贴片）：XY 平面面填充，x/y 在半长内均匀分布。
 * 探针 3b.3：尺寸与 radius 无关，全尺寸 = shape.scale，半长 = scale/2，z=0 贴片；
 * 不使用 vendor RectangleEmitter（其 initialize 沿周长撒点）。速度沿本地 +Z。
 */
class FilledRectangleEmitter {
  type = 'rectangle'
  constructor(public width: number, public height: number) {}
  initialize(p: any) {
    p.position.set((rnd() - 0.5) * this.width, (rnd() - 0.5) * this.height, 0)
    p.velocity.set(0, 0, 1).multiplyScalar(p.startSpeed)
  }
  update() {}
  toJSON() {
    return { type: this.type, width: this.width, height: this.height }
  }
  clone() {
    return new FilledRectangleEmitter(this.width, this.height)
  }
}

/** Unity Box：中心在原点的长方体，完整尺寸来自 shape.scale（回退 legacy size）；thickness 1 体积 / 0 表面 */
class BoxEmitter {
  type = 'box'
  constructor(public size: [number, number, number], public thickness: number) {}
  initialize(p: any) {
    const t = Math.min(1, Math.max(0, this.thickness))
    const r = t >= 0.999 ? 1 : THREE.MathUtils.lerp(1 - t, 1, rnd())
    p.position.set(
      (rnd() - 0.5) * this.size[0] * r,
      (rnd() - 0.5) * this.size[1] * r,
      (rnd() - 0.5) * this.size[2] * r
    )
    // Unity Box 粒子沿发射器 +Z 前进
    p.velocity.set(0, 0, 1).multiplyScalar(p.startSpeed)
  }
  update() {}
  toJSON() {
    return { type: this.type, size: this.size, thickness: this.thickness }
  }
  clone() {
    return new BoxEmitter([...this.size] as [number, number, number], this.thickness)
  }
}

function emitterOf(doc: AnyDoc): any {
  const e = doc.emission || {}
  // Unity ShapeModule 关闭时（modules.shape=false），所有粒子从发射器原点单点发出，
  // 残留的 cone/sphere 半径/角度是序列化遗留值，不得再建形状发射器。
  const shapeEnabled = (doc.modules?.shape ?? true) !== false
  if (!shapeEnabled) return new Q.PointEmitter()
  const radius = Math.max(0.0001, Number(e.radius) || 0.1)
  // Unity ShapeModule.angle 是全顶角 θ（度）；vendor ConeEmitter.angle 是最大速度半角 β（弧度）。
  // 探针 3b.2 实测三组（θ=30/45/60）最大半角 16.10/26.56/40.89°，满足 tan(β) = 0.5·tan(θ)。
  // θ 逼近 90° 时 tan 发散，clamp 到 <90°。
  const thetaDeg = Math.min(Number(e.coneAngle) || 25, 89.9)
  const angle = Math.atan(0.5 * Math.tan(thetaDeg * DEG))
  // Unity 的 radiusThickness：1 = 填满体积，0 = 只在表面。quarks 的 thickness 同一语义。
  // 之前只看 surface 布尔（true → 0.15 壳），火焰 radiusThickness=1 也被当成壳，粒子全跑到球面上成了空心环。
  const thick =
    typeof e.radiusThickness === 'number' ? Math.min(1, Math.max(0, e.radiusThickness)) : e.surface ? 0.15 : 1
  // Unity Shape.arc（角度制 0..360）：arc 扇区之外不出粒子。探针把它写在 spread 字段，arc 为别名回退。
  const arcDeg = Number(e.arc ?? e.spread ?? 360)
  const arc = THREE.MathUtils.clamp(arcDeg, 0, 360) * DEG
  const scale = Array.isArray(e.shapeScale) ? e.shapeScale : [1, 1, 1]
  const legacy = Array.isArray(e.size) ? e.size : [1, 1, 1]
  // Unity Arc Mode：0 Random / 1 Loop / 2 Ping-Pong / 3 BurstSpread。
  // vendor EmitterMode 枚举值恰好对齐（Random=0 / Loop=1 / PingPong=2 / Burst=3），
  // 直接把 arcMode 当 enum value 用即可；arcMode=3 走 Burst（burstParticleIndex 线性分布），
  // 之前数组 [0,1,2][3] 越界回退 Random，导致全库 BurstSpread 层发射点错误。
  const arcMode = Number(e.arcMode) || 0
  const emitterMode = arcMode <= 3 ? (arcMode as Q.EmitterMode) : Q.EmitterMode.Random

  switch (String(e.shape || 'sphere')) {
    case 'cone':
      // Unity Cone：apex 在原点，底面圆盘在 XY 平面（z=0，探针 halfExtent z=0、x/y≈radius），沿本地 +Z 张开；
      // 传入 vendor 的 angle 已是换算后的速度半角 β（见上），arc 限制方位角扇区。
      return new Q.ConeEmitter({ radius, angle, arc, thickness: thick, mode: emitterMode })
    case 'hemisphere':
      // 探针实测：Unity Hemisphere 占 +Z 半空间（z≥0），与 vendor 默认朝向一致。
      return new Q.HemisphereEmitter({ radius, arc, thickness: thick, mode: emitterMode })
    case 'circle':
      // 探针实测：Circle 撒点在 XY 平面（z=0），法线 +Z。
      return new Q.CircleEmitter({ radius, arc, thickness: thick, mode: emitterMode })
    case 'ring': {
      // Unity Donut：环面半径 radius，环管半径 donutRadius（探针 3b.4 已导出，本预设 0.2）；字段缺失时兜底 0.2·radius。
      const donutRadius = Number(e.donutRadius) > 0 ? Number(e.donutRadius) : radius * 0.2
      return new Q.DonutEmitter({ radius, arc, thickness: thick, donutRadius, mode: emitterMode })
    }
    case 'singleSidedEdge': {
      // 探针 3b.1：全长 = 2·radius；不消费 emission.length。
      return new EdgeEmitter(2 * radius)
    }
    case 'rectangle': {
      // 探针 3b.3：全尺寸 = shape.scale 的 X/Y（半长 = scale/2），面填充，与 radius 无关。
      const w = Math.max(0.0001, Number(scale[0]) || legacy[0] || 1)
      const h = Math.max(0.0001, Number(scale[1]) || legacy[1] || 1)
      return new FilledRectangleEmitter(w, h)
    }
    case 'box': {
      const sx = Math.max(0.0001, Number(scale[0]) || legacy[0] || radius * 2)
      const sy = Math.max(0.0001, Number(scale[1]) || legacy[1] || radius * 2)
      const sz = Math.max(0.0001, Number(scale[2]) || legacy[2] || radius * 2)
      return new BoxEmitter([sx, sy, sz], thick)
    }
    default:
      return new Q.SphereEmitter({ radius, arc, thickness: thick })
  }
}

/**
 * Unity 的 Shape 除了半径还有 shape.scale（椭球/扁平盘）：
 * 火焰普遍是 scale=(1, 0.1, 1) 的贴地盘，quarks 的 SphereEmitter 只有球半径，
 * 不压扁的话粒子会飞到整个屏幕高度，既散又暗（Unity 里它们是叠在一层上的）。
 * Box/Rectangle 的 shape.scale 本身就是完整尺寸（见 emitterOf），这里不再二次压扁。
 */
function flattenShape(base: any, doc: AnyDoc) {
  const shape = String(doc.emission?.shape || '')
  if (shape === 'box' || shape === 'rectangle') return base
  const sc = doc.emission?.shapeScale
  if (!Array.isArray(sc)) return base
  const sx = Math.abs(Number(sc[0]) || 1)
  const sy = Math.abs(Number(sc[1]) || 1)
  const sz = Math.abs(Number(sc[2]) || 1)
  if (Math.abs(sx - 1) < 1e-3 && Math.abs(sy - 1) < 1e-3 && Math.abs(sz - 1) < 1e-3) return base
  const wrapped = {
    type: base.type,
    initialize(p: any, state: any) {
      base.initialize(p, state)
      p.position.x *= sx
      p.position.y *= sy
      p.position.z *= sz
      p.velocity.x *= sx
      p.velocity.y *= sy
      p.velocity.z *= sz
    },
    update(system: any, delta: number) {
      if (typeof base.update === 'function') base.update(system, delta)
    }
  }
  return wrapped
}

/**
 * Unity ShapeModule 位姿变换：scale(shape.scale) → rotation(欧拉角, 度) → translate(position)。
 * scale 由 flattenShape 在内层先做完；这里对出生位置与初速方向先套旋转，再叠加平移。
 * 出处：Unity Manual Shape module → Position / Rotation / Scale（TRS：T·R·S，先缩放再旋转后平移）。
 */
function poseEmitter(base: any, doc: AnyDoc): any {
  const e = doc.emission || {}
  const pos = Array.isArray(e.shapePosition) ? e.shapePosition : [0, 0, 0]
  const rot = Array.isArray(e.shapeRotation) ? e.shapeRotation : [0, 0, 0]
  const hasPos = pos.some((v) => Math.abs(Number(v) || 0) > 1e-6)
  const hasRot = rot.some((v) => Math.abs(Number(v) || 0) > 1e-6)
  if (!hasPos && !hasRot) return base
  // r67 · P0-2 手性：shape 是发射器内部的形状 offset，绕 X/Z 旋转和 X 偏移需要镜像。
  // 注意 shape 的旋转是发射器本地坐标下的 —— 与物体 transform.rotation 同一口径：
  const euler = new THREE.Euler(
    (Number(rot[0]) || 0) * DEG * HAND_X,   // 绕 X 轴 → 翻转
    (Number(rot[1]) || 0) * DEG,             // 绕 Y 轴 → 不翻
    (Number(rot[2]) || 0) * DEG * HAND_X,   // 绕 Z 轴 → 翻转
    'XYZ'
  )
  const q = new THREE.Quaternion().setFromEuler(euler)
  // r67 · P0-2 手性：shape.position.x 镜像
  const posV = new THREE.Vector3((Number(pos[0]) || 0) * HAND_X, Number(pos[1]) || 0, Number(pos[2]) || 0)
  const v = new THREE.Vector3()
  return wrapEmitter(base, (p: any) => {
    v.copy(p.position).applyQuaternion(q)
    p.position.copy(v).add(posV)
    v.copy(p.velocity).applyQuaternion(q)
    p.velocity.copy(v)
  })
}

/**
 * Unity ParticleSystemRenderer RenderAlignment（C# 枚举 ParticleSystemRenderSpace）：
 * View=0 / World=1 / Local=2 / Facing=3 / Velocity=4。
 * Mesh 模式下粒子朝向由每颗粒子的 rotation 四元数决定：
 *  - View(0)：网格每帧对齐相机（相机空间公告板，Unity Mesh 默认）；
 *  - Facing(3)：朝速度方向，无速度时退化为朝相机；
 *  - Velocity(4)：朝速度方向，无速度时单位四元数；
 *  - Local(2) / World(1)：保留 startRotation 生成的本地/世界姿态，不清成单位四元数。
 */
const ALIGN_VIEW = 0
const ALIGN_WORLD = 1
const ALIGN_LOCAL = 2
const ALIGN_FACING = 3
const ALIGN_VELOCITY = 4

/** 拖尾逐点曲线 LUT 采样数：33 点足够描述 2–3 关键帧的缓入缓出，内存可忽略。 */
const TRAIL_SHAPE_LUT_N = 33

const alignM1 = new Q.Matrix4()
const alignTemp = new Q.Quaternion()
const alignUp = new Q.Vector3(0, 1, 0)
const alignZero = new Q.Vector3(0, 0, 0)
// r69 · P2-3 Unity mesh align=Velocity：Unity ParticleSystem 把 mesh local +Z 对齐 velocity 方向。
// three.lookAt 把 camera default forward(-Z) 对齐 target，导致 180° 反。
// 共享这个临时向量避免每帧 GC。
const alignVelNeg = new Q.Vector3()
/** 粒子对象上缓存的 startRotation 原始四元数（避开 quarks 内部字段名） */
const ROLL_KEY = '__unityStartRoll'

/**
 * 按 RenderAlignment 计算单颗粒子的旋转四元数（初始化与逐帧 behavior 共用）。
 *  - Local(2)/World(1)：保留 startRotation 生成的姿态（Local 相对发射器、World 世界轴），不覆盖；
 *  - View(0)：相机四元数复合 start roll（`camQ * roll`），保留绕视线轴的翻滚；
 *  - Facing(3)/Velocity(4)：朝速度方向后再复合 start roll；无速度时退相机/roll。
 * @param capture 仅发射器 initialize 调用为 true，缓存本粒子的 startRotation 原始姿态；
 *                逐帧 behavior 调用为 false，沿用缓存，避免每帧把 roll 冲掉。
 */
function applyAlignRotation(p: any, align: number, camQ: THREE.Quaternion | null, capture = false): void {
  const rot: any = p?.rotation
  // 鸭子类型判定：vendor 与桥接层可能经由不同模块实例拿到同一个 math.Quaternion，
  // 用 instanceof 会因类身份不一致而误判返回，改为检查四元数方法是否存在。
  if (!rot || typeof rot.multiplyQuaternions !== 'function' || typeof rot.clone !== 'function') return
  let roll: any = p[ROLL_KEY]
  if (capture || !(roll && typeof roll.multiplyQuaternions === 'function')) {
    roll = p[ROLL_KEY] = rot.clone()
  }
  if (align === ALIGN_LOCAL || align === ALIGN_WORLD) {
    // 不覆盖：startRotation 生成的本地/世界姿态直接保留。
    return
  }
  if (align === ALIGN_VIEW) {
    if (camQ) p.rotation.multiplyQuaternions(camQ, roll)
    else p.rotation.copy(roll)
    return
  }
  const moving = p.velocity.lengthSq() > 1e-8
  // r69 · P2-3：Unity mesh forward=+Z，three.lookAt forward=-Z，统一用 -velocity 修正 180° 轴差。
  if (align === ALIGN_FACING) {
    if (moving) {
      alignVelNeg.copy(p.velocity).negate()
      alignM1.lookAt(alignZero, alignVelNeg, alignUp)
      alignTemp.setFromRotationMatrix(alignM1)
      p.rotation.multiplyQuaternions(alignTemp, roll)
    } else if (camQ) {
      p.rotation.multiplyQuaternions(camQ, roll)
    } else {
      p.rotation.copy(roll)
    }
    return
  }
  if (align === ALIGN_VELOCITY) {
    if (moving) {
      alignVelNeg.copy(p.velocity).negate()
      alignM1.lookAt(alignZero, alignVelNeg, alignUp)
      alignTemp.setFromRotationMatrix(alignM1)
      p.rotation.multiplyQuaternions(alignTemp, roll)
    } else {
      p.rotation.copy(roll)
    }
  }
}

const alignVelDir = new Q.Vector3()
/**
 * r43 缺口 25：Mesh + RenderAlignment=Velocity(4) 的专用逐帧姿态。
 * Unity 把网格的原生「长度轴」（Mesh.bounds 最大轴；SM_Rock_08 是 +Y，
 * boundsSize=[0.6408,2.3521,0.5699]）对齐到粒子速度方向，速度水平时石块躺平，
 * 从 cam46 看是水平细亮带（Unity idx11 bboxW .445 / H .059）。通用 applyAlignRotation
 * 的 Velocity 分支用 Matrix4.lookAt（-Z 朝速度、+Y 保持 world up），长轴仍竖直，
 * 不能表达这个语义。只用于 Mesh+Velocity；无速度时保留 startRotation，不猜方向、不造系数。
 */
function applyMeshVelocityAlign(p: any): void {
  const rot: any = p?.rotation
  if (!rot || typeof rot.multiplyQuaternions !== 'function' || typeof rot.clone !== 'function') return
  let roll: any = p[ROLL_KEY]
  if (!(roll && typeof roll.multiplyQuaternions === 'function')) roll = p[ROLL_KEY] = rot.clone()
  const v = p?.velocity
  if (!v || typeof v.lengthSq !== 'function' || v.lengthSq() <= 1e-8) { rot.copy(roll); return }
  alignVelDir.copy(v).normalize()
  alignTemp.setFromUnitVectors(alignUp, alignVelDir)
  rot.multiplyQuaternions(alignTemp, roll)
}

function alignEmitter(base: any, align: number, camQ: (() => THREE.Quaternion | null) | null): any {
  if (align !== ALIGN_LOCAL && align !== ALIGN_WORLD && align !== ALIGN_VIEW && align !== ALIGN_FACING && align !== ALIGN_VELOCITY) return base
  return wrapEmitter(base, (p: any) => {
    // View/Facing billboard 下，vendor 形状发射器（Sphere 等）会把粒子摆成「朝外」朝向，
    // 这不是 Unity 的 roll；先归零再缓存 startRotation 姿态，避免形状朝向被复合进 billboard。
    if ((align === ALIGN_VIEW || align === ALIGN_FACING) && p.rotation && typeof p.rotation.identity === 'function') {
      p.rotation.identity()
    }
    applyAlignRotation(p, align, camQ ? camQ() : null, true)
  })
}

/**
 * 网格原生包围盒最大轴尺寸（世界单位）。几何已被 parseMeshBuffer 归一到 1 单位，
 * 实例缩放 = meshBounds 最大轴 × 粒子 size；字段缺失时按 1 渲染，不猜 0.01 等系数。
 */
function meshBoundsMaxAxis(r: AnyDoc['render']): number {
  const b = (r as any)?.meshBounds
  const w = b ? (b.worldSize || b.size) : undefined
  if (!Array.isArray(w)) return 1
  const m = Math.max(...w.map((v) => Number(v) || 0))
  return m > 1e-6 ? m : 1
}

/**
 * 网格几何克隆并缓存：
 *  - uniform = meshBounds 最大轴（世界单位）；不再有 legacy 手工 meshScale 倍率；
 *  - lengthScale = Unity ParticleSystemRenderer.lengthScale，沿本地长度轴（Z）拉伸；
 *  - pivot = Unity m_Pivot，按归一化网格中心偏移（几何已被 parseMeshBuffer 归一到 1 单位）。
 */
const meshGeoCache = new Map<string, THREE.BufferGeometry>()
function transformedMesh(
  geo: THREE.BufferGeometry,
  uniform: number,
  lengthScale: number,
  pivot?: number[],
  boundsSize?: number[] | null
): THREE.BufferGeometry {
  // Unity ParticleSystemRenderer.lengthScale 负值语义 = 沿长度轴镜像 + 按 |ls| 拉伸；
  // 不能把负号压成 1（旧实现 >0?ls:1 把 -1 落成 1，方向镜像丢失）。0/缺省回退 1。
  const lsRaw = Number(lengthScale)
  const ls = Number.isFinite(lsRaw) && lsRaw !== 0 ? lsRaw : 1
  const pv = Array.isArray(pivot) && pivot.length === 3 ? pivot : [0, 0, 0]
  const bKey = Array.isArray(boundsSize) ? boundsSize.join(',') : ''
  const key = `${geo.uuid}|${uniform}|${ls}|${pv.join(',')}|${bKey}`
  const hit = meshGeoCache.get(key)
  if (hit) return hit
  // 先把 bin 的本地薄轴对齐到 Unity meshBounds 薄轴（圆盘坐标系置换修正），
  // 再做缩放/pivot；不含 shapeRotation（发射形状姿态走 emitter）。
  const aligned = alignMeshAxis(geo, boundsSize)
  const clone = aligned.clone()
  if (pv[0] || pv[1] || pv[2]) clone.translate(pv[0] - 0.5, pv[1] - 0.5, pv[2] - 0.5)
  clone.scale(uniform, uniform, uniform * ls)
  if (!clone.attributes.normal) clone.computeVertexNormals()
  meshGeoCache.set(key, clone)
  return clone
}

const boundsGeoCache = new Map<string, THREE.BufferGeometry>()

/**
 * r53 / P1-5：用 Unity 运行时 meshBounds（探针导出的真值，含 size / min / max）
 * 直接对齐网格几何，绕开 transformedMesh 里会重复计数的三处变换：
 *   1. uniform = meshBoundsMaxAxis 的标量缩放（应逐轴按 size/span，且这里恰好相等）；
 *   2. lengthScale 沿 Z 拉伸 —— Unity Renderer.lengthScale 只对 RenderMode=Stretch 生效，
 *      原生 Mesh 层的网格姿态已由 emitter/rotation 决定，再拉一次会把线圈拉成飘带；
 *   3. (pivot - 0.5) 三轴归一化平移 —— meshBounds 记录的已经是「含 pivot 锚点」的
 *      运行时包围盒，再平移一次等于重复计数（idx12 因此被沿 X 推走 -1.3657）。
 * 输出几何的 boundingBox.min/max 与 Unity meshBounds.min/max 逐项吻合；不注入任何
 * 拟合系数，全部数值来自 api dump 的 meshBounds 真值。
 */
function alignedToUnityBounds(
  geo: THREE.BufferGeometry,
  bounds: { size?: number[] | null; worldSize?: number[] | null; min?: number[] | null } | null | undefined
): THREE.BufferGeometry | null {
  if (!bounds) return null
  const size = Array.isArray(bounds.size) ? bounds.size.map(Number)
    : Array.isArray(bounds.worldSize) ? bounds.worldSize.map(Number) : null
  const min = Array.isArray(bounds.min) ? bounds.min.map(Number) : null
  if (!size || !min || size.length < 3 || min.length < 3) return null
  if (!size.every((v) => Number.isFinite(v) && v > 1e-6)) return null
  if (!min.every((v) => Number.isFinite(v))) return null
  const key = `${geo.uuid}|${size.join(',')}|${min.join(',')}`
  const hit = boundsGeoCache.get(key)
  if (hit) return hit
  const aligned = alignMeshAxis(geo, size)
  const clone = aligned.clone()
  clone.computeBoundingBox()
  if (!clone.boundingBox) return null
  const span = clone.boundingBox.max.clone().sub(clone.boundingBox.min)
  if (span.x < 1e-6 || span.y < 1e-6 || span.z < 1e-6) return null
  clone.scale(size[0] / span.x, size[1] / span.y, size[2] / span.z)
  clone.computeBoundingBox()
  const b2 = clone.boundingBox!
  clone.translate(min[0] - b2.min.x, min[1] - b2.min.y, min[2] - b2.min.z)
  if (!clone.attributes.normal) clone.computeVertexNormals()
  clone.computeBoundingSphere()
  boundsGeoCache.set(key, clone)
  return clone
}

/**
 * Unity ParticleSystemRenderer.lengthScale 的取值口径：
 * 负值是「沿长度轴镜像 + 按 |ls| 拉伸」，不能压成 1；只有非有限值/0 才回退 1。
 * transformedMesh 与 StretchedBillBoard 的长轴倍率必须共用同一口径，否则同一字段
 * 在两个消费点得到不同结果（旧实现一个保负号、一个把负值落成 1）。
 */
function rendererLengthScale(doc: AnyDoc): number {
  const v = Number(doc.render?.lengthScale)
  return Number.isFinite(v) && v !== 0 ? v : 1
}

/**
 * 是否走需要 instancingGeometry 的 Mesh 渲染路径。engine 的网格异步就绪门控必须与
 * buildQuarksSystem 的渲染模式判定同源，否则被切成 Mesh 的 Local 对齐层会在网格加载
 * 完成前建好系统，之后永远用默认平面（符文环因此立成正圆）。
 */
export function shouldRenderAsMesh(doc: AnyDoc): boolean {
  const mode = renderModeOf(doc)
  if (mode === Q.RenderMode.Mesh) return true
  const align = Number(doc.render?.align ?? 0)
  const hasMesh = !!(doc.render?.meshAsset || doc.render?.meshGuid)
  // r42：无网格的 Local/World Billboard 层改走 HorizontalBillBoard（不是 Mesh），
  // 不需要等 FBX 异步加载，故这里仍判 false；engine 的 meshKey 门控不会误挂起这批层。
  return mode === Q.RenderMode.BillBoard && hasMesh && (align === ALIGN_LOCAL || align === ALIGN_WORLD)
}

function renderModeOf(doc: AnyDoc): any {
  const r = doc.render || {}
  const modeNum = Number(r.mode)
  // r43 缺口 22：api dump 的 RenderMode=Stretch(1) 被 converter 映射成字符串
  // 'billboard'（unityDocFromApi.ts:141-148），modeNum=NaN；spin.stretch 恒 0（:694）。
  // render.unityMode 是 api 原始数字（unityDocFromApi.ts:936）。size3D 层的 startSizeY
  // 是 Unity 的「长度轴」真值，只有 StretchedBillBoard 会按 size.y*lengthFactor 消费；
  // 落到 BillBoard 时 particle_vert 把 size.xy 当 quad 宽高，20.34 长的贴片被画成
  // 竖直大长条（holy idx4 8×20.34 → ours H/W 2.54，idx5 2.74×11.12 → 4.09，
  // 与 Unity solo 的小方块 W/H≈1 不符）。非 size3D 的 Stretch 层本轮不动，避免一次
  // 翻动全库 2826 层；`?legacySoftSize=1` 可整体回退。
  const unityStretch3D = !LEGACY_SOFT_SIZE && Number((r as any).unityMode) === 1 && !!doc.size3D
  // RenderMode 枚举：Billboard 0 / Stretch 1 / Horizontal 2 / Vertical 3 / Mesh 4 / None 5
  if (r.mode === 'mesh' || modeNum === 4) return Q.RenderMode.Mesh
  if (modeNum === 1 || unityStretch3D || Number(doc.spin?.stretch) > 0) return Q.RenderMode.StretchedBillBoard
  if (modeNum === 2 || (!LEGACY_NAMED_RENDER_MODE && r.mode === 'horizontal') || r.orient === 'flat') {
    return Q.RenderMode.HorizontalBillBoard
  }
  if (modeNum === 3 || (!LEGACY_NAMED_RENDER_MODE && r.mode === 'vertical') || r.orient === 'vertical') {
    return Q.RenderMode.VerticalBillBoard
  }
  return Q.RenderMode.BillBoard
}

/** Unity BlendMode 枚举 → three 混合因子 */
const BLEND_FACTOR: Record<number, THREE.BlendingDstFactor | THREE.BlendingSrcFactor> = {
  0: THREE.ZeroFactor,
  1: THREE.OneFactor,
  2: THREE.DstColorFactor,
  3: THREE.SrcColorFactor,
  4: THREE.OneMinusDstColorFactor,
  5: THREE.SrcAlphaFactor,
  6: THREE.OneMinusSrcColorFactor,
  7: THREE.DstAlphaFactor,
  8: THREE.OneMinusDstAlphaFactor,
  10: THREE.OneMinusSrcAlphaFactor
}

function blendingOf(doc: AnyDoc, material: THREE.MeshBasicMaterial) {
  const mat = doc.mat || {}
  const src = mat.blendSrc as number
  const dst = mat.blendDst as number
  if (typeof src === 'number' && typeof dst === 'number') {
    // r86 实测：这条 `(One, OneMinusSrcAlpha) → NormalBlending` 是对的，不要去"修正"成
    // 真 One 因子 —— `?blendOne=1` 强行改成 (One, OneMinusSrcAlpha) 后 idx18 单层整幅
    // 平均亮度从 (122,130,139) 冲到 (253,255,255)（几乎全白），比 Unity 的 (53,62,90)
    // 高 4~5 倍，形态完全崩掉。说明 Unity 侧虽然 `[MATPROP]` 记 `_SrcBlend=1`，
    // 片元输出必然是**预乘后**的颜色，等价于 SrcAlpha，现有映射与之等价。
    // 预设 JSON 里这一层记的是 (5,10)，与 MATPROP 的 1 不一致，但两者在本材质下同解。
    if (src === 1 && dst === 10 && BLEND_ONE) {
      material.blending = THREE.CustomBlending
      material.blendSrc = THREE.OneFactor
      material.blendDst = THREE.OneMinusSrcAlphaFactor
      material.blendEquation = THREE.AddEquation
      return
    }
    // 预设 JSON 里这一层记的是 (5,10)（SrcAlpha/OneMinusSrcAlpha），而 `[MATPROP]` 实读的
    // Unity 运行时是 `_SrcBlend=1`。A/B 时把 (5,10) 也按 One 语义试跑（r86 结论：过曝否决）。
    if (src === 5 && dst === 10 && BLEND_ONE) {
      material.blending = THREE.CustomBlending
      material.blendSrc = THREE.OneFactor
      material.blendDst = THREE.OneMinusSrcAlphaFactor
      material.blendEquation = THREE.AddEquation
      return
    }
    if (src === 1 && dst === 10) { material.blending = THREE.NormalBlending; return }
    if (src === 5 && dst === 10) { material.blending = THREE.NormalBlending; return }
    if (src === 1 && dst === 1) { material.blending = THREE.AdditiveBlending; return }
    // Unity 粒子最常用的「加色」组合：SrcAlpha ×1 + Dst ×1（srcRGB × srcAlpha + dst）。
    // 直通 alpha 贴图：α 只在混合时乘一次，片元不再预乘（之前 three AdditiveBlending +
    // 片元 PREMUL 把 α 乘成了 α²，亮部被压掉一档）。
    if (src === 5 && dst === 1) {
      material.blending = THREE.CustomBlending
      material.blendSrc = THREE.SrcAlphaFactor
      material.blendDst = THREE.OneFactor
      material.blendEquation = THREE.AddEquation
      material.userData.premulAdd = false
      return
    }
    if (src === 1 && dst === 2) { material.blending = THREE.MultiplyBlending; return }
    if (src === 0 && dst === 1) { material.blending = THREE.NoBlending; return }
  }
  const b = doc.render?.blend
  if (b === 'additive') {
    material.blending = THREE.CustomBlending
    material.blendSrc = THREE.SrcAlphaFactor
    material.blendDst = THREE.OneFactor
    material.blendEquation = THREE.AddEquation
    material.userData.premulAdd = false
  }
  else if (b === 'multiply') material.blending = THREE.MultiplyBlending
  else material.blending = THREE.NormalBlending
}

/** Unity 材质 → quarks 着色器参数（UberFXSG 的通道掩码/裁剪/Fresnel/整体强度） */
function uberfxOf(doc: AnyDoc, texelAlpha = false) {
  const m = doc.mat || {}
  const ch = Array.isArray(m.channel) ? m.channel : null
  // texelAlpha：主体贴图已经被换成 Unity 的 _mask（形状在 alpha 通道），
  // 这时 alpha 必须取贴图 A，不能按 _MainAlphaChannel 加权
  const aCh = texelAlpha ? [0, 0, 0, 1] : Array.isArray(m.alphaCh) ? m.alphaCh : null
  const clip = m.clip && m.clip.on ? Math.max(0.01, Number(m.clip.cutoff) || 0.5) : 0
  const fres = m.fresnel || null
  // 材质级强度：`_SoftFadeFactor` 是软粒子深度淡出距离，不是透明度上限。
  // 三色带（_WhiteColor/_MidColor/_LastColor，含 >1 的 HDR 值）由 HLSL `#if defined(_USERAMP)`
  // 门控，本预设 7 个材质运行时 shaderKeywords 均无 `_USERAMP`（MatProbe 实测，`_USERAMP=0`、
  // `_Desaturate=0`），色带在 Unity 侧休眠；我方片元也未接 ramp 管线。这里不再做任何「HDR 折返」
  // 除法——旧代码按白场亮度把 uAlpha 压成 1/lum，属于无真值支撑的暗化，且对本预设本就惰性。
  const alpha = 1
  return {
    alpha,
    clip,
    channel: ch,
    alphaCh: aCh,
    alphaOv: Array.isArray(m.alphaOv) ? m.alphaOv : null,
    // Unity _AlphaOverridePanning：AO 遮罩贴图 uv0 + time·panning 的滚动速度。
    // 只有 keyword 命中 _USEALPHAOVERRIDE 时 AO 分支才在 Unity shader 里生效，
    // 否则 AO 贴图不参与 alpha 合成、pan 也无意义（几何盾层 kwAO=false 但字段非零）。
    alphaOvPan:
      String(m.kw || '').includes('_USEALPHAOVERRIDE') && Array.isArray((m as any).alphaOvPan)
        ? (m as any).alphaOvPan
        : null,
    // _AlphaOverride 贴图槽 Tiling/Offset（uv0 * ST + OF）。同样只在 keyword 命中时消费。
    alphaOvST:
      String(m.kw || '').includes('_USEALPHAOVERRIDE') && Array.isArray((m as any).alphaOvST)
        ? (m as any).alphaOvST
        : null,
    alphaOvOff:
      String(m.kw || '').includes('_USEALPHAOVERRIDE') && Array.isArray((m as any).alphaOvOff)
        ? (m as any).alphaOvOff
        : null,
    // Unity 的 _DetailDisolveChannel / _Disolve_Fade_Range（噪声软阈值抠形）。
    // 导出端把 erosion 通道落在 distortChannel（与 _DetailDistortionChannel 同值），
    // 缺 dissolveCh 时回退它；范围缺省取 Unity 探针实测 [-0.25, 1]。
    dissolveCh: Array.isArray((m as any).dissolveCh)
      ? (m as any).dissolveCh
      : Array.isArray((m as any).distortChannel)
        ? (m as any).distortChannel
        : null,
    dissolveRange: Array.isArray((m as any).dissolveRange)
      ? (m as any).dissolveRange
      : [-0.25, 1],
    // Unity HLSL L914-953：_DetailMultiplyChannel / _DetailAdditiveChannel 作用于主体 RGB。
    // `_USERAMP` 命中时 Unity 用三色带结果整段替换该值（L954-958），而 ramp 管线尚未实现，
    // 这些材质不启用 detail 链（保持原行为），避免用未实现分支的中间值冒充真值。
    detailMul: Array.isArray((m as any).detailMul) ? (m as any).detailMul : null,
    detailAdd: Array.isArray((m as any).detailAdd) ? (m as any).detailAdd : null,
    // Unity HLSL L925：mulTerm = Saturation(noise × detailMul, 1 − _MultiplyNoiseDesaturation)。
    // API 导出的 mat 文件里有此字段（unity-api/*.json → mats[].f_MultiplyNoiseDesaturation）。
    // 值范围 0（恒等，不过去饱和）~ 1（完全去饱和成 luma 标量）。默认 0（未导出时保守假设）。
    detailMulDesat: Number((m as any).f_MultiplyNoiseDesaturation) || 0,
    detailColor: !String(m.kw || '').includes('_USERAMP'),
    // Unity HLSL L1050 的顶点级扰动通道掩码：DetailNoise × channel → quad 顶点偏移量。
    // 143 材质非默认（[0,1,0.5,0] 占一半），分布在 ~15 preset（waterdrill/necrorain 等）。
    vertexOffsetCh: Array.isArray((m as any).vertexOffsetCh) ? (m as any).vertexOffsetCh : null,
    // Unity HLSL L871-901 的 `_USERAMP` 三色带（Last → Mid → White）：
    //   S  = Saturation(主体贴图通道拾取, 1 - _Desaturate)
    //   t1 = clamp((S - mp) / (1 - mp), 0, 1)          → Lerp(Mid, White, t1)
    //   t0 = S · (t1 - mp1) / (1 - mp)                 → Lerp(Last, Mid, t0)
    //   C  = Lerp(A, B, S)                             （S 逐通道当 t）
    // C 整段替换主体 RGB（detail 链被 Unity 丢弃，见 detailColor）。
    rampOn: (m as any).rampOn === true,
    rampLast: Array.isArray((m as any).rampLast) ? (m as any).rampLast : null,
    rampMid: Array.isArray((m as any).rampMid) ? (m as any).rampMid : null,
    rampWhite: Array.isArray((m as any).rampWhite) ? (m as any).rampWhite : null,
    rampMidPos: typeof (m as any).rampMidPos === 'number' ? (m as any).rampMidPos : 0.5,
    rampMidPos1: typeof (m as any).rampMidPos1 === 'number' ? (m as any).rampMidPos1 : 0.5,
    desat: Number((m as any).desat) || 0,
    fresnelColor: 0xffffff,
    fresnelPower: fres ? Number(fres.power) || 1 : 1,
    fresnelScale: fres ? Number(fres.scale) || 1 : 0
  }
}

export interface QuarksBuildResult {
  system: any
  object: THREE.Object3D
  ticks: (dt: number) => void
  /** Unity RenderMode.None 且该层没有拖尾：只模拟、不进批次（渲染器一像素都不出）。 */
  noDraw?: boolean
}

/**
 * 把单个 Unity 粒子对象翻译成 quarks ParticleSystem。
 * 注意：quarks 的物体单位与 Unity 一致（1 单位 = 1 米），父级世界变换直接挂在 Object3D 上。
 */
export function buildQuarksSystem(doc: AnyDoc, texture: THREE.Texture | null, opts: { maxParticles?: number; alphaTexture?: THREE.Texture | null; texelAlpha?: boolean; distortTexture?: THREE.Texture | null; cameraQuaternion?: () => THREE.Quaternion | null; gammaSpace?: boolean } = {}): QuarksBuildResult {
  // 每个系统独立 RNG 流：key 优先取实例 id（同名校验：本 preset 有 23 组重名对象，
  // 仅用 name 会让整组实例共享一条流，构建/更新顺序交错即序列错位），其次 name/goPath。
  const streamKey = String(doc.id || doc.name || doc.goPath || 'system')
  setStream(streamKey)
  // Unity 软粒子真值（UberFXSG）：keyword 门控 + bias=f_SoftFadeFactor。
  // 转换器已把 kw（含 _USESOFTALPHA）与 softFade 导进 doc.mat，这里只读真值、不造系数。
  const softFade = Math.max(0, Number((doc.mat as any)?.softFade) || 0)
  const useSoftAlpha = String((doc.mat as any)?.kw || '').includes('_USESOFTALPHA')
  // r85 诊断（默认关）：`?softOff=1` 强制关掉软粒子深度淡出，用来单独量这一项对 alpha 的贡献。
  const SOFT_OFF =
    typeof location !== 'undefined' && /(?:^|[?&])softOff=1(?:[&#]|$)/.test(location.search)
  const emit = doc.emission || {}
  const motion = doc.motion || {}
  // 注意：lossyScale 已经写进 object.scale（见本文件后面对 transform.scale 的处理），
  // 这里再乘一次会变成 ×4（2×2），白斑因此大出一倍。尺寸只读 sizeBase。
  const size = Number(doc.sizeBase) || 0.3
  const aspect = doc.render?.sizeAspect || [1, 1]
  const lifetimeMin = Math.max(0.05, Number(emit.lifetimeMin) || 1)
  const lifetimeMax = Math.max(lifetimeMin, Number(emit.lifetimeMax) || 1)

  // Unity 材质的 _MainTex Tiling/Offset 落在每个系统自己的采样上，
  // 贴图是共享的，必须 clone 后再改 repeat/offset，否则会串到别的系统。
  const uvOffset = doc.render?.uvOffset || [0, 0]
  const pan = Array.isArray(doc.mat?.pan) ? doc.mat.pan : [0, 0]
  const hasPan = Math.abs(Number(pan[0]) || 0) > 1e-6 || Math.abs(Number(pan[1]) || 0) > 1e-6
  // Unity 的 flipbook 贴图在这些资源里其实是「重复平铺 2×2 / 3×3 + 一张 tiler mask」，
  // 不是真正的单帧图集：如果按图集去取 1/4 区域只会采到贴图的一角（火焰直接变黑）。
  // 这里改成 UV 重复，视觉上等价于 Unity 的多块火焰拼贴。
  const fb = doc.render?.flipbook
  const tileCols = fb?.enabled ? Math.max(1, Math.round(fb.cols || 1)) : 1
  const tileRows = fb?.enabled ? Math.max(1, Math.round(fb.rows || 1)) : 1
  // 真图集（5×5 sprite sheet）时，材质的 Tiling 是 Unity 导入图集留下的 5,5，
  // 它表示"每格占 1/5"，不能当成 UV repeat —— 否则整张图集会被平铺 25 次，
  // 再被 uvTile 切一次，最后每颗粒子只采到图集里的一个碎片（表现为灰色方块）。
  const fbAtlas = !!fb?.enabled && (tileCols > 1 || tileRows > 1)
  const uvScale = fbAtlas ? [1, 1] : doc.render?.uvScale || [1, 1]

  let tex = texture
  const needRepeat =
    hasPan ||
    uvScale[0] !== 1 || uvScale[1] !== 1 || uvOffset[0] !== 0 || uvOffset[1] !== 0
  if (tex && needRepeat) {
    tex = tex.clone()
    tex.needsUpdate = true
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(uvScale[0], uvScale[1])
    tex.offset.set(uvOffset[0], uvOffset[1])
  }

  const material = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    // Unity 只有材质显式声明 AlphaClip（_ALPHATEST / mat.clip.on）时才做 alpha 裁剪；
    // 本预设全部 mat.clip=null、kw 无 _ALPHATEST。旧兜底对 alpha 混合层硬塞 0.02，
    // 会把烟雾软边的低 alpha 片元整片 discard，烟团碎成离散小点（#10 cover 仅 1/8）。
    alphaTest: doc.mat?.clip?.on ? Math.max(0.01, Number(doc.mat.clip.cutoff) || 0.5) : 0,
    // 透传给 quarks：SpriteBatch 会把 userData.uberfx 编成 define + uniform
    userData: { uberfx: { ...uberfxOf(doc, !!opts.texelAlpha), gammaSpace: !!opts.gammaSpace, alphaMap: opts.texelAlpha ? null : uberfxTexKey(opts.alphaTexture), distortMap: uberfxTexKey(opts.distortTexture), distortIntensity: Number(doc.mat?.distort) || 0, distortMask: doc.mat?.distortChannel || null, distortPan: doc.mat?.distortPan || null,
      // Unity 的 RGB 细节链与扰动/侵蚀共用同一张 _DetailNoise（HLSL L821-830 的单次采样），
      // 这里只需要同一份贴图 key；ST/OF/pan 复用上面的 distort* 槽真值。
      detailMap: uberfxTexKey(opts.distortTexture),
      distortST: Array.isArray(doc.mat?.distortST) ? doc.mat.distortST : [1, 1],
      distortOff: Array.isArray(doc.mat?.distortOff) ? doc.mat.distortOff : [0, 0],
      // 抠形复用同一张 _DetailNoise（Unity 里 _DetailDisolveChannel 影响的也是它）。
      // `_DISABLEEROSION` 命中时 HLSL 直接把侵蚀因子取 1.0（L1049-1053），等价于不接抠形。
      dissolveMap:
        uberfxOf(doc).dissolveCh && !String(doc.mat?.kw || '').includes('_DISABLEEROSION') && opts.distortTexture
          ? uberfxTexKey(opts.distortTexture)
          : null,
      dissolvePan: doc.mat?.distortPan || null } }
  })
  blendingOf(doc, material)

  const renderMode0 = renderModeOf(doc)
  const align = Number(doc.render?.align ?? 0)
  // Unity RenderAlignment.Local(2)/World(1)：面片不跟相机，姿态 = 发射器变换 × startRotation。
  // three.quarks 的 BillBoard 在顶点着色器里强制朝相机，无法表达这个语义（符文环被渲成
  // 正对相机的正圆，Unity 里是随发射器躺平的水平环）。把这类 Billboard 切到 Mesh 渲染，
  // BaseSpriteBatch 才会走四元数路径（emitter 旋转 × particle.rotation）。原 mode 已是 Mesh
  // 的层不受影响；这类层若带 render.meshGuid，仍装配包内真实网格以还原水平/竖直朝向。
  // 只改带真实网格的层：无 mesh 的 Local Billboard 原先保持原 billboard 行为，
  // 避免把全库 1886 个无网格 Local 层一起翻面（回归实测会抬高 embers / deathice 的 bboxH）。
  const hasRenderMesh = !!(doc.render?.meshAsset || doc.render?.meshGuid)
  const fixedFacing = (align === ALIGN_LOCAL || align === ALIGN_WORLD)
    && renderMode0 === Q.RenderMode.BillBoard && hasRenderMesh

  // r42：Unity ParticleSystemRenderer.BakeMesh(cam, true) 逐层真值证明
  // RenderAlignment=Local(2)/World(1) + RenderMode=Billboard 的贴片**不朝相机，也不沿本地 +Z**，
  // 而是铺在本地/世界 XZ 水平面：rock_pulsing_wall 的 idx12/15/16/18 全部
  // boundsSize.y=0、四角 y 恒 0、法线 (0,±1,0)，连 localRot=[0,0,0] 的 FuzzAlpha 也一样。
  // 从 cam46 俯视只剩一条细线；localRot=[270,0,0] 的 Ground_decal5_pbr_alpha 法线朝下，
  // 单面材质下 Unity 整层不可见（Unity solo cover=0 / peak=背景）。
  // three.quarks 的 BillBoard 顶点着色器强制正对相机，把这些贴花画成整张白色硬边面片
  // （r41 对比图里的白横条，ours idx16 cover .0179 / peak 1.0 vs Unity 0 / .0205）。
  // 无真实网格的这类层改走 HorizontalBillBoard：其顶点着色器把 quad 铺在 XZ 平面
  // （modelMatrix 只变换 offset，roll 仍来自 startRotation），正是 Unity 的水平贴片语义。
  // 带真实网格的 Local 层仍走上面的 fixedFacing→Mesh（用包内网格自身的薄轴还原朝向）。
  // 全库 1125 个无网格 Local/World Billboard 层；9 个回归 preset 里 embers / simple_flames /
  // deathice / mini_shock / aoe_spear / curse / holy / character_speed_buff 命中 0，
  // 新参考 preset 里 holy_trail / silver_shootingstar 命中 0，故可用 A/B 精确门禁。
  const horizontalDecal = !LEGACY_LOCAL_DECAL && !hasRenderMesh
    && (align === ALIGN_LOCAL || align === ALIGN_WORLD)
    && renderMode0 === Q.RenderMode.BillBoard
  // Unity ParticleSystemRenderer.lengthScale = 长轴/宽轴 倍率（沿运动方向），Stretched 长轴倍率取它；
  // spin.stretch 是旋转/拉伸的旧导出残量，新语义不作为长轴倍率，缺省回退 1。
  // legacySize=1 旧语义：长轴按 spin.stretch 复算。
  const renderLengthScale = LEGACY_SIZE
    ? (Number(doc.spin?.stretch) > 0 ? Number(doc.spin.stretch) : 1)
    : rendererLengthScale(doc)

  // 模块 enabled 门控（Unity Emission/SizeOL/ColorOL/RotOL 可独立关闭）。
  // api modules 字段名：emission / shape / colorOverLifetime / sizeOverLifetime /
  // rotationOverLifetime / velocityOverLifetime / noise / trails；字段缺失视为启用，
  // 不按 keys 是否非空推断模块开关。
  const mod: any = doc.modules || {}
  const MOD_FIELD: Record<string, string> = {
    emission: 'emission',
    shape: 'shape',
    colorOL: 'colorOverLifetime',
    sizeOL: 'sizeOverLifetime',
    rotOL: 'rotationOverLifetime',
    velocityOL: 'velocityOverLifetime',
    forceOL: 'forceOverLifetime',
    limitVel: 'limitVelocityOverLifetime',
    sizeBySpeed: 'sizeBySpeed',
    colorBySpeed: 'colorBySpeed',
    rotBySpeed: 'rotationBySpeed',
    tas: 'textureSheetAnimation',
    noise: 'noise',
    trails: 'trails'
  }
  const modOn = (k: string): boolean => {
    const m = mod[MOD_FIELD[k]] ?? mod[k]
    if (m == null) return true
    if (typeof m === 'boolean') return m
    return m.enabled == null ? true : !!m.enabled
  }

  // Unity 原始曲线轨道（ParticleDoc.tracks）：只消费 source=api 且 enabled!=false 的真值轨；
  // export-missing（legacy 未导出 / 空轨 / 单关键帧）不接，保留旧字段回退路径。
  const tracks = trackMap(doc)
  const live = (key: string): CurveTrack | null => liveTrack(tracks.get(key))
  const lifeT = (p: any): number => Math.min(1, Math.max(0, p.age / Math.max(1e-4, p.life)))

  // —— Trails 模块 ——
  // 门控：modOn('trails') && 真值轨 source=api && trails.enabled。4 个曲线/渐变轨的权威
  // 数值在 tracks（trails.lifetime / widthOverTrail / colorOverTrail / colorOverLifetime），
  // o.trails 里只放标量/枚举配置块与 trackKey 指针。vendor 能力对照见语义地图 §14.5.2。
  const trailsCfg: any = doc.trails || null
  const trailLifeT = live('trails.lifetime')
  const trailWidthT = live('trails.widthOverTrail')
  const trailColorT = live('trails.colorOverTrail')
  const trailColorLifeT = live('trails.colorOverLifetime')
  const trailsGate = !!(
    modOn('trails') && trailsCfg && trailsCfg.enabled && (trailLifeT || trailWidthT)
  )
  // vendor TrailParticle.length 是「样本数（帧数）」不是秒；lifetime 秒 → 样本数按 60fps
  // 折算（无帧节拍真值，登记为口径近似）。缺省 0.2s → 12 样本，夹在 1..200。
  // Curve/TwoCurves 轨无常数分量，按生命中点采样；常数轨取标量。
  const trailLifeSec = trailLifeT
    ? trailLifeT.mode === 'Curve' || trailLifeT.mode === 'TwoCurves'
      ? Math.max(0, evalMinMax(trailLifeT, 0.5, 0.5))
      : scalarNum(trailLifeT, 0.2)
    : Number(trailsCfg?.lifetimeMax ?? 0.2)
  const trailSamples = Math.max(1, Math.min(200, Math.round(Math.max(0, trailLifeSec) * 60)))
  const trailWorldSpace = !!trailsCfg?.worldSpace
  const renderMode = trailsGate
    ? Q.RenderMode.Trail
    : fixedFacing ? Q.RenderMode.Mesh
      : horizontalDecal ? Q.RenderMode.HorizontalBillBoard
        : renderMode0
  // Unity RenderMode = None（api render.mode=5 / runtime render.hidden）：渲染器不绘粒子本体。
  // 带 Trails 模块的层靠丝带出画面（trailsGate 已把 renderMode 切到 Trail），其余层在 Unity 里
  // 一像素都不出——但粒子照样模拟（rate/burst/生命周期照常推进，子发射与将来行为链都依赖它）。
  // quarks 无 None 模式，落成「照常建立系统、不上批次」：engine 见 noDraw 跳过 addSystem。
  // 全库 626 个这种层里 170 个会真的发粒子（rate 或 burst > 0），此前被当成 billboard 画出来。
  const noDraw = !trailsGate && !!doc.render?.hidden
  // followLocalOrigin 为 true 时 vendor 每帧把粒子位置钉回出生 localPosition（跳过速度积分），
  // trail 链退化成同一个点、条带三角全部退化。Unity 轨迹是跟粒子走的丝带，对齐上游缺省 false。
  const rendererEmitterSettings = trailsGate
    ? {
        startLength: new Q.ConstantValue(trailSamples),
        followLocalOrigin: false,
        // Unity TrailModule.dieWithParticles（默认 true）：粒子死亡时拖尾立即消失；
        // false 时拖尾按自身寿命逐渐缩短（vendor TrailParticle.update 的 dequeue 路径）。
        // 真值见 unityDocFromApi convertSystem trails 段（251 true / 24 false）。
        dieWithParticles: trailsCfg?.dieWithParticles !== false,
        // Unity TrailModule.sizeAffectsLifetime（默认 false）：粒子尺寸 Y 分量
        // 按比例缩放 trail length。false（默认）时 trail.length 固定为 spawn 时值；
        // true 时 ParticleSystem.update 每帧按 particle.size.y / startSize.y 重算。
        // 真值 15 个系统（全是 sizeY=Curve 模式）。vendor TrailParticle.update 的
        // `previous.length > length` dequeue 自动收缩——变大则继续 push 自然变长。
        sizeAffectsLifetime: !!trailsCfg?.sizeAffectsLifetime
      }
    : renderMode === Q.RenderMode.StretchedBillBoard
      // r56 / P2-2 本体：speedFactor 默认 1（保留真实速度方向给 shader，
      // 让 BaseSpriteBatch 不再触发 `speedFactor === 0 ? 0.001` 兜底）。
      // `?legacyZeroSpeedStretch=1` 回退时设为 0，精确复现 r55 及之前的行为。
      // Unity StretchedBillBoard 语义：长度 = size * lengthScale（与速度大小无关），
      // 速度只定方向（非零时沿 velocity，零时沿本地 -Z）。
      ? { speedFactor: LEGACY_ZERO_SPEED_STRETCH ? 0 : 1, lengthFactor: renderLengthScale }
      : {}

  // —— Trails 逐点形状/颜色（Unity TrailModule 几何层语义）——
  // widthOverTrail / colorOverTrail 在 Unity 里是「沿拖尾长度」求值的，t=0 在头部（最新点，
  // 紧贴粒子）、t=1 在尾部（最旧点）。本工程 vendor 几何层（BaseTrailBatch）不能引 core 的
  // 曲线求值器，所以这里把两条轨烘焙成定长 LUT，随材质 userData 下传（纯数组，JSON 安全，
  // 材质被 clone 也不会丢）。真值口径：widthOverTrail 是宽度倍率（默认 1，实测 0.14~8）。
  //
  // TwoConstants / TwoCurves（宽）与 TwoColors / TwoGradients（色）在 Unity 里是**逐尾随机**：
  // 每条拖尾生成时抽一个随机槽，整条用同一个值。vendor 的 TrailParticle 没有这个槽位，
  // 只能按中点取样。实测（vortex 是唯一带 Unity 参考帧的拖尾重 preset，正好是
  // TwoConstants 1..3 + TwoColors/TwoGradients）：中点取样把 bboxW 从 .1943 抬到 .5225
  // （Unity .2695）、peak .2277→.1291（Unity .8137），比不接更远离真值。
  // 硬约束「不造系数」下不猜，这类系统整条链路退回旧行为，登记缺口 12，
  // 等 vendor 补 per-trail 随机槽后一次接完（会动 RNG 流，需重跑 seed 门禁）。
  const trailRandom =
    (!!trailWidthT && (trailWidthT.mode === 'TwoConstants' || trailWidthT.mode === 'TwoCurves')) ||
    (!!trailColorT && (trailColorT.mode === 'TwoColors' || trailColorT.mode === 'TwoGradients'))
  if (trailsGate && !LEGACY_TRAIL_SHAPE && !trailRandom) {
    const N = TRAIL_SHAPE_LUT_N
    const widthLut: number[] = new Array(N)
    const colorLut: number[] = new Array(N * 4)
    for (let i = 0; i < N; i++) {
      const t = N > 1 ? i / (N - 1) : 0
      widthLut[i] = trailWidthT ? evalMinMax(trailWidthT, t, 0.5) : 1
      const c = trailColorT ? evalGradient(trailColorT, t, 0.5) : [1, 1, 1, 1]
      colorLut[i * 4] = c[0]
      colorLut[i * 4 + 1] = c[1]
      colorLut[i * 4 + 2] = c[2]
      colorLut[i * 4 + 3] = c[3]
    }
    ;(material.userData as any).trailShape = {
      width: widthLut,
      color: colorLut,
      // Unity TrailModule.sizeAffectsWidth（默认 true）：粒子尺寸是否叠乘在拖尾宽度上。
      // 关掉时宽度基数按 1（Unity 拖尾基准宽度），不再拿粒子尺寸当宽度。
      sizeAffectsWidth: trailsCfg.sizeAffectsWidth !== false,
      // inheritParticleColor（默认 true）：拖尾是否继承粒子颜色作为起始色。
      // 关掉时基色为白，只由 colorOverTrail / 材质决定。
      inheritColor: trailsCfg.inheritParticleColor !== false
    }
  }


  /**
   * tracks → vendor ValueGenerator 适配器：每粒子在 initialize 抽一次随机槽（TwoCurves/
   * TwoConstants 用），update 按生命归一化时间采样；随机走分流 rnd()，不用 Math.random。
   */
  class TrackCurveGen {
    readonly type = 'function'
    private slot = 0
    constructor(public track: CurveTrack | null, public fallback: number) {}
    startGen() { this.slot = rnd() }
    genValue(_memory: unknown, t: number): number {
      return this.track ? evalMinMax(this.track, t, this.slot) : this.fallback
    }
    toJSON() { return { type: 'TrackCurveGen' } }
    clone() { return new TrackCurveGen(this.track, this.fallback) }
  }

  /**
   * colorOverLifetime 的 MinMaxGradient 轨 → vendor FunctionColorGenerator 适配器。
   * 仅用于 **TwoGradients**（全库 266 系统）：每粒子在 initialize 抽一次随机槽（存 memory，
   * per-particle 独立），update 按生命归一化时间对 min/max 两条渐变分别求值后 lerp
   * （Unity MinMaxGradient.TwoGradients 语义：Lerp(gMin.Evaluate(t), gMax.Evaluate(t), slot)）。
   * Gradient（15047 系统）走 gradientOf(doc) 单条渐变，不经此路径。
   */
  class TrackColorGen {
    readonly type = 'function'
    private iSlot = -1
    constructor(public track: CurveTrack) {}
    startGen(memory: any): void {
      this.iSlot = memory.length
      memory.push(rnd())
    }
    genColor(memory: any, color: any, t: number): any {
      if (this.iSlot === -1) this.startGen(memory)
      const slot = memory[this.iSlot] ?? 0.5
      const c = evalGradient(this.track, t, slot)
      color.set(c[0], c[1], c[2], c[3])
      return color
    }
    toJSON() { return { type: 'TrackColorGen' } }
    clone() { return new TrackColorGen(this.track) }
  }

  // Unity ParticleSystemCurveMode：0=Constant、1=Curve、2=TwoCurves、3=TwoConstants。
  //  mode 0 常数：api 探针把 constant 也写进 size.max，直接取常数，不随机；
  //  mode 3 TwoConstants：每粒子在 [min, max] 随机；
  //  mode 1/2 曲线：本 preset 未用到，起始尺寸曲线未导出真值，按常数 max 兜底，不造系数。
  // 非 size3D 系统：同一个随机标量三轴共享（Unity 标量 size 口径）。
  const sizeMode = Number(doc.size?.mode ?? 0)
  const sizeMin = Number(doc.size?.min ?? doc.sizeMin) || 0
  // Unity TwoConstants 序列化可能 min>max（反序），Evaluate 不归一交换、取值域仍是
  // [min,max]。这里按取值域归正 low/high 完整保留区间，不能用 min(min,max) 把上界压成常数。
  const sizeMaxRaw = Number(doc.size?.max) > 0 ? Number(doc.size.max) : size
  // 新语义：反序区间按取值域归正保留整段。legacySize=1 旧语义：min>max 时压成上界常数。
  const legacyInverted = LEGACY_SIZE && sizeMin > sizeMaxRaw
  const sizeLo = legacyInverted ? Math.max(sizeMin, sizeMaxRaw) : Math.min(sizeMin, sizeMaxRaw)
  const sizeHi = legacyInverted ? Math.max(sizeMin, sizeMaxRaw) : Math.max(sizeMin, sizeMaxRaw)
  const size3D = !!doc.size3D
  // size3D 轴置换（mesh-axis.json 真值，converter 烘焙 sizeAxis）：局部 [X,Y,Z] ← Unity 轴；
  // 未登记网格恒等 [0,1,2]。SpiralMesh 最薄轴 Z，Unity Y(0.2) 落到局部 Z。
  const sizeAxisPerm = Array.isArray(doc.sizeAxis) && doc.sizeAxis.length === 3 ? doc.sizeAxis : [0, 1, 2]
  const sizeYmax = Number(doc.sizeY) > 0 ? Number(doc.sizeY) : size * Math.max(0.01, aspect[1])
  const sizeZmax = Number(doc.sizeZ) > 0 ? Number(doc.sizeZ) : size
  const sizeXGen: any =
    sizeMode === 3 ? new Q.IntervalValue(sizeLo * SPRITE_SIZE_CAL, sizeHi * SPRITE_SIZE_CAL)
    : new Q.ConstantValue(size * SPRITE_SIZE_CAL)
  // 非 3D：三轴复用同一个生成器实例（IntervalValue 按 memory 槽抽一次，三轴读到同一随机值）。
  const sizeYGen: any = size3D ? new Q.ConstantValue(sizeYmax * SPRITE_SIZE_CAL) : sizeXGen
  const sizeZGen: any = size3D ? new Q.ConstantValue(sizeZmax * SPRITE_SIZE_CAL) : sizeXGen

  const behaviorList: any[] = []
  // colorOL 挂载门：api 直拷 colorLife（c/a 键）或重建后的 stops 任一在位即挂；
  // 旧门只认 stops，billboard 层有 colorLife 时 ColorOverLife 被漏掉。
  // TwoGradients（266 系统）必须走 track（evalGradient 对 min/max 两渐变 per-particle lerp），
  // 不能用 gradientOf(doc) 的单条渐变（会丢掉逐粒子随机选渐变，退化成其中一条）。
  const colorOLT = live('colorOL')
  if (modOn('colorOL') && !LEGACY_COLOR_OL_GRAD && colorOLT && colorOLT.mode === 'TwoGradients') {
    behaviorList.push(new Q.ColorOverLife(new TrackColorGen(colorOLT)))
  } else if (modOn('colorOL') && ((doc.colorLife?.c?.length) || doc.gradient?.stops?.length)) {
    behaviorList.push(new Q.ColorOverLife(gradientOf(doc)))
  }
  // Trails 沿轨迹宽度曲线：WidthOverLength 按轨迹长度分数写每段记录尺寸；widthOverTrail 真值轨。
  if (trailsGate && trailWidthT) {
    behaviorList.push(new Q.WidthOverLength(new TrackCurveGen(trailWidthT, 1)))
  }
  // Size over Lifetime：优先 api 原始 sizeOL（mode/mult/keys），keys [t, v, inTan, outTan]，
  // 采样值 = v × mult；缺省回退 legacy sizeCurve LUT。模块关闭时不挂曲线，currentSize=startSize 常数。
  // r90：inTan/outTan 必须带进 CurveFn —— Unity 的曲线是三次 Hermite，丢了切线就等于把曲线
  // 压成折线，尺寸系统性偏大（idx18 t=0.75 处 Unity 0.7937 / 线性 0.8949）。`?legacyLinearCurve=1` 回退。
  const sizeOL = doc.sizeOL
  const sizeOLMult = Number(sizeOL?.mult) || 1
  const sizeOLPts = Array.isArray(sizeOL?.keys) && sizeOL.keys.length
    ? sizeOL.keys
        .filter((k: any[]) => Array.isArray(k) && Number.isFinite(k[0]) && Number.isFinite(k[1]))
        .map((k: any[]) => {
          const p: { t: number; v: number; inT?: number; outT?: number } = {
            t: Number(k[0]),
            v: Number(k[1]) * sizeOLMult,
          }
          // 切线也要跟着乘 mult（Hermite 的值域按 mult 缩放时切线同比例）
          if (!LEGACY_LINEAR_CURVE && Number.isFinite(Number(k[2])) && Number.isFinite(Number(k[3]))) {
            p.inT = Number(k[2]) * sizeOLMult
            p.outT = Number(k[3]) * sizeOLMult
          }
          return p
        })
    : []
  if (modOn('sizeOL') && sizeOLPts.length) {
    behaviorList.push(new Q.SizeOverLife(new CurveFn(sizeOLPts)))
  } else if (modOn('sizeOL') && doc.sizeCurve?.points?.length) {
    behaviorList.push(new Q.SizeOverLife(new CurveFn(doc.sizeCurve.points)))
  }
  // Unity RotationOverLifetime（生命周期自转）：只在探针导出了真值曲线时挂 RotationOverLife。
  // overLife.rot = { mode, mult, keys }（unity-tracks 直拷 ParticleSystem API）：
  //  - mode 0 Constant / mode 2 TwoConstants / mode 3 TwoCurves：探针只导出主曲线键，
  //    常量区间与次曲线未导出，缺真值不编系数，不挂自转；
  //  - mode 1 Curve：keys [t, v, inTangent, outTangent]，采样值 = v × mult（rad/s）。
  // 之前无条件按 spin.speedMin（已被清 0）挂一条零速 RotationOverLife，属于凭空行为，移除。
  const rotOL = (doc.overLife?.rot || null) as { mode?: number; mult?: number; keys?: number[][] } | null
  const rotKeys = Array.isArray(rotOL?.keys)
    ? rotOL.keys.filter((k) => Array.isArray(k) && k.length >= 2 && Number.isFinite(k[1]))
    : []
  const rotTx = live('rotationOL.x')
  const rotTy = live('rotationOL.y')
  const rotTz = live('rotationOL.z')
  if (modOn('rotOL') && !rotTz && rotOL && Number(rotOL.mode) === 1 && rotKeys.length) {
    const mult = Number(rotOL.mult) || 1
    const pts = rotKeys.map((k) => ({ t: Number(k[0]) || 0, v: Number(k[1]) * mult }))
    behaviorList.push(new Q.RotationOverLife(new CurveFn(pts)))
  }

  // Unity Velocity over Lifetime：模块生成的速度叠加到粒子原速度（保留 startSpeed，不覆盖）。
  // 组成：x/y/z 轴向曲线 + radial（沿位置径向向外）+ speedModifier（整体倍率）；
  // Local 空间按发射器局部轴（quarks 粒子本就在发射器局部空间），World 空间需转世界轴，
  // 本批真值 space=0（Local），World 路径待真值出现再补。
  // 门控：modules.velocityOverLifetime=false 不挂；轴/径向/轨道都无真值时不挂。
  // orbitalX/Y/Z：绕局部 X/Y/Z 轴的角速度 ω（rad/s），轨道速度 v_orbital = ω × r（叉乘，见 L1414）。
  // 数据侧 unity-api 导出 max/min 全 0 是 Unity 官方默认（orbitalVelocity 默认 0 rad/s），
  // 不是导出缺失——扫 2194 预设 46 个 effects 带字段但值全 0，api 层无非零命中。
  // orbitalOffsetX/Y/Z：轨道中心偏移，代码未接但数据侧同样全 0，暂记占位。
  // velocityScale（StretchedBillBoard SpeedStretched 模式）：unity-api 导出完全无此字段，
  // Shader 侧也无对应模式，真阻塞，见 types.ts:150 注释。
  const velOL = (doc as any).velocityOL
  // Unity MinMaxCurve → 统一 genValue(memory, t)：
  //  mode 0 Constant：取 max；mode 3 TwoConstants：每粒子 [min,max] 随机；
  //  mode 1/2 Curve：有 keys 走曲线（v × mult），无 keys 兜底 max。
  const velGen = (a: any): any => {
    if (!a || typeof a !== 'object') return null
    const mode = Number(a.mode ?? 0)
    const mult = Number(a.mult) || 1
    if (Array.isArray(a.keys) && a.keys.length) {
      const pts = a.keys
        .filter((k: any[]) => Array.isArray(k) && Number.isFinite(k[0]) && Number.isFinite(k[1]))
        .map((k: any[]) => ({ t: Number(k[0]) || 0, v: Number(k[1]) * mult }))
      if (pts.length) return new CurveFn(pts, 0)
    }
    const min = Number(a.min) || 0
    const max = Number(a.max) || 0
    if (mode === 3) return new Q.IntervalValue(Math.min(min, max), Math.max(min, max))
    return new Q.ConstantValue(max * mult)
  }
  if (modOn('velocityOL') && velOL && velOL.enabled !== false) {
    const gx = velGen(velOL.x)
    const gy = velGen(velOL.y)
    const gz = velGen(velOL.z)
    const gRad = velGen(velOL.radial)
    const gOx = velGen(velOL.orbitalX)
    const gOy = velGen(velOL.orbitalY)
    const gOz = velGen(velOL.orbitalZ)
    const gSm = velGen(velOL.speedModifier)
    if (gx || gy || gz || gRad || gOx || gOy || gOz) {
      const velSpace = Number(velOL.space ?? 0) // 0 Local / 1 World
      const velBehavior: any = {
        type: 'VelocityOverLife',
        dir: new THREE.Vector3(),
        baseZero: new THREE.Vector3(),
        // r68 · #6 space=Local 临时变换向量/四元数（每帧复用，避免 GC）
        _vTmp: new THREE.Vector3(),
        _qTmp: new THREE.Quaternion(),
        initialize(p: any) {
          // 随机区间槽必须在 spawn 时按粒子分配 memory（与 startSize/startSpeed 同一生命周期）；
          // 不能等到 update 自启动：生成器实例跨粒子共享，indexCount 会被后 spawn 的粒子覆盖，
          // 读到别的粒子的槽位 → undefined → NaN 速度/位置。
          for (const g of [gx, gy, gz, gRad, gOx, gOy, gOz, gSm]) {
            if (g && typeof g.startGen === 'function') g.startGen(p.memory)
          }
          // 记录出生时的基础速度（startSpeed / 发射器初速）。VelocityOL 每帧在基础速度上
          // 叠加本帧模块速度，而不是在“上一帧残留速度”上累加——后者会把速度按帧数放大。
          p.__velBase = p.velocity.clone()
        },
        update(p: any) {
          const t = Math.min(1, Math.max(0, p.age / Math.max(1e-4, p.life)))
          const sm = gSm ? gSm.genValue(p.memory, t) : 1
          // r67 · P0-2 手性：velocity X 分量 × HAND_X（与物体 position.x 镜像同口径）
          let ax = (gx ? gx.genValue(p.memory, t) * sm : 0) * HAND_X
          let ay = gy ? gy.genValue(p.memory, t) * sm : 0
          let az = gz ? gz.genValue(p.memory, t) * sm : 0
          if (gRad) {
            const r = gRad.genValue(p.memory, t) * sm
            const len = p.position.length()
            if (len > 1e-5) this.dir.copy(p.position).divideScalar(len)
            else this.dir.set(0, 0, 0)
            ax += this.dir.x * r
            ay += this.dir.y * r
            az += this.dir.z * r
          }
          // 轨道速度 v = ω × r（ω 为绕局部 X/Y/Z 轴的角速度，rad/s）。
          if (gOx || gOy || gOz) {
            const wx = gOx ? gOx.genValue(p.memory, t) * sm : 0
            const wy = gOy ? gOy.genValue(p.memory, t) * sm : 0
            const wz = gOz ? gOz.genValue(p.memory, t) * sm : 0
            const px = p.position.x, py = p.position.y, pz = p.position.z
            ax += wy * pz - wz * py
            ay += wz * px - wx * pz
            az += wx * py - wy * px
          }
          // r68 · #6 space=World/Local：Local 空间速度是发射器局部轴方向 → 乘发射器世界四元数转到世界轴。
          // particle.velocity 在 quarks 里是世界坐标，所以 Local 速度必须先旋转变换再叠加。
          // World 空间（velSpace=1）直接叠加。
          if (velSpace === 0 && this.emitter) {
            const vLocal = this._vTmp.set(ax, ay, az)
            this.emitter.updateWorldMatrix(true, false)
            this._qTmp.copy(this.emitter.quaternion)
            vLocal.applyQuaternion(this._qTmp)
            ax = vLocal.x; ay = vLocal.y; az = vLocal.z
          }
          // 基础速度（startSpeed）保留，模块速度每帧新鲜叠加，不在残留速度上累积。
          p.velocity.copy(p.__velBase || this.baseZero)
          p.velocity.x += ax
          p.velocity.y += ay
          p.velocity.z += az
        },
        frameUpdate() {},
        toJSON() { return { type: this.type, space: velSpace } },
        clone() { return velBehavior },
        reset() {}
      }
      behaviorList.push(velBehavior)
    }
  }

  // Unity Force over Lifetime（forceOverLifetime）：作为加速度施加，v += F·dt（m/s²）。
  // 轨道 forceOL.x/y/z；模块关闭或轨为 export-missing 时不生效。
  // space：0=Local（发射器局部轴）/ 1=World（世界轴）；randomized：随机方向施加。
  const forceSpaceT = live('forceOL.space')
  const forceSpace = scalarNum(forceSpaceT, 0)
  const forceRandomT = live('forceOL.randomized')
  const forceRandom = scalarBool(forceRandomT, false)
  if (modOn('forceOL')) {
    const ft = [live('forceOL.x'), live('forceOL.y'), live('forceOL.z')]
    if (ft.some(Boolean)) {
      const forceBehavior: any = {
        type: 'ForceOverLifeTracks',
        slots: [0, 0, 0],
        randDir: [0, 1, 0],
        // r68 · #6 space=Local 临时向量/四元数
        _fTmp: new THREE.Vector3(),
        _fqTmp: new THREE.Quaternion(),
        initialize(p: any) {
          this.slots = [rnd(), rnd(), rnd()]
          if (forceRandom) {
            const u = rnd() * 2 - 1
            const th = rnd() * Math.PI * 2
            const r = Math.sqrt(Math.max(0, 1 - u * u))
            this.randDir = [r * Math.cos(th), u, r * Math.sin(th)]
          }
        },
        update(p: any, delta: number) {
          const t = lifeT(p)
          let fx = (ft[0] ? evalMinMax(ft[0], t, this.slots[0]) : 0) * HAND_X  // r67 · P0-2 手性
          let fy = ft[1] ? evalMinMax(ft[1], t, this.slots[1]) : 0
          let fz = ft[2] ? evalMinMax(ft[2], t, this.slots[2]) : 0
          if (forceRandom) {
            const m = Math.sqrt(fx * fx + fy * fy + fz * fz)
            if (m > 1e-6) {
              fx = this.randDir[0] * m; fy = this.randDir[1] * m; fz = this.randDir[2] * m
            }
          }
          // r68 · #6 space=World/Local：L1557 注释原写"World 真值出现时再补" → 现在就补！
          // force 是加速度（v += F·dt），p.velocity 是世界坐标，所以 Local 空间 F 要先旋转变换：
          if (forceSpace === 0 && this.emitter) {
            const fLocal = this._fTmp.set(fx, fy, fz)
            this.emitter.updateWorldMatrix(true, false)
            this._fqTmp.copy(this.emitter.quaternion)
            fLocal.applyQuaternion(this._fqTmp)
            fx = fLocal.x; fy = fLocal.y; fz = fLocal.z
          }
          p.velocity.x += fx * delta
          p.velocity.y += fy * delta
          p.velocity.z += fz * delta
        },
        frameUpdate() {},
        toJSON() { return { type: this.type, space: forceSpace, randomized: forceRandom } },
        clone() { return forceBehavior },
        reset() {}
      }
      behaviorList.push(forceBehavior)
    }
  }

  // Unity Limit Velocity over Lifetime（limitVelocityOverLifetime）：
  //  - Limit：把速度大小钳到 limit（separateAxes 时逐轴钳到 limitX/Y/Z）；
  //  - Drag：线性阻力 v *= max(0, 1 - drag·dt)；drag 可乘粒径 / 乘速度；
  //  - Dampen：限速区内朝限速平滑衰减，speed -= speed·dampen·dt；
  //  - separateAxes：api 布尔轨优先，缺省按 limitX/Y/Z 三轨是否齐全推断。
  if (modOn('limitVel')) {
    const lim = live('limitVelocityOL')
    const limX = live('limitVelocityOL.limitX')
    const limY = live('limitVelocityOL.limitY')
    const limZ = live('limitVelocityOL.limitZ')
    const drag = live('limitVelocityOL.drag')
    const dampenT = live('limitVelocityOL.dampen')
    const dampen = scalarNum(dampenT, 0)
    const separateT = live('limitVelocityOL.separateAxes')
    const mulSize = scalarBool(live('limitVelocityOL.multiplyDragByParticleSize'), false)
    const mulVel = scalarBool(live('limitVelocityOL.multiplyDragByParticleVelocity'), false)
    const separate = separateT ? scalarBool(separateT, false) : !!(limX && limY && limZ)
    if (lim || drag || separate || dampen > 0) {
      const limitBehavior: any = {
        type: 'LimitVelocityTracks',
        slots: [0, 0, 0, 0],
        initialize(p: any) { this.slots = [rnd(), rnd(), rnd(), rnd()] },
        update(p: any, delta: number) {
          const t = lifeT(p)
          let limited = false
          if (separate) {
            const lx = limX ? evalMinMax(limX, t, this.slots[0]) : Infinity
            const ly = limY ? evalMinMax(limY, t, this.slots[1]) : Infinity
            const lz = limZ ? evalMinMax(limZ, t, this.slots[2]) : Infinity
            if (Math.abs(p.velocity.x) > lx) { p.velocity.x = Math.sign(p.velocity.x) * lx; limited = true }
            if (Math.abs(p.velocity.y) > ly) { p.velocity.y = Math.sign(p.velocity.y) * ly; limited = true }
            if (Math.abs(p.velocity.z) > lz) { p.velocity.z = Math.sign(p.velocity.z) * lz; limited = true }
          } else if (lim) {
            const l = evalMinMax(lim, t, this.slots[0])
            const sp = p.velocity.length()
            if (sp > l && sp > 1e-6) { p.velocity.multiplyScalar(l / sp); limited = true }
          }
          // Dampen 仅在限速区内生效：speed -= speed·dampen·dt。
          if (dampen > 0 && limited) {
            const k = Math.max(0, 1 - dampen * delta)
            p.velocity.multiplyScalar(k)
          }
          if (drag) {
            let d = evalMinMax(drag, t, this.slots[3])
            if (mulSize) d *= Math.max(0, p.size?.x ?? p.startSize?.x ?? 1)
            if (mulVel) d *= p.velocity.length()
            if (d > 0) p.velocity.multiplyScalar(Math.max(0, 1 - d * delta))
          }
        },
        frameUpdate() {},
        toJSON() { return { type: this.type, separate, dampen, mulSize, mulVel } },
        clone() { return limitBehavior },
        reset() {}
      }
      behaviorList.push(limitBehavior)
    }
  }

  // Unity Rotation over Lifetime 三轴（rotationOL.x/y/z，rad/s）。
  // Mesh 模式粒子旋转是四元数：三轴角速度合成增量四元数左乘；公告板（2D 角度）只绕 Z，
  // X/Y 对 2D 贴片无适用姿态，记为口径限制。旧 legacy overLife.rot(Z) 仅在无 z 真值轨时回退。
  if (modOn('rotOL') && (rotTx || rotTy || rotTz)) {
    const rotBehavior: any = {
      type: 'RotationOverLifeTracks',
      slots: [0, 0, 0],
      _q: new Q.Quaternion(),
      initialize(p: any) { this.slots = [rnd(), rnd(), rnd()] },
      update(p: any, delta: number) {
        const t = lifeT(p)
        const wx = rotTx ? evalMinMax(rotTx, t, this.slots[0]) : 0
        const wy = rotTy ? evalMinMax(rotTy, t, this.slots[1]) : 0
        const wz = rotTz ? evalMinMax(rotTz, t, this.slots[2]) : 0
        if (p.rotation && p.rotation.isQuaternion) {
          const w = Math.sqrt(wx * wx + wy * wy + wz * wz)
          if (w > 1e-6) {
            const half = (w * delta) / 2
            const s = Math.sin(half) / w
            this._q.set(wx * s, wy * s, wz * s, Math.cos(half))
            p.rotation.multiply(this._q)
            p.rotation.normalize()
          }
        } else if (typeof p.rotation === 'number') {
          p.rotation += wz * delta
        }
      },
      frameUpdate() {},
      toJSON() { return { type: this.type } },
      clone() { return rotBehavior },
      reset() {}
    }
    behaviorList.push(rotBehavior)
  }
  // Unity 的重力是标量（+Y 向下），库里有的特效写成 [x,y,z]，有的直接给 number。
  // 之前直接 .some() 会在 number 上抛 TypeError，把整个 buildQuarksSystem 打断，
  // 结果是「只建好前几层、后面全空」，表现成整篇特效差异巨大。
  const gRaw: any = motion.gravity
  const gravity: number[] = Array.isArray(gRaw)
    ? gRaw.map((v: any) => Number(v) || 0)
    : typeof gRaw === 'number' && Math.abs(gRaw) > 1e-6
      ? [0, -Math.abs(gRaw), 0]
      : [0, 0, 0]
  if (gravity.some((g: number) => Math.abs(g) > 1e-4)) {
    // quarks 的 GravityForce 是「朝某点吸引」，Unity 的重力是恒定加速度，对应 ApplyForce(方向, 大小)
    const dir = new THREE.Vector3(gravity[0], gravity[1], gravity[2])
    const mag = dir.length()
    dir.normalize()
    behaviorList.push(new Q.ApplyForce(dir as any, new Q.ConstantValue(mag)))
  }
  // Unity Noise over Lifetime：优先 tracks.noise.strength / frequency（api 真值轨）；
  // 无真值轨时回退 legacy doc.noise。noise.scrollSpeed / damping / octaveCount /
  // octaveMultiplier / octaveScale 均为 api 已导出标量轨，本轮接入 vendor Noise 端口。
  const nStrength = live('noise.strength')
  const nFreq = live('noise.frequency')
  const nScrollT = live('noise.scrollSpeed')
  const nDampT = live('noise.damping')
  const nOctT = live('noise.octaveCount')
  const nOctMultT = live('noise.octaveMultiplier')
  const nOctScaleT = live('noise.octaveScale')
  const applyNoiseParams = (nz: any, legacy: any) => {
    nz.octaveCount = nOctT ? scalarNum(nOctT, 1) : Math.max(1, Math.round(legacy?.octaves || 1))
    nz.octaveMultiplier = nOctMultT ? scalarNum(nOctMultT, 0.5) : 0.5
    nz.octaveScale = nOctScaleT ? scalarNum(nOctScaleT, 2) : 2
    nz.damping = nDampT ? scalarBool(nDampT, true) : legacy?.damping !== false
    nz.scrollSpeed = nScrollT ? scalarNum(nScrollT, 0) : Number(legacy?.scroll) || 0
  }
  if (modOn('noise') && (nStrength || nFreq)) {
    const nz: any = new Q.Noise(
      new TrackCurveGen(nFreq, 1),
      new TrackCurveGen(nStrength, 0.5),
      new Q.ConstantValue(1),
      new Q.ConstantValue(0)
    )
    applyNoiseParams(nz, null)
    behaviorList.push(nz)
  } else if (doc.noise?.enabled) {
    const nz: any = new Q.Noise(
      new Q.ConstantValue(Number(doc.noise.frequency) || 1),
      new Q.ConstantValue(Number(doc.noise.strength) || 0.5),
      new Q.ConstantValue(1),
      new Q.ConstantValue(0)
    )
    applyNoiseParams(nz, doc.noise)
    behaviorList.push(nz)
  }

  // Unity BySpeed 三模块：按粒子**当前速度**在 speedRange 内归一化取曲线。
  // range 真值来自 api（sizeBySpeed/colorBySpeed/rotationBySpeed.range，tracks 标量数组轨），
  // 缺省回退 Unity 默认 [0,1]；velocityOL 不带 speedRange，不造区间。
  //  - SizeBySpeed：只作用尺寸（startSize 的倍率，乘在当前 size 上，不覆盖 SizeOverLife）；
  //  - ColorBySpeed：只作用 RGB（alpha 保留 ColorOverLife 结果）；
  //  - RotationBySpeed：只作用角度（Mesh 四元数三轴 / 公告板 2D 绕 Z）。
  const speedNorm = (p: any, range: [number, number]): number => {
    const speed = Math.sqrt(p.velocity.lengthSq())
    return clamp01((speed - range[0]) / Math.max(1e-6, range[1] - range[0]))
  }
  const sbRange = scalarArr(live('sizeBySpeed.range'), [0, 1])
  const cbRange = scalarArr(live('colorBySpeed.range'), [0, 1])
  const rbRange = scalarArr(live('rotationBySpeed.range'), [0, 1])

  if (modOn('sizeBySpeed')) {
    const sb = live('sizeBySpeed') || live('sizeBySpeed.x')
    if (sb) {
      const sizeBySpeedBehavior: any = {
        type: 'SizeBySpeedTracks',
        slot: 0,
        initialize(p: any) { this.slot = rnd() },
        update(p: any) {
          const rt = speedNorm(p, sbRange)
          p.size.multiplyScalar(evalMinMax(sb, rt, this.slot))
        },
        frameUpdate() {},
        toJSON() { return { type: this.type } },
        clone() { return sizeBySpeedBehavior },
        reset() {}
      }
      behaviorList.push(sizeBySpeedBehavior)
    }
  }

  if (modOn('colorBySpeed')) {
    const cb = live('colorBySpeed')
    if (cb) {
      const colorBySpeedBehavior: any = {
        type: 'ColorBySpeedTracks',
        slot: 0,
        initialize(p: any) { this.slot = rnd() },
        update(p: any) {
          const rt = speedNorm(p, cbRange)
          const [r, g, b] = evalGradient(cb, rt, this.slot)
          p.color.x = r * p.startColor.x
          p.color.y = g * p.startColor.y
          p.color.z = b * p.startColor.z
          // alpha 不动：ColorBySpeed 只覆盖 RGB
        },
        frameUpdate() {},
        toJSON() { return { type: this.type } },
        clone() { return colorBySpeedBehavior },
        reset() {}
      }
      behaviorList.push(colorBySpeedBehavior)
    }
  }

  if (modOn('rotBySpeed')) {
    const rbx = live('rotationBySpeed.x')
    const rby = live('rotationBySpeed.y')
    const rbz = live('rotationBySpeed.z')
    if (rbx || rby || rbz) {
      const rotBySpeedBehavior: any = {
        type: 'RotationBySpeedTracks',
        slots: [0, 0, 0],
        _q: new Q.Quaternion(),
        initialize(p: any) { this.slots = [rnd(), rnd(), rnd()] },
        update(p: any, delta: number) {
          const rt = speedNorm(p, rbRange)
          const wx = rbx ? evalMinMax(rbx, rt, this.slots[0]) : 0
          const wy = rby ? evalMinMax(rby, rt, this.slots[1]) : 0
          const wz = rbz ? evalMinMax(rbz, rt, this.slots[2]) : 0
          if (p.rotation && p.rotation.isQuaternion) {
            const w = Math.sqrt(wx * wx + wy * wy + wz * wz)
            if (w > 1e-6) {
              const half = (w * delta) / 2
              const s = Math.sin(half) / w
              this._q.set(wx * s, wy * s, wz * s, Math.cos(half))
              p.rotation.multiply(this._q)
              p.rotation.normalize()
            }
          } else if (typeof p.rotation === 'number') {
            p.rotation += wz * delta
          }
        },
        frameUpdate() {},
        toJSON() { return { type: this.type } },
        clone() { return rotBySpeedBehavior },
        reset() {}
      }
      behaviorList.push(rotBySpeedBehavior)
    }
  }

  // Emission 模块关闭时：不按 rate 持续发射，也不挂 burst（Unity 里 rate 可能是序列化残留值）。
  const emitOn = modOn('emission')
  const burstCount = Number(emit.burstCount) || 0
  // api bursts[].count=[min,max]（RandomBetweenTwoConstants 整数区间）；vfx 标量 burstCount
  // 只留 max。区间真值在 doc.bursts[].countMin/countMax；缺失时回退旧标量常值。
  const burstTruth: any[] = Array.isArray(doc.bursts) ? doc.bursts : []
  const bursts = emitOn && emit.burst
    ? (burstTruth.length
        ? burstTruth.map((br: any) => {
            const lo = Number(br.countMin)
            const hi = Number(br.countMax)
            // Unity MinMaxCurve：mode 0 Constant 取 constant（缺失回退 max）；
            // 曲线/双常数模式（mode 1/2/3）才在 [min,max] 区间整数采样。
            const bMode = Number(br.mode)
            const bConstant = Number(br.countConstant)
            const countGen = bMode === 0
              ? new Q.ConstantValue(Number.isFinite(bConstant) && bConstant > 0 ? bConstant : hi)
              : Number.isFinite(lo) && Number.isFinite(hi)
                ? new BurstCountGen(lo, hi)
                : new Q.ConstantValue(burstCount)
            return {
              time: Number(br.t ?? emit.burstTime) || 0,
              count: countGen,
              cycle: Number(br.cycles) || 1,
              interval: Number(emit.burstInterval) || 0.1,
              probability: 1
            }
          })
        : burstCount >= 1
          ? [{
              time: Number(emit.burstTime) || 0,
              count: new Q.ConstantValue(burstCount),
              cycle: 1,
              interval: Number(emit.burstInterval) || 0.1,
              probability: 1
            }]
          : [])
    : []

  const tiles = doc.render?.flipbook
  // flipbook 是真图集：交给 quarks 的 uvTile 分块。
  // animate=true 时走「格随生命期翻页」（对应 Unity textureSheetAnimation），
  // 否则每颗粒子随机定格一格。
  const uTile = tiles?.enabled ? Math.max(1, Math.round(tiles.cols || 1)) : 1
  const vTile = tiles?.enabled ? Math.max(1, Math.round(tiles.rows || 1)) : 1
  const tileRand = uTile > 1 || vTile > 1 ? new Q.IntervalValue(0, uTile * vTile - 1) : new Q.ConstantValue(0)

  // quarks 自带的 FrameOverLife 只在 PiecewiseBezier 下生效，且无法「随机行 + 列动画」，
  // 这里补一个真正的 Unity 语义：行随机定住，列随生命期推进（可多循环）。
  const tileAdvance: any = {
    type: 'TileOverLife',
    initialize(p: any) {
      const rows = Math.max(1, vTile)
      p.__tileRow = Math.floor(rnd() * rows)
      p.uvTile = p.__tileRow * uTile
    },
    update(p: any) {
      const cols = Math.max(1, uTile)
      if (cols <= 1) return
      const cycles = Math.max(1, Number(tiles?.cycles) || 1)
      const t = Math.min(1, Math.max(0, p.age / Math.max(1e-4, p.life)))
      const col = Math.floor(((t * cycles) % 1) * cols)
      p.uvTile = (p.__tileRow || 0) * cols + Math.min(cols - 1, col)
    },
    frameUpdate() {},
    toJSON() { return { type: 'TileOverLife', cols: uTile, rows: vTile, cycles: Number(tiles?.cycles) || 1 } },
    clone() { return tileAdvance },
    reset() {}
  }
  // Unity Texture Sheet Animation：api dump 的 frameOverTime / startFrame 都是归一化 [0,1] 相位
  // （全库 4676 个启用 TAS 的系统无任何 >1 取值），不是帧号。旧实现直接 `floor(startFrame)` 会把
  // [0,0.9999] 随机起始帧全压成第 0 帧，并把 frameOverTime 只映射到列，导致 5×5 WholeSheet
  // 实际只播一行的 5 帧。这里按 Unity 语义换算成帧索引：
  //   WholeSheet  → 相位 × 总帧数（cols×rows），rowMode 不参与（Unity 手册：仅 SingleRow 生效）；
  //   SingleRow   → 相位 × 列数，再加 rowMode 选定的行偏移。
  const tasTrack = modOn('tas') ? live('tas.frameOverTime') : null
  const tasStart = live('tas.startFrame')
  const tasColsT = live('tas.numTilesX')
  const tasRowsT = live('tas.numTilesY')
  const tasCycleT = live('tas.cycleCount')
  const tasRowModeT = live('tas.rowMode')
  const tasRowIdxT = live('tas.rowIndex')
  const tasFpsT = live('tas.fps')
  const tasSpeedRange = scalarArr(live('tas.speedRange'), [0, 1])
  const tasCols = tasColsT ? Math.max(1, Math.round(scalarNum(tasColsT, uTile))) : uTile
  const tasRows = tasRowsT ? Math.max(1, Math.round(scalarNum(tasRowsT, vTile))) : vTile
  const tasCycle = Math.max(1, scalarNum(tasCycleT, 1))
  const tasWholeSheet = String((tiles as any)?.animation || 'WholeSheet') !== 'SingleRow'
  const tasRowMode = tasRowModeT ? String(tasRowModeT.constants?.constant ?? 'Random') : 'Random'
  const tasRowIndex = Math.max(0, Math.round(scalarNum(tasRowIdxT, 0)))
  const tasFps = Math.max(1, scalarNum(tasFpsT, Number(tiles?.fps) || 30))
  if (tasTrack && tiles?.enabled && (tasCols > 1 || tasRows > 1)) {
    const tasBehavior: any = {
      type: 'TasFrameOverTime',
      slot: 0,
      startSlot: 0,
      row: 0,
      initialize(p: any) {
        this.slot = rnd()
        this.startSlot = rnd()
        // rowMode 仅在 SingleRow 下生效：Random 每粒子随机行；Index 固定 rowIndex；None 取第 0 行。
        if (tasWholeSheet) this.row = 0
        else if (tasRowMode === 'Index') this.row = Math.min(tasRows - 1, tasRowIndex)
        else if (tasRowMode === 'None') this.row = 0
        else this.row = Math.floor(rnd() * tasRows)
      },
      update(p: any) {
        const t = lifeT(p)
        const total = tasCols * tasRows
        const span = tasWholeSheet ? total : tasCols
        const f = clamp01(evalMinMax(tasTrack, t, this.slot))
        const start = clamp01(tasStart ? evalMinMax(tasStart, t, this.startSlot) : 0)
        // 起始相位 + 归一化的帧推进，取模后换算到 [0, span-1] 的整数帧。
        const phase = (start + f * tasCycle) % 1
        const idx = Math.min(span - 1, Math.max(0, Math.floor(phase * span)))
        const frame = Math.min(total - 1, this.row * tasCols + idx)
        p.uvTile = frame
      },
      frameUpdate() {},
      toJSON() { return { type: this.type, cols: tasCols, rows: tasRows, cycle: tasCycle, animation: tasWholeSheet ? 'WholeSheet' : 'SingleRow', rowMode: tasRowMode, fps: tasFps, speedRange: tasSpeedRange } },
      clone() { return tasBehavior },
      reset() {}
    }
    behaviorList.push(tasBehavior)
  } else if (tiles?.enabled && tiles.animate && (uTile > 1 || vTile > 1)) {
    behaviorList.push(tileAdvance)
  }

  // Unity m_Pivot → quarks 面片锚点（0.5 居中，0 = 左下角）。
  // 缺省不传，等价于居中，保持全库既有画面不变。
  const pivot = (doc.render as any)?.pivot as [number, number] | undefined
  const pivotOk = Array.isArray(pivot) && (Math.abs(pivot[0] - 0.5) > 1e-4 || Math.abs(pivot[1] - 0.5) > 1e-4)
  // Unity ParticleSystemRenderer：align = RenderAlignment 枚举值（ParticleSystemRenderSpace）；
  // sortingFudge 是排序偏置；lengthScale 沿长度轴拉伸；velocityScale 沿速度方向拉伸。
  // 探针未导出时用 Unity 官方默认值：align=View(0)、sortingFudge=0、lengthScale=1、velocityScale=0。
  const sortingFudge = Number(doc.render?.sortingFudge) || 0
  const lengthScale = rendererLengthScale(doc)
  const velocityScale = Number(doc.render?.velocityScale) || 0
  // r56 排查：unity-api 2194 预设完全无 velocityScale 字段（0 命中），Shader 也无 SpeedStretched 模式；
  // 全量阻塞，不是我方漏接，见 L1357 注释。暂 void 留痕待将来数据侧/Shader 补齐。
  void velocityScale

  // View(0)/Facing(3) 必须逐帧跟相机/速度：初始化朝向由 alignEmitter 落一次，
  // 这里再挂一个每帧 behavior 重写粒子旋转，避免相机转后网格停留在旧朝向上。
  // r43 缺口 25：Velocity(4) 在 r42 漏挂。这几层 startSpeed=0、速度由 velocityOL
  // 逐帧给出，alignEmitter 初始化时 moving=false 只落单位四元数，之后网格永远保持
  // 原生竖直姿态（rock_pulsing_wall idx3/6/11 的 SM_Rock_08 竖直灰块）。
  // `?legacyMeshDecal=1` 时不挂此 behavior，完整回退 r42 行为。
  const meshCameraAlign = renderMode === Q.RenderMode.Mesh &&
    (align === ALIGN_VIEW || align === ALIGN_FACING ||
      (align === ALIGN_VELOCITY && !LEGACY_MESH_DECAL))
  if (meshCameraAlign) {
    const camQ = opts.cameraQuaternion
    const billboard: any = {
      type: 'CameraAlign',
      initialize() {},
      update(p: any) {
        if (align === ALIGN_VELOCITY) applyMeshVelocityAlign(p)
        else applyAlignRotation(p, align, camQ ? camQ() : null, false)
      },
      frameUpdate() {},
      toJSON() { return { type: 'CameraAlign', align } },
      clone() { return billboard },
      reset() {}
    }
    behaviorList.push(billboard)
  }

  const legacyStartRotation = new Q.IntervalValue(
    ((Number(doc.spin?.angleMin) || 0) * Math.PI) / 180,
    ((Number(doc.spin?.angleMax) || 0) * Math.PI) / 180
  )
  let startRotation: any = legacyStartRotation
  if (
    !LEGACY_START_ROTATION_3D &&
    renderMode === Q.RenderMode.Mesh &&
    doc.startRotation3D === true
  ) {
    const rx = live('startRotation.x')
    const ry = live('startRotation.y')
    const rz = live('startRotation.z')
    // Unity Quaternion.Euler 按 Z→X→Y 复合；左手系到 three 时 X/Z 轴角取反。
    // Curve → PiecewiseBezier、TwoCurves → LerpCurvesGenerator（per-particle slot 在 spawn 时固定）。
    // legacyEulerCurveAxes=1 回退旧行为：Curve/TwoCurves 命中就完整保留旧路径。

    /** 把 CurveTrackAnim.keys（已排序）转成 vendor PiecewiseBezier，控制点 Y 已乘 hand。 */
    const curveToPiecewiseBezier = (
      keys: { t: number; v: number; inT: number; outT: number; inW?: number; outW?: number; weightedMode?: number }[],
      hand: number
    ): Q.PiecewiseBezier => {
      if (!keys || keys.length === 0) return new Q.PiecewiseBezier()
      const sorted = keys.slice().sort((a, b) => a.t - b.t)
      // 单键 → PiecewiseBezier 只需要一段：startX=0, endX=1, Bezier(p0,p1,p2,p3) 全等于 v*hand
      if (sorted.length === 1) {
        const v = sorted[0].v * hand
        return new Q.PiecewiseBezier([[new Q.Bezier(v, v, v, v), 0]])
      }
      const segments: [Q.Bezier, number][] = []
      for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i]
        const b = sorted[i + 1]
        const dx = b.t - a.t
        if (dx < 1e-6) continue
        const weightedOut = (a.weightedMode ?? 0) !== 0
        const weightedIn = (b.weightedMode ?? 0) !== 0
        const w0: number = weightedOut && (a.outW ?? 0) > 0 ? (a.outW as number) : 1 / 3
        const w1: number = weightedIn && (b.inW ?? 0) > 0 ? (b.inW as number) : 1 / 3
        // 控制点 Y（同 curves.ts evalAnimCurve 公式）：c1.y = a.v + w0·dx·outT, c2.y = b.v - w1·dx·inT
        const c1y = (a.v + w0 * dx * a.outT) * hand
        const c2y = (b.v - w1 * dx * b.inT) * hand
        segments.push([new Q.Bezier(a.v * hand, c1y, c2y, b.v * hand), a.t])
      }
      // 最后一段的 endX 由 PiecewiseFunction 自动取 1（若 startX < 1）
      if (segments.length === 0) {
        const v = sorted[0].v * hand
        return new Q.PiecewiseBezier([[new Q.Bezier(v, v, v, v), 0]])
      }
      return new Q.PiecewiseBezier(segments)
    }

    /** TwoCurves 模式：spawn 时 roll slot（存 GeneratorMemory），每帧 lerp min/max 曲线并乘 hand。 */
    class LerpCurvesGenerator {
      type: 'function' = 'function'
      indexCount = -1
      constructor(private track: CurveTrack, private hand: number) {}
      startGen(memory: any): void {
        this.indexCount = memory.length
        memory.push(rnd())
      }
      genValue(memory: any, t: number): number {
        const slot = this.indexCount >= 0 ? memory[this.indexCount] : rnd()
        return evalMinMax(this.track, clamp01(t), slot) * this.hand
      }
      toJSON(): any { return { type: 'LerpCurves' } }
      clone(): LerpCurvesGenerator { return new LerpCurvesGenerator(this.track, this.hand) }
    }

    const axis = (track: CurveTrack | null, hand: number): any => {
      if (!track) return new Q.ConstantValue(0)
      if (track.mode === 'Constant') return new Q.ConstantValue(evalMinMax(track, 0, 0) * hand)
      if (track.mode === 'TwoConstants') {
        return new Q.IntervalValue(evalMinMax(track, 0, 0) * hand, evalMinMax(track, 0, 1) * hand)
      }
      if (LEGACY_EULER_CURVE_AXES) return null
      if (track.mode === 'Curve') {
        const keys = track.max?.keys ?? track.min?.keys
        if (!keys || keys.length === 0) return new Q.ConstantValue(0)
        return curveToPiecewiseBezier(keys, hand)
      }
      if (track.mode === 'TwoCurves') {
        const lo = track.min?.keys
        const hi = track.max?.keys
        if ((!lo || lo.length === 0) && (!hi || hi.length === 0)) return new Q.ConstantValue(0)
        return new LerpCurvesGenerator(track, hand)
      }
      return null
    }
    if (rx || ry || rz) {
      const gx = axis(rx, HAND_X)
      const gy = axis(ry, 1)
      const gz = axis(rz, HAND_X)
      if (gx && gy && gz) startRotation = new Q.EulerGenerator(gx, gy, gz, 'ZXY')
      else if (LEGACY_EULER_CURVE_AXES) {
        // legacy 模式：任一轴返回 null 就完整保留旧的单标量随机旋转
      }
    }
  }

  const system = new Q.ParticleSystem({
    duration: Math.max(0.1, Number(doc.emission?.duration) || Number(doc.emission?.lifetimeMax) || 1),
    looping: !!emit.loop,
    prewarm: false,
    shape: poseEmitter(flattenShape(alignEmitter(emitterOf(doc), align, opts.cameraQuaternion ?? null), doc), doc),
    startLife: new Q.IntervalValue(lifetimeMin, lifetimeMax),
    startSpeed: new Q.IntervalValue(Number(motion.speedMin) || 0, Number(motion.speedMax) || 0),
    // r79 / P2-8 本体：Unity StretchedBillBoard 的渲染长轴只认「发射初速」，Velocity-over-Lifetime
    // 叠加出来的速度不参与方向判定。QuadProbe 实证 holy idx4：Unity 端 `vel=(0,0,0)`、quad 长轴
    // 恰好世界 -Z、长 20.342（=sizeY×lengthScale）；我方因 velocityOL（z∈[0,0.11]）速度 0.011
    // 越过 EPS，长轴翻成 +Z（朝相机）、20.34 长度顶到近裁面 → bbox 0.315×0.448 出画。
    // 系统 startSpeed 全 0 ⇒ 渲染侧固定按零速分支画（见 SpriteBatch 的 uStretchZeroSpeed）。
    stretchZeroSpeed:
      renderMode === Q.RenderMode.StretchedBillBoard &&
      !(Number(motion.speedMin) || Number(motion.speedMax)),
    startRotation,
    startSize: new Q.Vector3Function(
      [sizeXGen, sizeYGen, sizeZGen][sizeAxisPerm[0]],
      [sizeXGen, sizeYGen, sizeZGen][sizeAxisPerm[1]],
      [sizeXGen, sizeYGen, sizeZGen][sizeAxisPerm[2]]
    ),
    // startColor MinMaxGradient：mode 0/1/2/3/4 按 Unity 语义走 seed 化随机槽（见 startColorGen）。
    startColor: startColorGen(doc),
    emissionOverTime: new Q.ConstantValue(emitOn ? Math.max(0, Number(emit.rate) || 0) : 0),
    emissionOverDistance: new Q.ConstantValue(0),
    emissionBursts: bursts,
    startTileIndex: tiles?.enabled && (tiles.animate || tasTrack) ? new Q.ConstantValue(0) : tileRand,
    behaviors: behaviorList,
    renderMode,
    rendererEmitterSettings,
    worldSpace: trailsGate ? trailWorldSpace : undefined,
    material,
    uTileCount: uTile,
    vTileCount: vTile,
    pivot: pivotOk ? [pivot![0], pivot![1]] : undefined,
    // Unity UberFXSG：_USESOFTALPHA keyword 门控 + f_SoftFadeFactor 作为深度淡出 bias。
    // HLSL: fade = clamp((sceneDepth_eye - particleZ_eye) / max(0, _SoftFadeFactor), 0, 1)。
    // quarks: fade = saturate(invFade * ((viewDepth - nearFade) - linearDepth))，
    //   invFade = 1/(farFade - nearFade)。取 nearFade=0 / farFade=softFade 得同式。
    // softFade<=0 或 keyword 关闭时禁用（bias<=0 在 Unity 侧也退化为 fade→1）。
    // 引擎侧只在拿到有效 depthTexture 后才 setDepthTexture；无深度源时引擎会强制关掉本开关。
    softParticles: !SOFT_OFF && softFade > 0 && useSoftAlpha,
    softNearFade: 0,
    softFarFade: softFade > 0 ? softFade : 1
  })
  // r91：rate-over-time 进位口径对齐 Unity（累加到 1 才生 = floor；上游 quarks 是 ceil，
  // 会在第一个 tick 就生一片 ⇒ 每个采样时刻恒多一片）。`?legacyEmitCeil=1` 回退。
  ;(system as any).emitUseCeil = LEGACY_EMIT_CEIL
  // restart/seek 重放时把该系统的流重置回初始位置，保证同一帧两次 seek 序列一致。
  // r68 · #6 space=World/Local：把 emitter 挂给所有 behavior，space=0(Local) 时可拿世界四元数把
  // 局部速度/力向量转到世界轴（p.velocity 是世界坐标，Unity Local 空间速度是发射器局部轴方向）。
  for (const b of behaviorList) {
    if (b && typeof b === 'object') b.emitter = system.emitter
  }
  const origRestart = system.restart.bind(system)
  system.restart = () => {
    resetStream(streamKey)
    origRestart()
  }
  ;(system as any).__streamKey = streamKey
  // 运行时 ↔ vfx 对象树多重兜底身份：回读计数/归因时按 doc.id → __streamKey → 贴图 id → 系统路径匹配。
  ;(system as any).__docId = doc.id || null
  ;(system as any).__docName = doc.name || null
  ;(system as any).__texId = (doc.render && doc.render.textureId) || (doc.mat && doc.mat.textureId) || null
  ;(system as any).__goPath = doc.goPath || null
  system.particleNum = 0

  // Unity Custom Data 的 Custom1 → uv0.zw 逐粒子曲线（颜色亮度乘子 / erosion 驱动）。
  // 没有 Custom1 的系统不挂表，BaseSpriteBatch 写 (0,0)：×1 且 erosion 窗口落在噪声下界之外（不抠形）。
  const c1Baked = bakeCustom1((doc as AnyDoc).custom1)
  if (c1Baked) (system as any).uberfxCustom1 = c1Baked

  // Trails 能力留痕：已接（widthOverTrail 曲线 / inheritParticleColor 跟随粒子色 / lifetime
  // → 样本数 / textureMode=Stretch / worldSpace / ribbonCount=1 单条）；逐条缺口与需改的
  // vendor 文件见 docs/unity-semantics-map.md §14.5.2。未接字段不假装生效。
  ;(system as any).__trails = trailsGate
    ? {
        mode: trailsCfg.mode,
        ratio: trailsCfg.ratio,
        ribbonCount: trailsCfg.ribbonCount,
        textureMode: trailsCfg.textureMode,
        worldSpace: trailWorldSpace,
        inheritParticleColor: !!trailsCfg.inheritParticleColor,
        minVertexDistance: trailsCfg.minVertexDistance,
        textureScale: trailsCfg.textureScale,
        samples: trailSamples,
        hasColorOverTrail: !!trailColorT,
        hasColorOverLifetime: !!trailColorLifeT
      }
    : null

  if (renderMode === Q.RenderMode.Mesh && (doc.render?.meshAsset || doc.render?.meshGuid)) {
    const resolveKey = doc.render.meshGuid || doc.render.meshAsset
    const raw = (getMesh as any)(resolveKey) as THREE.BufferGeometry | undefined
    if (raw) {
      // quarks 的 Mesh 模式也是实例化几何，直接用包内 FBX 网格；
      // 几何均匀缩放 = meshBounds 最大轴（世界单位，缺失按 1），粒子 size 在 startSize 上再乘；
      // lengthScale 沿长度轴拉伸、pivot 按归一化中心偏移，均来自 Unity Renderer 字段。
      const pivot3 = Array.isArray(pivot) ? [pivot[0] ?? 0, pivot[1] ?? 0, 0] : undefined
      const b = (doc.render as any)?.meshBounds
      const boundsSize = b ? (b.worldSize || b.size) : null
      // Local 对齐层：网格二进制的原生薄轴才是运行时朝向真值（如 UV_Distorted_PolarCords
      // 的 bbox 是 XZ 水平面），api 的 meshBounds 把这些平面统一记成 XY（薄轴 Z）。
      // 若再按 meshBounds 做轴置换，Unity 里躺平的符文环会被立成正对相机的正圆。
      const nativeAxisBounds = fixedFacing ? null : boundsSize
      // Unity 的 lengthScale 只在 RenderMode=Stretch 生效；这些层原生是 Billboard
      // （只是用 Mesh 载体还原 Local 对齐），套上 lengthScale 会把长轴再拉 3 倍。
      // 同理 Unity 粒子 size 是直径，meshBounds.size=[2,2,0] 对应 [-1,1] 的半宽 1；
      // 直接用最大轴 2 会把环放大一倍（实测 bboxW .9756 vs Unity .4482）。
      // r43 缺口 25：Unity ParticleSystemRenderer.lengthScale 只在 RenderMode=Stretch
      // 生效（上面已对 fixedFacing 层确立）；align=Velocity 的原生 mode=4 Mesh 层，
      // 网格姿态已由速度方向决定（见 applyMeshVelocityAlign），lengthScale 不该再沿
      // Z 轴拉一次（transformedMesh 的 clone.scale(uniform, uniform, uniform*ls)）——
      // SM_Rock_08 的长度轴是 +Y，这一步把尺寸链彻底错位。
      // 判据特意锁在 align=Velocity：其它 Mesh 层（含 r31 的 rune 环、全库 3558 个
      // lengthScale≠1 的 Mesh 层）保持 r42 行为不变。`?legacyMeshDecal=1` 回退。
      const nativeMeshDecal = renderMode0 === Q.RenderMode.Mesh && align === ALIGN_VELOCITY
      // r53 / ROADMAP P1-5：Unity 探针导出的 meshBounds 是「已含 pivot 锚点」的运行时
      // 包围盒真值。pivot.z≠0 表示长度轴上有锚点；此时 transformedMesh 的 lengthScale
      // 沿 Z 拉伸与 (pivot-0.5) 三轴平移都会重复计数（idx12 被沿 X 推走 -1.3657、
      // 沿 Z 再拉 2 倍，紧凑线圈变 3 条大 S 飘带）。改为按 meshBounds.size 逐轴缩放 +
      // 平移到 meshBounds.min，输出几何与 Unity 运行时包围盒逐项吻合。
      // 收窄到「原生 Mesh + Local/World + 完整 meshBounds + pivot.z≠0」的 103 层，
      // 其余 2800+ 层保持 r42 行为；`?legacyMeshLocalBounds=1` 精确回退。
      const pvZ = Array.isArray(pivot) ? Number((pivot as any)[2] ?? 0) : 0
      const useUnityBounds = !LEGACY_MESH_LOCAL_BOUNDS
        && renderMode0 === Q.RenderMode.Mesh
        && !fixedFacing
        && (align === ALIGN_LOCAL || align === ALIGN_WORLD)
        && pvZ !== 0
        && !!b
      const boundsGeo = useUnityBounds ? alignedToUnityBounds(raw, b) : null
      ;(system as any).rendererSettings.instancingGeometry = boundsGeo || transformedMesh(
        raw,
        fixedFacing ? meshBoundsMaxAxis(doc.render) / 2 : meshBoundsMaxAxis(doc.render),
        (fixedFacing || (nativeMeshDecal && !LEGACY_MESH_DECAL)) ? 1 : lengthScale,
        pivot3,
        nativeAxisBounds
      )
      ;(material as any).side = THREE.DoubleSide
    }
  }

  // Unity sortingFudge：粒子排序偏置，这里落到 quarks 系统渲染顺序上（深度/绘制次序偏置）。
  if (sortingFudge) system.renderOrder = sortingFudge

  const object = new THREE.Group()
  const t = doc.transform || {}
  // r67 · P0-2 手性：物体 position.x 取反（与相机 X 取反同口径，见 HAND_X 注释）
  object.position.set((t.position?.[0] || 0) * HAND_X, t.position?.[1] || 0, t.position?.[2] || 0)
  object.scale.set(t.scale?.[0] || 1, t.scale?.[1] || 1, t.scale?.[2] || 1)
  // Unity Transform.localEulerAngles 的组合顺序是 ZXY（先绕 Z，再 X，再 Y），
  // three 默认的 XYZ 会把非 0/180 的复合旋转乘反（尤其 Local 对齐层的朝向）。
  // api dump 的 localRot 来自 localEulerAngles，这里必须按 ZXY 还原。
  // r67 · P0-2 手性：旋转用 ZXY 顺序，绕 Y 的旋转 θ 在右手系需用 -θ 才能在镜像画面里对齐 Unity。
  // three.set 'ZXY' 时的 X/Y/Z 参数就是欧拉角 X/Y/Z，所以直接把 X/Y 取反（绕轴翻转）：
  object.rotation.set(
    ((t.rotation?.[0] || 0) * Math.PI / 180) * HAND_X,    // 绕 X 轴旋转 → 翻转
    ((t.rotation?.[1] || 0) * Math.PI / 180),              // 绕 Y 轴旋转 → 不翻（ZXY 顺序下 Y 在最后，X 翻了后 Y 自然对齐）
    ((t.rotation?.[2] || 0) * Math.PI / 180) * HAND_X,    // 绕 Z 轴旋转 → 翻转
    'ZXY'
  )
  object.add(system.emitter)

  // quarks 系统自身按自己的时长计时；外部统一按编辑器时间轴驱动
  system.duration = Math.max(0.1, Number(emit.duration) || Number(emit.lifetimeMax) || 1)
  if (opts.maxParticles) (system as any).rendererSettings.maxParticle = opts.maxParticles

  // 调试采样用：把对象名/对象 id 挂到 quarks 系统上，便于运行时按层遍历粒子姿态
  ;(system as any).__docName = doc.name
  ;(system as any).__docId = doc.id

  return {
    system,
    object,
    ticks: () => void 0,
    noDraw
  }
}

export { Q as Quarks }
