// FastVFX 数据模型：浏览器与 Godot 共用同一套语义
export type Vec3 = [number, number, number]

export interface CurvePoint {
  t: number // 0..1
  v: number
}

export interface Curve {
  points: CurvePoint[]
}

export interface ColorStop {
  t: number // 0..1（对齐 Unity gradient 色键/alpha 键 ctime）
  color: string // #rrggbb
  a?: number // 0..1，生命内透明度（缺省 1）
  k?: number // HDR 峰值倍率（缺省 1）
}

export interface Gradient {
  stops: ColorStop[]
}

export interface Transform {
  position: Vec3
  rotation: Vec3 // 欧拉角，单位度，XYZ 顺序
  scale: Vec3
}

export type BlendMode = 'additive' | 'alpha' | 'multiply'
export type ShapeKind =
  | 'point'
  | 'sphere'
  | 'box'
  | 'cone'
  | 'circle'
  | 'ring'
  | 'hemisphere'
  | 'singleSidedEdge'
  | 'rectangle'
  | 'donut'

export interface EmissionSettings {
  rate: number
  /** Unity Start Delay（秒）：整个系统的起爆延迟 */
  delay?: number // 每秒发射数
  duration: number // 0 = 持续
  loop: boolean
  burst: boolean
  burstCount: number
  burstInterval: number
  lifetimeMin: number
  lifetimeMax: number
  shape: ShapeKind
  radius: number
  size: Vec3 // box 尺寸（YAML 遗留回退值）
  coneAngle: number
  surface: boolean // 只在球面/表面发射
  /** Unity Shape.arc，角度制 0..360；arc 扇区之外不出粒子 */
  arc?: number
  /** 历史字段名，等同 arc（apply-api 同时写两个别名） */
  spread?: number
  /** Unity Shape.radiusThickness：1=体积填充，0=只在表面 */
  radiusThickness?: number
  /** Unity Shape.scale：椭球压扁因子（球/锥/半球/圆/环），或 Rectangle/Box 的完整尺寸 */
  shapeScale?: Vec3
  /** Unity Shape position（本地平移，世界/本地以 simSpace 为准），ShapeModule 变换末段 translate */
  shapePosition?: Vec3
  /** Unity Shape rotation（欧拉角，度），ShapeModule 中段旋转 */
  shapeRotation?: Vec3
  /** Unity Shape.length（Edge 线段长度 / 锥高等）；探针未导出时为 null */
  length?: number | null
  /** Unity Arc Mode：0 Random / 1 Loop / 2 Ping-Pong / 3 BurstSpread；缺省 null */
  arcMode?: number | null
  /** Unity Donut 环管半径（探针未导出时由消费端用默认值） */
  donutRadius?: number | null
  /** Unity Normal Direction（0..1，billboard 光照法线偏向），官方默认 1 */
  normalDirection?: number | null
  /** Unity Max Particles（探针直拷，只读留痕） */
  maxParticles?: number
}

export interface MotionSettings {
  speedMin: number
  speedMax: number
  direction: Vec3
  spread: number // 度
  gravity: Vec3
  damping: number
  turbulence: number
  turbulenceScale: number
  radial: number // 沿形状法线向外的附加速度
  swirl: number // 绕 Y 轴旋转速度
}

export interface SpinSettings {
  angleMin: number
  angleMax: number
  speedMin: number
  speedMax: number
  align: number // 0..1 朝向速度方向
  stretch: number // 沿速度方向拉长倍率
}

/** 子发射：本发射器的粒子消亡 / 触地时，向另一个发射器注入粒子 */
export interface SubEmitSettings {
  enabled: boolean
  targetId: string // 目标粒子对象 id
  trigger: 'death' | 'ground' // 寿命结束 / 触地
  count: number // 每次触发注入的粒子数
  inherit: number // 0..1，继承父粒子的速度比例
  spread: number // 度，注入方向的随机扩散
}

export interface ParticleRenderSettings {
  textureId: string
  blend: BlendMode
  maxCount: number
  opacity: number
  fadeIn: number // 生命周期占比
  fadeOut: number
  /** billboard = 面向相机的贴片；mesh = 实例化实体几何（碎石/方块/晶体）
   * flat = 水平躺地的贴花片（Unity 的 Ground / Decal 类），不朝相机
   * stretch = Unity 的 StretchedBillboard：长度轴沿速度拉伸（r269 起与 billboard 分开记录） */
  mode?: 'billboard' | 'mesh' | 'stretch'
  /** Unity Render Mode：horizontal = 水平躺地，vertical = 竖直绕 Y 轴朝相机 */
  orient?: 'billboard' | 'flat' | 'vertical'
  /** Render Mode = None：只画 Trail，本体不渲染 */
  hidden?: boolean
  meshGeo?: MeshParticleGeo
  /** Unity 包内网格名：设置后按真实 FBX 几何实例化（优先于 meshGeo） */
  meshAsset?: string
  /**
   * Unity 探针导出的网格原生包围盒（世界单位）。几何已被归一到 1 单位，
   * 实例缩放取包围盒最大轴尺寸 × 粒子 size；字段缺失时按 1 渲染，不猜系数。
   */
  meshBounds?: {
    size?: [number, number, number]
    center?: [number, number, number]
    worldSize?: [number, number, number]
  }
  /** Unity ParticleSystemRenderer RenderAlignment（ParticleSystemRenderSpace）：0 View / 1 World / 2 Local / 3 Facing / 4 Velocity */
  align?: number
  /** 对齐枚举名（探针导出 alignmentName 时回填；缺省时按数值映射） */
  alignName?: string
  /** Unity sortingFudge：粒子排序偏置（渲染顺序/深度偏置） */
  sortingFudge?: number
  /** Unity lengthScale：沿网格长度轴（本地 Z）拉伸倍率，默认 1 */
  lengthScale?: number
  /** Unity velocityScale：沿速度方向拉伸倍率，默认 0 */
  velocityScale?: number
  /** Unity Normal Direction：billboard 光照法线偏向 0..1，默认 1（探针未导出时的官方默认） */
  normalDirection?: number
  /** Unity 网格 GUID（trace 用，几何名由 meshAsset 解析） */
  meshGuid?: string
  /** Unity 探针导出的网格原名（只读留痕，api render.mesh） */
  mesh?: string | null
  /** Unity ParticleSystemRenderer.mode 原始数值（只读留痕，api render.mode） */
  unityMode?: number
  /** Unity 渲染器 pivot（本地偏移，只读留痕，api render.pivot） */
  pivot?: Vec3
  /** Unity 材质 _MainTex_ST：贴图平铺与偏移（atlas 选图） */
  uvScale?: [number, number]
  uvOffset?: [number, number]
  /** Unity startSize 的 Y/Z 相对 X 的比例（长条贴片靠它保持形状） */
  sizeAspect?: [number, number]
  /** 序列帧：贴图按 cols×rows 网格等分，随生命进度播放 */
  flipbook?: FlipbookSettings
}

export type MeshParticleGeo =
  | 'shard'
  | 'box'
  | 'crystal'
  | 'rock'
  // Unity 内建网格（guid 全 0）的近似几何
  | 'sphere'
  | 'plane'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'ring'
  | 'disc'
  | 'hemisphere'

export interface FlipbookSettings {
  enabled: boolean
  cols: number
  rows: number
  /** 播完后保持末帧（true）还是按每帧保持时间循环（false 时按 fps 循环） */
  holdLast: boolean
  fps: number // holdLast=false 时的播放速度
  /** Unity TAS cycleCount：生命期内动画循环次数 */
  cycles?: number
  /** Unity TAS animation：WholeSheet 逐整张图集推进，SingleRow 在选定行内推进 */
  animation?: string
  /** Unity TAS timeMode：Lifetime / Speed / FPS */
  timeMode?: string
}

/**
 * Velocity over Lifetime：世界坐标下的附加速度（单位 m/s），按生命进度 0..1 采样。
 * 对应 Unity 的 Velocity over Lifetime 三个轴曲线，与初速叠加后直接作用在位移上。
 */
export interface VelocityOverLife {
  enabled: boolean
  x: Curve
  y: Curve
  z: Curve
}

/** Unity Noise 模块的分层噪声：多倍频程连续噪声，按频率与滚动速度驱动速度扰动 */
export interface NoiseSettings {
  enabled: boolean
  strength: number // m/s，扰动强度
  frequency: number // 空间频率，越大越碎
  scroll: number // 随时间滚动的速度
  damping: number // 0..1，把扰动速度往回收，避免越吹越远
  octaves: number // 1..4 层
}

export interface CollisionSettings {  enabled: boolean
  /** 碰撞面高度（世界 y） */
  floor: number
  /** 法向速度反弹系数 0..1 */
  bounce: number
  /** 切向速度保留（1 = 无摩擦） */
  friction: number
  /** 撞地直接消亡，而不是反弹 */
  kill: boolean
}

/** Unity 模块开关（探针 `modules` / `moduleEnabled` 汇总）；探针未导出的键为 undefined */
export interface ModuleFlags {
  emission?: boolean
  shape?: boolean
  colorOverLifetime?: boolean
  sizeOverLifetime?: boolean
  rotationOverLifetime?: boolean
  velocityOverLifetime?: boolean
  forceOverLifetime?: boolean
  limitVelocityOverLifetime?: boolean
  noise?: boolean
  trails?: boolean
  textureSheetAnimation?: boolean
  rotationBySpeed?: boolean
  sizeBySpeed?: boolean
  colorBySpeed?: boolean
}

/** tracks 单条 AnimationCurve 轨（rich minCurve/maxCurve 原样，含切线权重） */
export interface CurveTrackAnim {
  length: number
  preWrap: number
  postWrap: number
  keys: { t: number; v: number; inT: number; outT: number; inW: number; outW: number; weightedMode?: number }[]
}

/** tracks 渐变轨（rich gradient / gradientMin / gradientMax 原样） */
export interface CurveTrackGradient {
  colorKeys: { t: number; r: number; g: number; b: number; a: number }[]
  alphaKeys: { t: number; a: number }[]
  mode: string
  colorSpace: string
}

export type CurveTrackKind = 'minmax' | 'gradient' | 'constant' | 'random'
export type CurveTrackSource = 'api' | 'derived' | 'export-missing'

/**
 * Unity 探针原始轨道（只读留痕）：MinMaxCurve min/max 双轨 + MinMaxGradient 双组键 + 模块开关。
 * 与渲染用派生 LUT（sizeCurve / overLife.* / sizeOL.keys / colorOL.grad）并存，互不覆盖。
 */
export interface CurveTrack {
  key: string
  label: string
  module: string | null
  enabled: boolean | null
  api: string
  mode: string | null
  kind: CurveTrackKind
  multiplier: number
  min?: CurveTrackAnim | null
  max?: CurveTrackAnim | null
  gradient?: CurveTrackGradient | null
  gradientMin?: CurveTrackGradient | null
  gradientMax?: CurveTrackGradient | null
  constants?: {
    constant: number | number[] | boolean | string | null
    constantMin: number | number[] | boolean | string | null
    constantMax: number | number[] | boolean | string | null
  }
  source: CurveTrackSource
  note?: string
}

/** Unity Trails 模块标量/枚举设置；曲线/渐变轨经 trackKey 指针引用 tracks，不复制数值 */
export interface ParticleTrailsConfig {
  enabled: boolean
  mode: string | null
  ratio: number | null
  ribbonCount: number | null
  minVertexDistance: number | null
  textureMode: string | null
  textureScale: [number, number]
  worldSpace: boolean
  dieWithParticles: boolean
  sizeAffectsWidth: boolean
  sizeAffectsLifetime: boolean
  inheritParticleColor: boolean
  attachRibbonsToTransform: boolean
  generateLightingData: boolean
  lifetime: { trackKey: string }
  widthOverTrail: { trackKey: string }
  colorOverTrail: { trackKey: string }
  colorOverLifetime: { trackKey: string }
}

/**
 * Unity MinMaxCurve 的紧凑真值（Custom Data 用）：mode + 常数/区间 + 曲线键 + 倍率。
 * 曲线键是 4 元组 [t, v, inT, outT]：
 *   t 是归一化寿命（0~1），v 是键值，inT/outT 是 Hermite 切线（缺省 0，此时回退线性）。
 */
export interface Custom1Component {
  mode: string
  constant: number
  constantMin: number
  constantMax: number
  multiplier: number
  keys: number[][]
  /** TwoCurves 的第二条键（maxCurve）；其它模式为 null */
  keysMax?: number[][] | null
}

/** Unity Custom Data 模块 Custom1 四分量（只有 x/y 进 UberFXSG 的渲染链，z/w 留痕） */
export interface Custom1Track {
  enabled: boolean
  numComponents: number
  /** Custom1.x → 颜色链 `×(uv0.z + 1)` */
  x: Custom1Component
  /** Custom1.y → erosion 阈值 `remap(uv0.w − 1)` */
  y: Custom1Component
  z?: Custom1Component
  w?: Custom1Component
}

export interface ParticleDoc {
  id: string
  kind: 'particles'
  name: string
  visible: boolean
  /** Unity 原生轨道（只读真值）：AnimationCurve 四元组 k 帧 + Gradient 双组键 */
  overLife?: {
    size?: { mode: number; mult: number; keys: number[][] } | null
    color?: { mode: number; colorKeys: number[][]; alphaKeys: number[][] } | null
    rot?: { mode: number; mult: number; keys: number[][] } | null
  }
  /** Unity 模块开关汇总（只读） */
  modules?: ModuleFlags
  /** rich 曲线/渐变完整轨道（只读留痕），未被渲染派生字段覆盖 */
  tracks?: CurveTrack[]
  /** Unity Trails 模块标量/枚举设置；曲线/渐变轨经 trackKey 指针引用 tracks；探针未落盘时缺省，面板显示待数据落地 */
  trails?: ParticleTrailsConfig
  /** Unity 材质的 UberFXSG 参数（通道掩码 / 色带 / 裁剪 / Fresnel / UV 滚动 / 混合因子） */
  mat?: Record<string, any>
  /** Unity 的 main.startColor（常量 / 两款 / 渐变） */
  startColor?: Record<string, any>
  /** Unity 的 colorOverLifetime 渐变原文（c=颜色键，a=透明度键） */
  colorLife?: { c: number[][]; a: number[][] } | null
  /** Unity 世界坐标（探针导出的最终 worldPos；根 Group 无父级嵌套，渲染落位优先用它） */
  unityWorldPos?: number[]
  /** Unity 探针留痕：burst 计数 MinMax 区间（api bursts[].count[min,max]）；emission.burstCount 只留 max */
  bursts?: Array<{ t: number; mode: number; countMin: number; countMax: number; cycles: number }>
  transform: Transform
  emission: EmissionSettings
  motion: MotionSettings
  sizeBase: number
  /** Unity 3D 初始旋转开关；仅显式 true 时 Mesh 使用 startRotation 三轴 */
  startRotation3D?: boolean
  /** Unity 3D 尺寸开关；true 时 sizeY/sizeZ 分轴生效 */
  size3D?: boolean
  /** size3D Y 轴常数（Unity sizeY.max） */
  sizeY?: number
  /** size3D Z 轴常数（Unity sizeZ.max） */
  sizeZ?: number
  /** size3D 局部轴置换表：sizeAxis[localSlot] = unityAxis；缺省恒等 [0,1,2]（mesh-axis.json 真值） */
  sizeAxis?: number[]
  /** r113：StretchedBillBoard 的 quad 逐层落位（单位＝长轴长度倍数），来自 Unity 几何侧表 */
  stretchAnchor?: number
  /** mesh-axis.json 留痕：最薄轴 / 三轴 extent / 建议映射 */
  meshAxis?: { thinnest?: string | null; extent?: number[] | null; mapping?: string | null }
  /** 簇数量：一次喷射拆成几个火头，1 = 单簇 */
  clusters: number
  /** 簇散布半径（米） */
  clusterRadius: number
  sizeCurve: Curve
  /** 生命内速度倍率曲线（1 = 原速） */
  speedCurve: Curve
  /** 生命内自旋倍率曲线（1 = 原角速度） */
  spinCurve: Curve
  gradient: Gradient
  brightness: number
  spin: SpinSettings
  render: ParticleRenderSettings
  /** 生命内附加速度（世界三轴曲线） */
  velOverLife: VelocityOverLife
  /** Unity Velocity over Lifetime 原始真值（x/y/z MinMaxCurve + space + speedModifier）；探针未导出时缺省 */
  velocityOL?: any
  /**
   * Unity Custom Data 模块的 Custom1（四分量自定义顶点流）。
   *
   * 为什么它进渲染：这些粒子渲染器启用的是 `Custom1XYZW` 而不是 UV2，而 UberFXSG 的 `IN.uv0` 是
   * `(UV.xy, UV2.zw)` —— 没有 UV2 时 Unity 把 Custom1 绑到 `TEXCOORD0.zw`，于是材质里
   *   `uv0.z` = Custom1.x → 颜色链 `表面RGB ×(uv0.z + 1)`（HLSL L967-970，Flecks 是曲线 ×25）
   *   `uv0.w` = Custom1.y → erosion 阈值 `remap(uv0.w − 1)`（HLSL L1003-1019）
   * 两者都是「按归一化寿命生成的曲线」，运行时用粒子 age 逐粒子复现（见 quarksBridge bakeCustom1）。
   */
  custom1?: Custom1Track
  /** 分层噪声扰动 */
  noise: NoiseSettings
  collide: CollisionSettings
  sub: SubEmitSettings
}

export type GeoKind =
  | 'box'
  | 'sphere'
  | 'icosahedron'
  | 'torus'
  | 'torusKnot'
  | 'cone'
  | 'cylinder'
  | 'capsule'
  | 'plane'
  | 'ring'
  | 'disc'
  | 'arc'
  | 'crystal'
  | 'rock'
  | 'imported' // 上传的 GLB/GLTF 资产

export interface GeoParams {
  size: number
  radius: number
  tube: number
  segments: number
  rings: number
  thickness: number
  angle: number // deg，arc 用
  detail: number
  deform: number
  seed: number
  variant?: number // 0 = 原始形状，1..8 = 变种
}

export interface ModelMaterial {
  color: string
  emissive: string
  emissiveIntensity: number
  metalness: number
  roughness: number
  opacity: number
  wireframe: boolean
  textureId: string
  uvRepeat: number
  flatShading: boolean
  blend: 'opaque' | 'additive' | 'alpha'
}

export interface ModelDoc {
  id: string
  kind: 'model'
  name: string
  visible: boolean
  /** Unity 世界坐标（探针导出的最终 worldPos；根 Group 无父级嵌套，渲染落位优先用它） */
  unityWorldPos?: number[]
  transform: Transform
  geometry: GeoKind
  params: GeoParams
  material: ModelMaterial
  assetId?: string // geometry === 'imported' 时引用 doc.modelAssets
}

/** 上传的 GLB/GLTF 模型资产（分类后可复用） */
export interface ModelAsset {
  id: string
  name: string
  category: string
  sizeKB: number
  tris?: number
  file?: string // data/models 下的文件名
  url?: string // /data/models/<file>，项目内落盘的正式来源
  dataUrl?: string // 临时/兜底：base64，只在没有落盘能力时用，IndexedDB 暂存
}

export type FXObject = ParticleDoc | ModelDoc

export type TrackProperty = 'position' | 'rotation' | 'scale' | 'opacity' | 'radius' | 'clusters' | 'size'

export interface Keyframe {
  t: number
  v: number | Vec3
}

export interface Track {
  id: string
  targetId: string
  property: TrackProperty
  keys: Keyframe[]
  smooth: boolean
}

export interface TextureAsset {
  id: string
  name: string
  gen: string // 程序化生成器 id，空则为上传图
  dataUrl?: string
  params: { seed: number; contrast: number; softness: number; variant?: number }
  /** Unity 导入设置：线性（非 sRGB）/ 法线 / Clamp 包装（textures-index.json 留痕） */
  srgb?: boolean
  normal?: boolean
  clamp?: boolean
  /** r152：Unity 的 wrapU / wrapV 是**两个独立轴**（Repeat/Clamp/Mirror），必须逐轴还原。 */
  clampU?: boolean
  clampV?: boolean
  /** r152：Unity 导入的 mipmap / filterMode（0 Point / 1 Bilinear / 2 Trilinear）。 */
  enableMipMap?: number
  filterMode?: number
}

export interface EffectDoc {
  version: 1
  name: string
  duration: number
  loop: boolean
  bg: string
  grid: boolean
  bloom: boolean
  bloomStrength: number
  camera: { position: Vec3; target: Vec3; fov: number }
  objects: FXObject[]
  tracks: Track[]
  textures: TextureAsset[]
  modelAssets?: ModelAsset[]
}

let seq = 0
export function uid(prefix = 'o'): string {
  seq += 1
  return `${prefix}${Date.now().toString(36).slice(-4)}${seq.toString(36)}`
}

export function v3(x = 0, y = 0, z = 0): Vec3 {
  return [x, y, z]
}

export function defaultTransform(): Transform {
  return { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }
}

export function defaultParams(kind: GeoKind): GeoParams {
  const base: GeoParams = {
    size: 1,
    radius: 0.5,
    tube: 0.18,
    segments: 32,
    rings: 16,
    thickness: 0.4,
    angle: 360,
    detail: 1,
    deform: 0,
    seed: 1,
    variant: 0
  }
  switch (kind) {
    case 'torus':
      return { ...base, radius: 0.8, tube: 0.25, segments: 64, rings: 20 }
    case 'torusKnot':
      return { ...base, radius: 0.7, tube: 0.16, segments: 128, rings: 16 }
    case 'ring':
      return { ...base, radius: 0.8, thickness: 0.25, segments: 64 }
    case 'disc':
      return { ...base, radius: 0.8, segments: 48 }
    case 'arc':
      return { ...base, radius: 1.1, thickness: 0.06, segments: 64, angle: 150 }
    case 'crystal':
      return { ...base, radius: 0.6, detail: 1, deform: 0.28 }
    case 'rock':
      return { ...base, radius: 0.6, detail: 2, deform: 0.35 }
    case 'plane':
      return { ...base, size: 2 }
    default:
      return base
  }
}
