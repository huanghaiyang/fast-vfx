import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { EffectDoc, FXObject, Keyframe, ModelDoc, ParticleDoc, Track, Vec3 } from './types'
import { buildGeometry, geometryKey, DOUBLE_SIDED_KINDS } from './geometry'
import { instantiateModel } from './assets'
import { ParticleSystem } from './particles'
import { getTexture, getWhiteTexture, forEachCachedTexture } from './textures'
import { buildQuarksSystem, shouldRenderAsMesh, Quarks } from './quarksBridge'
import { getMesh, onMeshReady } from './unityMeshes'
import { switchStream, installSeededRandom } from './rng'

// r45 缺口 27：每个模拟帧只「切换」RNG 流（switchStream），不重置。旧实现每帧调 setStream
// 会把流复位到序列开头，让逐粒子区间值（startLife / speed / size / color / tile）退化成少数固定值。
// r48 缺口 29：depth prepass 不把编辑器辅助容器（root / grid）交给 depth 材质，避免软粒子中心黑洞。
// r55 缺口 35：Unity emission.maxParticles 恒作为活跃粒子上限下发（quarks 原生无此语义）。

// r57 / P2-1 残余定论专用（默认关闭，零语义改动）：`?noAlphaOv=1` 强制不绑定
// _AlphaOverride 贴图（alphaTexture 传 null）。用于判定「逐像素 alpha 遮罩是否真生效」：
//   · 关掉后 cover/bboxH 与默认一致 → 遮罩在运行时根本没生效（真 bug，可修）；
//   · 关掉后明显收缩/变形        → 遮罩已生效，1.3× 残差另有其因（另查）。
// 只在系统构建时读一次 URL，不进入 RNG 流，不影响 seed 幂等；仅是取证脚手架，默认零改动。
const NO_ALPHA_OVERRIDE =
  typeof location !== 'undefined' &&
  /(?:^|[?&])noAlphaOv=1(?:[&#]|$)/.test(location.search)

export type GizmoMode = 'select' | 'translate' | 'rotate' | 'scale'

export interface EngineState {
  doc: EffectDoc
  selectedId: string | null
  time: number
  playing: boolean
  mode: GizmoMode
  autoKey: boolean
  /** 是否在视口里画出位移轨道的轨迹线（默认画） */
  showPaths?: boolean
  /** 粒子渲染后端：true = three.quarks（Unity 语义），false = 旧自研渲染 */
  useQuarks?: boolean
  /**
   * 时间轴定位口径：true（默认）= 落点帧按精确时间点对齐（循环边界精确 wrap + 年龄→颜色重算），
   * false = 旧的 1/30 粗步进口径。`?seek=legacy` 回退，仅用于 A/B 对照。
   */
  exactSeek?: boolean
  /**
   * 重放细分倍数（r91）：seekQuarks 的步长 = 1/(30·subSteps)，默认 1（即 1/30）。
   * `?subSteps=4` ⇒ 1/120。用途：Unity 的粒子出生时刻落在 1/rate 的整数倍上，
   * 我方 1/30 的粗步进会把出生时刻量化掉一个 tick，t=0.8 因此多出一片（20 vs 19）。
   * 仅用于 A/B 实验，不进 RNG 流。
   */
  subSteps?: number
}

export interface EngineCallbacks {
  onSelect: (id: string | null) => void
  onTime: (t: number) => void
  onFps: (fps: number) => void
  onTransform: (id: string, prop: 'position' | 'rotation' | 'scale') => void
}

interface Runtime {
  id: string
  kind: 'particles' | 'model'
  group: THREE.Group
  picker: THREE.Mesh
  particle?: ParticleSystem
  /** three.quarks 系统（Unity 语义渲染后端） */
  qs?: any
  /** Unity 的 startDelay（秒）：到点之前 quarks 系统整体暂停 */
  qsDelay?: number
  qsDelayed?: boolean
  /** Unity RenderMode.None：照常模拟但不进批次（渲染器不画本体） */
  qsNoDraw?: boolean
  /** prefab 里该粒子系统是关闭的（不模拟、不渲染） */
  qsHidden?: boolean
  /** Unity 材质贴图的 UV 滚动速度（每秒） */
  qsPan?: [number, number]
  mesh?: THREE.Mesh
  imported?: THREE.Group
  importedToken?: number
  material?: THREE.MeshStandardMaterial
  geoKey?: string
  opacity: number
}

const DEG = Math.PI / 180

export class FXEngine {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly root = new THREE.Group()
  private composer: EffectComposer
  private bloomPass: UnrealBloomPass
  private controls: OrbitControls
  private gizmo: TransformControls
  private grid: THREE.GridHelper
  private boxHelper: THREE.BoxHelper
  private pathGroup = new THREE.Group()
  private pathMarkers = new Map<string, THREE.Mesh>()
  private runtimes = new Map<string, Runtime>()
  private raycaster = new THREE.Raycaster()
  private pointerDown = { x: 0, y: 0, time: 0 }
  private state: EngineState
  private cb: EngineCallbacks
  private clock = new THREE.Clock()
  private selectedId: string | null = null
  private appliedTime = 0
  private lastSeek = -999
  /** quarks 全局时钟：用于按 Unity 的 startDelay 放行系统 */
  private qsClock = 0
  private dirty = false
  private frameCount = 0
  private fpsAcc = 0
  private raf = 0
  private disposed = false
  private lastCameraKey = ''
  /** Unity 预设模式：raw gamma 链路隔离标记；普通编辑路径保持原有色彩口径 */
  private unityPreset = false
  /** preset 模式下被临时改写 colorSpace 的贴图及其原值，退出时恢复 */
  private savedTexColorSpace = new Map<THREE.Texture, string>()
  /** preset 模式前的 ColorManagement 开关，退出时恢复 */
  private savedColorManagement: boolean | null = null
  /** quarks 的批渲染器：整个场景只应有一个 */
  private quarks = new Quarks.BatchedRenderer()
  /** 软粒子深度源：独立 RT（不占 composer ping-pong），仅渲染会写深度的不透明几何。
   *  depthTexture 在无几何处保持 clear 值 1.0（far），soft fade 退化为 1，不改粒子。 */
  private depthTarget: THREE.WebGLRenderTarget | null = null
  private depthOverride = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking })

  constructor(
    private canvas: HTMLCanvasElement,
    state: EngineState,
    cb: EngineCallbacks
  ) {
    this.state = state
    this.cb = cb

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      // 成片输出要直接读画布（PNG / captureStream），必须保留绘制缓冲
      preserveDrawingBuffer: true
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.NoToneMapping // 标定实测：Unity 参考渲染白底输出 255（没有 tonemap），我们对齐到同一口径
    this.renderer.toneMappingExposure = 0.95
    this.renderer.outputColorSpace = THREE.SRGBColorSpace

    this.camera = new THREE.PerspectiveCamera(state.doc.camera.fov, 1, 0.05, 500)
    this.scene.add(this.root)
    this.scene.add(this.quarks)

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.maxPolarAngle = Math.PI * 0.96
    this.controls.minDistance = 0.5
    this.controls.maxDistance = 60

    this.gizmo = new TransformControls(this.camera, canvas)
    this.gizmo.setSize(0.85)
    this.scene.add(this.gizmo.getHelper())
    this.gizmo.addEventListener('dragging-changed', (e: any) => {
      this.controls.enabled = !e.value
    })
    this.gizmo.addEventListener('mouseDown', () => this.pushSnapshot())
    this.gizmo.addEventListener('objectChange', () => this.syncBackFromGizmo())

    this.addLights()
    this.grid = new THREE.GridHelper(24, 24, 0x2f3b52, 0x18202e)
    ;(this.grid.material as THREE.Material).transparent = true
    ;(this.grid.material as THREE.Material).opacity = 0.55
    this.grid.position.y = 0.001
    this.scene.add(this.grid)

    this.boxHelper = new THREE.BoxHelper(new THREE.Object3D(), 0xffc14d)
    ;(this.boxHelper.material as THREE.LineBasicMaterial).transparent = true
    ;(this.boxHelper.material as THREE.LineBasicMaterial).opacity = 0.9
    this.boxHelper.visible = false
    this.scene.add(this.boxHelper)
    this.scene.add(this.pathGroup)

    // 粒子随机点统一走分流 PRNG（r127）：之前没人装 seed，`rnd()` 一直回落原生
    // Math.random，导致同一时间点连拍三帧都不可复现（seek 重放的序列每次不同），
    // 所有像素 A/B 都在噪声里做比较。默认装固定种子，`?seed=<n>` 可换一条序列。
    const seedParam = typeof location !== 'undefined' ? /[?&]seed=(\d+)/.exec(location.search) : null
    installSeededRandom(seedParam ? Number(seedParam[1]) : 20261210)

    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.28, 0.86)
    // Unity 的参考帧是裸渲染（无 Bloom / 无 Tonemap）；做逐帧比对时必须关掉辉光，
    // 否则亮部会被糊成一片，面积和色相都对不上。?nobloom 同时供 QA 脚本使用。
    if (typeof location !== 'undefined' && /[?&](nobloom|raw)/.test(location.search)) this.bloomPass.enabled = false
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(new OutputPass())

    this.applyCamera(true)
    this.resize()
    if (typeof location !== 'undefined' && /[?&]calib/.test(location.search)) this.addCalibQuad()
    this.sync()
    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)

    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('pointerup', this.onPointerUp)

    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas.parentElement || canvas)
  }

  private ro: ResizeObserver

  /** 开关辉光。Unity 参考帧是裸渲染，载入 Unity 预设时关掉，观感才对得上。 */
  setBloom(on: boolean) {
    this.bloomPass.enabled = on
  }

  /**
   * Unity 预设专用色彩/后处理管线（真值见 docs/unity-probe/post-pipeline.json）。
   * 探针结论：参考帧 = raw gamma —— 场景无 Volume、URP 资产无 Tonemapping / 颜色分级，
   * Renderer 无 Bloom/Color grading 特性，相机曝光 1.0，RT 为 ARGB32 LDR，PNG 直读回；
   * 工程色彩空间为 Gamma。preset 模式把「采样 → 算术 → 输出」整条链路对齐到 raw：
   * 贴图 NoColorSpace、输出 NoColorSpace、无 tonemap 曲线、曝光 1.0、bloom 强制关。
   * 退出 preset（新文档 / 普通预设 / 导入工程）时恢复编辑路径原有口径。
   */
  setUnityPreset(on: boolean) {
    this.unityPreset = on
    if (on) {
      this.renderer.toneMapping = THREE.NoToneMapping
      this.renderer.toneMappingExposure = 1.0
      this.bloomPass.enabled = false
      this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
      // Unity 工程是 Gamma 色彩空间：关闭 three 内置的 sRGB↔Linear 线性化链路，
      // 贴图/输出都按原值 8-bit 直读，与 ReadPixels→EncodeToPNG 参考链路一致。
      this.savedColorManagement = THREE.ColorManagement.enabled
      THREE.ColorManagement.enabled = false
      this.savedTexColorSpace.clear()
      forEachCachedTexture((t) => {
        this.savedTexColorSpace.set(t, t.colorSpace)
        t.colorSpace = THREE.NoColorSpace
        t.needsUpdate = true
      })
      // Unity 参考帧 RT 是 ARGB32 8-bit（无 HDR 位宽），preset 路径同步收窄缓冲位宽。
      this.rebuildComposerTarget(THREE.UnsignedByteType)
    } else {
      this.renderer.toneMapping = THREE.NoToneMapping
      this.renderer.toneMappingExposure = 0.95
      this.renderer.outputColorSpace = THREE.SRGBColorSpace
      if (this.savedColorManagement !== null) {
        THREE.ColorManagement.enabled = this.savedColorManagement
        this.savedColorManagement = null
      }
      this.bloomPass.enabled = this.state.doc.bloom
      forEachCachedTexture((t) => {
        const saved = this.savedTexColorSpace.get(t)
        if (saved !== undefined) t.colorSpace = saved
        t.needsUpdate = true
      })
      this.savedTexColorSpace.clear()
      // 编辑路径恢复默认浮点缓冲（HalfFloat），保留辉光/HDR 余量。
      this.rebuildComposerTarget(THREE.HalfFloatType)
    }
  }

  /**
   * 重建 EffectComposer 的读写缓冲（RT 位宽）。
   * 真值（post-pipeline.json §5a）：Unity 批渲目标 RT 是 ARGB32 8-bit，无 HDR 宽域缓冲；
   * three 默认 HalfFloatType 会把中间结果留在浮点缓冲里，banding / 高光裁切口径对不上。
   * preset 隔离路径切 UnsignedByteType（8-bit RGBA）；退出 preset 恢复 HalfFloatType，
   * 普通编辑路径的辉光/浮点余量不受影响。
   */
  private rebuildComposerTarget(type: THREE.TextureDataType) {
    const composer = this.composer
    const old1 = composer.renderTarget1
    const old2 = composer.renderTarget2
    const opts: THREE.RenderTargetOptions = {
      type,
      depthBuffer: old1.depthBuffer,
      samples: old1.samples
    }
    const rt = new THREE.WebGLRenderTarget(old1.width, old1.height, opts)
    rt.texture.name = 'EffectComposer.rt1'
    const rt2 = rt.clone()
    rt2.texture.name = 'EffectComposer.rt2'
    old1.dispose()
    old2.dispose()
    composer.renderTarget1 = rt
    composer.renderTarget2 = rt2
    composer.writeBuffer = rt
    composer.readBuffer = rt2
  }

  /** preset 模式下对进入渲染的贴图补做 Gamma 口径（缓存里后创建的贴图覆盖不到批量遍历） */
  private presetTextureSpace(t?: THREE.Texture | null) {
    // r152 诊断旋钮 `?texSRGB=1`：保留 three 的 sRGB 采样器解码（Unity 硬件采样器的真实口径），
    // 用来单变量判定「贴图是否该解码」对各层的影响。
    if (typeof location !== 'undefined' && /(?:^|[?&])texSRGB=1(?:[&#]|$)/.test(location.search)) return
    if (this.unityPreset && t && t.colorSpace !== THREE.NoColorSpace) {
      this.savedTexColorSpace.set(t, t.colorSpace)
      t.colorSpace = THREE.NoColorSpace
      t.needsUpdate = true
    }
  }

  /** 当前管线口径，供 QA / 亮部采样对比直接读取 */
  pipelineState() {
    return {
      unityPreset: this.unityPreset,
      toneMapping: this.renderer.toneMapping,
      exposure: this.renderer.toneMappingExposure,
      outputColorSpace: this.renderer.outputColorSpace,
      bloomEnabled: this.bloomPass.enabled,
      bloomStrength: this.bloomPass.strength,
      colorManagement: THREE.ColorManagement.enabled
    }
  }

  /**
   * 标定用：在原点放一块 1×1 单位的纯白 quad，正对相机。
   * 用途是排除「色调映射 / 曝光 / 混合」这三层，单独量一次「同样的几何、同样的白色」两边各出多少灰阶。
   * 只在 URL 带 ?calib 时挂载，正常使用不受影响。
   */
  private addCalibQuad() {
    const geo = new THREE.PlaneGeometry(1, 1)
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    const quad = new THREE.Mesh(geo, mat)
    quad.name = '__calib_quad'
    quad.position.set(0, 0.02, 0)
    this.scene.add(quad)
    this.bloomPass.enabled = false
    this.grid.visible = false
  }

  /** 外部在拖拽 gizmo 前调用，保存历史 */
  onBeforeEdit: (() => void) | null = null
  private pushSnapshot() {
    this.onBeforeEdit?.()
  }

  private addLights() {
    const hemi = new THREE.HemisphereLight(0x9aa8ff, 0x0a0c14, 0.9)
    this.scene.add(hemi)
    const key = new THREE.DirectionalLight(0xffffff, 2.4)
    key.position.set(5, 7, 5)
    this.scene.add(key)
    const rim = new THREE.DirectionalLight(0x5b7bff, 1.6)
    rim.position.set(-6, 3, -5)
    this.scene.add(rim)
    const fill = new THREE.PointLight(0xff8a3d, 1.2, 18)
    fill.position.set(0, 1.6, 0.4)
    this.scene.add(fill)
  }

  /* ------------------------------ 场景同步 ------------------------------ */
  sync() {
    const doc = this.state.doc
    // r89 诊断：?bg=000000 / ?bg=ffffff 覆写清屏色。用途是「双背景解方程」——
    // Normal/One 合成都满足 out = src + bg*(1-a)，渲两遍（黑底/白底）即可反解逐像素
    // 的 src 与 a，用来和 Unity 侧同样渲两遍的读数对比（见 ROADMAP §8.r89）。
    const bgOverride = new URLSearchParams(location.search).get('bg')
    const bgColor = bgOverride
      ? new THREE.Color('#' + bgOverride.replace(/^#/, '').padStart(6, '0'))
      : new THREE.Color(doc.bg)
    this.scene.background = bgColor
    this.renderer.setClearColor(bgColor, 1)
    this.grid.visible = doc.grid
    this.bloomPass.strength = doc.bloomStrength
    // preset 模式下 bloom 强制关（探针真值：参考帧无 Bloom）；普通路径按 doc.bloom
    this.bloomPass.enabled = this.unityPreset ? false : doc.bloom

    const live = new Set<string>()
    for (const obj of doc.objects) {
      live.add(obj.id)
      let rt = this.runtimes.get(obj.id)
      if (!rt) {
        rt = this.createRuntime(obj)
        this.runtimes.set(obj.id, rt)
        this.root.add(rt.group)
        this.dirty = true
      }
      this.updateRuntime(rt, obj, doc)
      this.syncQuarks(rt, obj, doc)
      rt.group.visible = obj.visible
    }
    for (const [id, rt] of this.runtimes) {
      if (!live.has(id)) {
        this.root.remove(rt.group)
        if (rt.qs) this.quarks.deleteSystem(rt.qs)
        rt.particle?.dispose()
        rt.mesh?.geometry.dispose()
        rt.material?.dispose()
        this.runtimes.delete(id)
        this.dirty = true
      }
    }
    const camKey = doc.camera.position.join(',') + '|' + doc.camera.target.join(',') + '|' + doc.camera.fov
    if (camKey !== this.lastCameraKey) {
      this.lastCameraKey = camKey
      this.applyCamera(true)
    }
    if (this.state.selectedId !== this.selectedId) this.setSelection(this.state.selectedId)
    this.syncPaths()
    this.dirty = true
  }

  /** 单独开关轨迹显示：只重建轨迹线，不触发 sync / 粒子重模拟 */
  setShowPaths(v: boolean) {
    this.state.showPaths = v
    this.syncPaths()
  }

  /* ---------------------------- 位移轨道轨迹线 ---------------------------- */
  /** 把每条 position 轨道按时间采样成一条折线，并标出关键帧位置与当前时间点 */
  private syncPaths() {
    for (const child of [...this.pathGroup.children]) {
      const geo = (child as THREE.Mesh).geometry
      geo?.dispose()
      const mat = (child as THREE.Mesh).material
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
      else mat?.dispose()
      this.pathGroup.remove(child)
    }
    this.pathMarkers.clear()
    if (this.state.showPaths === false) return
    const doc = this.state.doc
    for (const obj of doc.objects) {
      const tr = doc.tracks.find((t) => t.targetId === obj.id && t.property === 'position')
      if (!tr || tr.keys.length < 2) continue
      const selected = obj.id === this.selectedId
      // 亮度压到 bloom 阈值（0.86）以下：轨迹是辅助线，不该给舞台加光
      const color = new THREE.Color(selected ? 0x5ec8ff : 0xff8a3d).multiplyScalar(selected ? 0.6 : 0.46)
      const alpha = selected ? 0.95 : 0.42
      const steps = Math.max(48, Math.min(240, Math.round(doc.duration * 80)))
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= steps; i++) {
        const v = this.sampleValue(tr, (i / steps) * doc.duration)
        if (Array.isArray(v)) pts.push(new THREE.Vector3(v[0], v[1], v[2]))
      }
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: alpha, depthWrite: false })
      )
      line.userData.pathFor = obj.id
      line.renderOrder = 3
      this.pathGroup.add(line)

      const kPts: THREE.Vector3[] = []
      for (const k of tr.keys) if (Array.isArray(k.v)) kPts.push(new THREE.Vector3(k.v[0], k.v[1], k.v[2]))
      const dots = new THREE.Points(
        new THREE.BufferGeometry().setFromPoints(kPts),
        new THREE.PointsMaterial({
          color,
          size: selected ? 0.12 : 0.075,
          sizeAttenuation: true,
          transparent: true,
          opacity: 0.95,
          depthWrite: false
        })
      )
      dots.renderOrder = 4
      this.pathGroup.add(dots)

      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(selected ? 0.07 : 0.05, 12, 10),
        new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.9 })
      )
      marker.renderOrder = 5
      marker.userData.pathFor = obj.id
      this.pathGroup.add(marker)
      this.pathMarkers.set(obj.id, marker)
    }
  }

  private createRuntime(obj: FXObject): Runtime {
    const group = new THREE.Group()
    group.name = obj.name
    group.userData.fxId = obj.id
    const pickerMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
    const picker = new THREE.Mesh(new THREE.SphereGeometry(obj.kind === 'model' ? 0.6 : 0.42, 16, 12), pickerMat)
    picker.userData.fxId = obj.id
    group.add(picker)
    if (obj.kind === 'particles') {
      const particle = new ParticleSystem(obj, this.state.doc.textures, this.camera)
      group.add(particle.root)
      return { id: obj.id, kind: 'particles', group, picker, particle, opacity: 1 }
    }
    return { id: obj.id, kind: 'model', group, picker, opacity: 1 }
  }

  private updateRuntime(rt: Runtime, obj: FXObject, doc: EffectDoc) {
    if (obj.kind === 'particles' && rt.particle) {
      rt.particle.doc = obj
      rt.particle.applySettings(doc.textures)
      // 子发射接线：父粒子消亡/触地 → 目标对象的 spawnBurst
      rt.particle.onSpawn = (x, y, z, vx, vy, vz, at, spread) => {
        const sub = obj.sub
        if (!sub?.enabled || !sub.targetId) return
        const target = this.runtimes.get(sub.targetId)?.particle
        if (!target || target === rt.particle) return
        const count = Math.max(1, Math.round(sub.count))
        target.spawnBurst(x, y, z, vx, vy, vz, count, spread, at)
      }
      this.dirty = true
      return
    }
    if (obj.kind === 'model') {
      const rtM = rt as Runtime
      if (obj.geometry === 'imported') {
        this.updateImported(rtM, obj, doc)
        return
      }
      const key = geometryKey(obj.geometry, obj.params)
      if (!rtM.mesh) {
        const geo = buildGeometry(obj.geometry, obj.params)
        const material = new THREE.MeshStandardMaterial()
        rtM.mesh = new THREE.Mesh(geo, material)
        rtM.mesh.userData.fxId = obj.id
        rtM.material = material
        rtM.group.add(rtM.mesh)
        rtM.geoKey = key
        rtM.picker.scale.setScalar(Math.max(0.12, obj.params.radius))
      } else if (rtM.geoKey !== key) {
        rtM.mesh.geometry.dispose()
        rtM.mesh.geometry = buildGeometry(obj.geometry, obj.params)
        rtM.geoKey = key
        rtM.picker.scale.setScalar(Math.max(0.12, obj.params.radius))
      }
      this.applyModelMaterial(rtM, obj, doc)
    }
  }

  /** 上传模型：异步解析 GLB（来自 data/models 或临时 base64），成功后挂到运行时组上 */
  private updateImported(rt: Runtime, obj: ModelDoc, doc: EffectDoc) {
    const asset = (doc.modelAssets || []).find((a) => a.id === obj.assetId)
    const ref = asset?.url || asset?.dataUrl
    if (!ref) {
      rt.geoKey = `imp|${obj.assetId || ''}|missing`
      return
    }
    const key = `imp|${ref}`
    if (rt.geoKey === key && rt.imported) return
    rt.geoKey = key
    if (rt.imported) {
      rt.group.remove(rt.imported)
      rt.imported = undefined
    }
    const token = (rt.importedToken || 0) + 1
    rt.importedToken = token
    const opacity = obj.material.opacity
    instantiateModel(ref)
      .then((g) => {
        if (rt.importedToken !== token) return
        g.traverse((o) => {
          o.userData.fxId = obj.id
          const mesh = o as THREE.Mesh
          if (!mesh.isMesh) return
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
          for (const m of mats) {
            if (opacity < 1) {
              m.transparent = true
              m.opacity = opacity
            }
            m.needsUpdate = true
          }
        })
        rt.imported = g
        rt.group.add(g)
        this.dirty = true
      })
      .catch((err) => console.warn('[FastVFX] GLB 解析失败', err))
  }

  private applyModelMaterial(rt: Runtime, obj: ModelDoc, doc: EffectDoc) {    const m = rt.material!
    const mat = obj.material
    const tex = mat.textureId ? getTexture(doc.textures.find((t) => t.id === mat.textureId)) : null
    m.map = tex
    if (tex) {
      const rep = Math.max(1, mat.uvRepeat)
      if (!tex.repeat.equals(new THREE.Vector2(rep, rep))) tex.repeat.set(rep, rep)
      tex.needsUpdate = true
    }
    m.color.set(mat.color)
    m.emissive.set(mat.emissive)
    m.emissiveIntensity = mat.emissiveIntensity
    m.metalness = mat.metalness
    m.roughness = mat.roughness
    m.wireframe = mat.wireframe
    m.flatShading = mat.flatShading
    m.side = DOUBLE_SIDED_KINDS.includes(obj.geometry) ? THREE.DoubleSide : THREE.FrontSide
    m.transparent = true
    m.blending =
      mat.blend === 'additive' ? THREE.AdditiveBlending : mat.blend === 'alpha' ? THREE.NormalBlending : THREE.NormalBlending
    m.depthWrite = mat.blend === 'opaque' && rt.opacity >= 1
    m.opacity = rt.opacity * mat.opacity
    m.needsUpdate = true
  }

  /* ------------------------------ 动画采样 ------------------------------ */
  private sampleValue(track: Track, time: number): number | Vec3 | null {
    const keys: Keyframe[] = track.keys
    if (!keys.length) return null
    if (time <= keys[0].t) return keys[0].v
    const last = keys[keys.length - 1]
    if (time >= last.t) return last.v
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i]
      const b = keys[i + 1]
      if (time >= a.t && time <= b.t) {
        const span = Math.max(1e-6, b.t - a.t)
        let u = (time - a.t) / span
        if (track.smooth) u = u * u * (3 - 2 * u)
        if (Array.isArray(a.v) && Array.isArray(b.v)) {
          return [a.v[0] + (b.v[0] - a.v[0]) * u, a.v[1] + (b.v[1] - a.v[1]) * u, a.v[2] + (b.v[2] - a.v[2]) * u] as Vec3
        }
        return (a.v as number) + ((b.v as number) - (a.v as number)) * u
      }
    }
    return last.v
  }

  private applyTransforms(time: number) {
    const doc = this.state.doc
    for (const rt of this.runtimes.values()) {
      const obj = doc.objects.find((o) => o.id === rt.id)
      if (!obj) continue
      // 世界坐标优先：prefab 父级壳层扁平化后未保留层级，transform.position 是相对父级的本地位移；
      // unityWorldPos 是探针导出的最终世界坐标（api worldPos）。根 Group 无父级嵌套，应直接按世界坐标落位。
      const worldPos = Array.isArray(obj.unityWorldPos) && obj.unityWorldPos.length === 3 ? obj.unityWorldPos : null
      const pos = worldPos || obj.transform.position
      const rot = obj.transform.rotation
      const scl = obj.transform.scale
      let px = pos[0]
      let py = pos[1]
      let pz = pos[2]
      let rx = rot[0]
      let ry = rot[1]
      let rz = rot[2]
      let sx = scl[0]
      let sy = scl[1]
      let sz = scl[2]
      let opacity = 1
      let emitRadius = -1
      let clusters = -1
      let sizeBase = -1
      for (const tr of doc.tracks) {
        if (tr.targetId !== rt.id) continue
        const v = this.sampleValue(tr, time)
        if (v === null) continue
        if (tr.property === 'position' && Array.isArray(v)) {
          px = v[0]
          py = v[1]
          pz = v[2]
        } else if (tr.property === 'rotation' && Array.isArray(v)) {
          rx = v[0]
          ry = v[1]
          rz = v[2]
        } else if (tr.property === 'scale' && Array.isArray(v)) {
          sx = v[0]
          sy = v[1]
          sz = v[2]
        } else if (tr.property === 'opacity' && typeof v === 'number') {
          opacity = v
        } else if (tr.property === 'radius' && typeof v === 'number') {
          emitRadius = v
        } else if (tr.property === 'clusters' && typeof v === 'number') {
          clusters = v
        } else if (tr.property === 'size' && typeof v === 'number') {
          sizeBase = v
        }
      }
      rt.group.position.set(px, py, pz)
      rt.group.rotation.set(rx * DEG, ry * DEG, rz * DEG, 'XYZ')
      rt.group.scale.set(sx, sy, sz)
      rt.opacity = opacity
      if (rt.kind === 'model' && rt.material && obj.kind === 'model') {
        const mat = obj.material
        rt.material.opacity = opacity * mat.opacity
        rt.material.transparent = true
        rt.material.depthWrite = mat.blend === 'opaque' && rt.material.opacity >= 0.999
      } else if (rt.particle) {
        rt.particle.overrides.radius = emitRadius >= 0 ? emitRadius : null
        rt.particle.overrides.clusters = clusters >= 0 ? clusters : null
        rt.particle.overrides.size = sizeBase > 0 ? sizeBase : null
        rt.particle.setOpacity(opacity * rt.particle.doc.render.opacity)
      }
    }
    for (const [id, marker] of this.pathMarkers) {
      const rt = this.runtimes.get(id)
      if (rt) marker.position.copy(rt.group.position)
    }
    this.updateSelectionHelper()
  }

  private updateSelectionHelper() {
    if (!this.selectedId) {
      this.boxHelper.visible = false
      return
    }
    const rt = this.runtimes.get(this.selectedId)
    if (!rt) {
      this.boxHelper.visible = false
      return
    }
    this.boxHelper.visible = true
    this.boxHelper.setFromObject(rt.group)
  }

  /* ------------------------------ 播放控制 ------------------------------ */
  private stepEmitters(dt: number) {
    const useQuarks = this.state.useQuarks !== false
    if (useQuarks && this.quarks.batches.length) {
      this.qsClock += dt
      this.applyDelays(this.qsClock)
      this.stepPanning(dt)
      this.stepQuarks(dt)
    } else for (const rt of this.runtimes.values()) rt.particle?.update(dt)
  }

  /**
   * 逐系统推进 quarks：进入每个系统 update 前先把全局 RNG 流切到它自己的实例流。
   * 旧实现由 BatchedRenderer 内部循环调 ps.update，更新期间全局 currentKey 停留在
   * 「最后构建的系统」上，重名/异步重建的系统会交错消费同一条流 → 跨进程序列错位。
   * 这里与 BatchedRenderer.update 等价：先逐系统 update，再刷新所有 batch。
   */
  private stepQuarks(dt: number) {
    // r45：逐帧只「切换」流，不重置。setStream 会把流复位到序列开头，
    // 每帧调用等于让每一批新粒子都从同一批随机数取起 —— 逐粒子区间退化。
    // 重放起点由 seekQuarks 的 restart()（quarksBridge 包层 resetStream）统一复位。
    for (const rt of this.runtimes.values()) {
      const qs = rt.qs
      if (!qs) continue
      switchStream((qs as any).__streamKey || rt.id)
      ;(qs as any).update(dt)
    }
    for (const b of this.quarks.batches as any[]) b.update()
  }

  /** Unity 材质 _MainTexturePanning：贴图 UV 每秒滚动的量，逐帧推进到各自 clone 出来的贴图上 */
  private stepPanning(dt: number) {
    for (const rt of this.runtimes.values()) {
      const pan = rt.qsPan
      if (!rt.qs || !pan || (!pan[0] && !pan[1])) continue
      const map = rt.qs.material?.uniforms?.map?.value as THREE.Texture | undefined
      if (!map) continue
      map.offset.x = (map.offset.x + pan[0] * dt) % 1
      map.offset.y = (map.offset.y + pan[1] * dt) % 1
    }
  }

  /** Unity 的 startDelay：到点之前系统整体暂停，到点后再从自己的 0 秒开始发射 */
  private applyDelays(clock: number) {
    for (const rt of this.runtimes.values()) {
      const qs = rt.qs
      if (!qs || !rt.qsDelayed) continue
      if (clock >= (rt.qsDelay || 0)) {
        qs.play()
        rt.qsDelayed = false
      }
    }
  }

  /** 构建/重建 quarks 系统：Unity 语义的 RenderMode、UV tile、soft particle 由它接管 */
  private syncQuarks(rt: Runtime, obj: FXObject, doc: EffectDoc) {
    if (obj.kind !== 'particles') return
    const useQuarks = this.state.useQuarks !== false
    if (!useQuarks) {
      // 切回自研后端时要把 quarks 的 batch 彻底摘掉，否则两套都会画
      if (rt.qs) {
        this.quarks.deleteSystem(rt.qs)
        rt.qs = undefined
      }
      if (rt.particle) rt.particle.root.visible = true
      return
    }
    if (obj.visible === false) {
      // quarks 是全局合批，隐藏 Object3D 不会让粒子消失，必须从 batch 里摘掉
      if (rt.qs) {
        this.quarks.deleteSystem(rt.qs)
        rt.qs = undefined
      }
      rt.qsHidden = true
      return
    }
    rt.qsHidden = false
    if (!rt.qs && rt.particle) {
      // 网格粒子要等 FBX 真正加载完再建：quarks 的 Mesh 模式只在建系统时读一次
      // instancingGeometry，几何还没到位就建，会永远画不出东西（整层静默消失）。
      // 与 quarksBridge 的渲染模式判定同源：Local/World 对齐的 Billboard 层也会切到 Mesh，
      // 同样要等 FBX 加载完再建系统，否则会退化成默认平面（朝向语义丢失）。
      const isMesh = shouldRenderAsMesh(obj) && !obj.trails?.enabled
      const meshKey = obj.render.meshGuid || obj.render.meshAsset
      if (isMesh && meshKey && !getMesh(meshKey)) {
        // 网格异步拉取完成后再重建一次（与回退路径 particles.ts 同一门控）；
        // 否则首帧未命中缓存时 Mesh 系统会一直静默缺失。
        // 异步到位后重建一次；`dirty` 会让 loop 在静止态按当前时间重放（r141 实测：
        // 重建发生在某次 seek 之后时，burst-only 层要等这一次重放才有粒子）。
        onMeshReady(meshKey, () => {
          this.syncQuarks(rt, obj, doc)
          this.dirty = true
        })
        return
      }
      const tid = obj.render.textureId
      // UberFXSG 里 Distortion / Panner-Noise 贴图只参与扭曲、不是主色，直接当贴图会成彩色噪波墙
      // _MainTex 为空（tex_u_none）+ 有 _AlphaOverride 时：Unity 是「白底 × 遮罩」，
      // 我们库里导出的 <名字>_mask.png 正好把形状放进 alpha 通道，直接拿它当主贴图最稳。
      const maskTid = obj.mat?.alphaTexId ? obj.mat.alphaTexId.replace(/^tex_u_/, 'mask_tex_u_') : null
      const useMaskAsMain = tid === 'tex_u_none' && maskTid && doc.textures.some((t) => t.id === maskTid)
      const tex = useMaskAsMain
        ? getTexture(doc.textures.find((t) => t.id === maskTid))
        : tid && tid !== 'tex_u_none' && !/distort/i.test(tid)
          ? getTexture(doc.textures.find((t) => t.id === tid))
          : getWhiteTexture()
      // _AlphaOverride 贴图：只有 keyword 命中且贴图条目可解析时才绑进 alpha 采样；
      // 缺失按 null 处理，不回退白色/柔光兜底（形状由 alpha 通道裁形，错兜底会画成方块）。
      const alphaTid = useMaskAsMain ? null : obj.mat?.alphaTexId ?? null
      const alphaAsset = alphaTid
        ? doc.textures.find((t) => t.id === alphaTid)
        : undefined
      const alphaTexture = !NO_ALPHA_OVERRIDE && alphaAsset && (alphaAsset.dataUrl || alphaAsset.gen)
        ? getTexture(alphaAsset)
        : null
      const distortTexture = (() => {
        const asset = obj.mat?.distortTexId
          ? doc.textures.find((t) => t.id === obj.mat?.distortTexId)
          : undefined
        return asset && (asset.dataUrl || asset.gen) ? getTexture(asset) : null
      })()
      this.presetTextureSpace(tex)
      this.presetTextureSpace(alphaTexture)
      this.presetTextureSpace(distortTexture)
      const built = buildQuarksSystem(obj, tex, {
        alphaTexture,
        texelAlpha: !!useMaskAsMain,
        cameraQuaternion: () => this.camera.quaternion,
        // Unity 的 _DetailNoise（扭曲噪声图）：只用来扰动 UV，不当主色。
        // 贴图条目必须是可解析的（dataUrl 或 gen），否则 getTexture 会拿到空对象炸掉
        distortTexture,
        gammaSpace: this.unityPreset,
        // r55 缺口 35：Unity emission.maxParticles（活跃上限，真值来自 api dump）。
        // ≤0 / 缺省不传（quarks 无上限）。
        maxParticles: (() => {
          const mp = Number(obj.emission?.maxParticles)
          return mp > 0 ? mp : undefined
        })()
      })
      rt.qs = built.system
      rt.qs.__enabled = true
      rt.qsPan = Array.isArray(obj.mat?.pan) ? [Number(obj.mat.pan[0]) || 0, Number(obj.mat.pan[1]) || 0] : undefined
      const delay = Number(obj.emission?.delay) || 0
      rt.qsDelay = delay
      if (delay > 0.001) {
        rt.qs.pause()
        rt.qsDelayed = true
      } else {
        rt.qsDelayed = false
      }
      rt.group.add(built.system.emitter)
      // Unity RenderMode = None 的层：粒子照常模拟，但不进批次（渲染器一像素都不出）。
      // 全库 170 个这种层此前被当作 billboard 画出来，是「多画」而不是「少画」。
      rt.qsNoDraw = !!built.noDraw
      if (!rt.qsNoDraw) this.quarks.addSystem(built.system)
    }
    // quarks 接管渲染后，旧的自研粒子壳只留作编辑拾取，不参与绘制
    if (rt.particle) rt.particle.root.visible = false
    // 画序不再在这里硬编码：见 updateBatchOrder（Unity 透明排序＝按包围盒中心距离从远到近）。
    // 旧实现写死「加色先画、alpha 后画」，那是为 holy_trail 单个现象调出来的；
    // arpg_arcane_aura 正好相反 —— alpha 烟层晚画会把加色弧线压暗（r142 单变量实测 maskMean 0.1127 vs Unity 0.1463）。
    this.updateBatchOrder()
  }

  private _camPos = new THREE.Vector3()

  /**
   * 透明批次的画序：Unity 对透明渲染器按「包围盒中心到相机的距离」从远到近排序，
   * 后画的盖在先画的上面。quarks 的批次是一批一网格（≈ 一个系统的材质），
   * 因此逐帧按批次包围球中心距离排序即等价语义。
   * 没有可靠包围球的批次（拖尾在部分帧 NaN bounds）按「最近」处理，排在最后画。
   */
  private updateBatchOrder() {
    const list = ((this.quarks as any)?.batches || []) as any[]
    if (!list.length) return
    this.camera.getWorldPosition(this._camPos)
    const items = list.map((b) => {
      const g = b.geometry
      if (g && !g.boundingSphere) {
        try {
          g.computeBoundingSphere()
        } catch {
          /* 空批次/退化几何没有包围球，按最近处理 */
        }
      }
      const c = g && g.boundingSphere ? g.boundingSphere.center : null
      const d = c && Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.z)
        ? this._camPos.distanceToSquared(c)
        : -1
      return { b, d }
    })
    // 远的先画（d 大的先画 ⇒ renderOrder 小）；同距时 sort 稳定、保持创建顺序
    items.sort((x, y) => y.d - x.d)
    items.forEach((it, i) => {
      it.b.renderOrder = i
    })
  }

  /** 时间轴定位：quarks 系统没有"跳到某一秒"，只能重置后按固定步长快进 */
  private seekQuarks(time: number) {
    if (this.state.useQuarks === false) return
    let any = false
    for (const rt of this.runtimes.values()) {
      if (!rt.qs) continue
      rt.qs.restart()
      if ((rt.qsDelay || 0) > 0.001) {
        rt.qs.pause()
        rt.qsDelayed = true
      } else {
        rt.qsDelayed = false
      }
      any = true
    }
    if (!any) return
    // r76：落点帧按「精确时间点」对齐（?seek=legacy 回退到旧的粗步进口径做 A/B）
    const exact = this.state.exactSeek !== false
    // r91：重放步长可细分（默认 1/30）。Unity 的出生时刻是 1/rate 的整数倍，
    // 1/30 会把它量化掉一个 tick；?subSteps=4 ⇒ 1/120。
    const sub = Math.min(8, Math.max(1, Math.round(Number(this.state.subSteps) || 1)))
    const step = 1 / (30 * sub)
    let t = 0
    while (t < time - 1e-6) {
      let d = Math.min(step, time - t)
      // 不跨越 emission 循环边界：越过去会让 burst 晚一个步长出生（见 wrapEmissionAtBoundary）
      if (exact) {
        const b = this.nextLoopBoundary(t, d)
        if (b > t + 1e-6) d = Math.min(d, b - t)
      }
      this.applyDelays(t + d)
      this.stepQuarks(d)
      t += d
      if (exact) this.fireLoopBoundaries(t)
    }
    if (exact) {
      for (const rt of this.runtimes.values()) (rt.qs as any)?.settleAgeState?.()
      // settle 只改 JS 粒子对象（color/size/age>=life 置 0），实例属性要 batch 重写才生效；
      // 不刷这一遍，落点帧画的是「滞后一个步长」的颜色（idx17 t=0.2 / 新生帧的残余）。
      // batch.update() 只做 buffer 重建（collectVisibleSystems → 写 instanceBuffer + instanceCount），
      // 不推进模拟，不会二次发射。
      const batches = (this.quarks as any)?.batches as any[] | undefined
      for (const b of batches || []) b?.update?.()
    }
    this.qsClock = time
  }

  /** 下一次 emission 循环边界（各系统 duration 整倍数的最小值），落在 [from, from+window] 内才返回 */
  private nextLoopBoundary(from: number, window: number): number {
    let best = Infinity
    for (const rt of this.runtimes.values()) {
      const qs: any = rt.qs
      const dur = Number(qs?.duration) || 0
      if (!qs?.looping || dur <= 1e-6) continue
      const k = Math.floor(from / dur + 1e-9) + 1
      const b = k * dur
      if (b <= from + 1e-6) continue
      if (b - from <= window + 1e-6) best = Math.min(best, b)
    }
    return best === Infinity ? -1 : best
  }

  /** 落点正好踩在循环边界上：立刻 wrap 并重发 burst@0（Unity 在 duration 整倍数处精确 restart） */
  private fireLoopBoundaries(t: number) {
    for (const rt of this.runtimes.values()) {
      const qs: any = rt.qs
      const dur = Number(qs?.duration) || 0
      if (!qs?.looping || dur <= 1e-6) continue
      if (Math.abs(t / dur - Math.round(t / dur)) > 1e-5) continue
      qs.wrapEmissionAtBoundary?.()
    }
  }

  private resetEmitters() {
    this.qsClock = 0
    for (const rt of this.runtimes.values()) rt.particle?.reset()
    if (this.state.useQuarks !== false)
      for (const rt of this.runtimes.values()) {
        rt.qs?.restart()
        if ((rt.qsDelay || 0) > 0.001) {
          rt.qs?.pause()
          rt.qsDelayed = true
        } else rt.qsDelayed = false
      }
  }

  /** 录制/成片前清空所有发射器，让画面从 0 秒重新长出来 */
  resetEmittersPublic() {
    this.resetEmitters()
    this.lastSeek = -999
    this.appliedTime = -1
  }

  seek(time: number) {
    this.lastSeek = time
    this.appliedTime = time
    // 先全体 reset、清空注入队列，再统一按顺序快进：子发射在快进过程中才能落到干净的接收方
    for (const rt of this.runtimes.values()) {
      rt.particle?.clearInject()
      rt.particle?.reset()
    }
    for (const rt of this.runtimes.values()) rt.particle?.seekTo(time, true)
    this.seekQuarks(time)
    this.applyTransforms(time)
    this.dirty = false
  }

  /** 成片输出用：渲染指定时间点的画面（不推进时间轴状态） */
  /**
   * 噪声/主体贴图的 UV 平移按时间累计：直接把各 UberFX 材质的时间 uniform 对齐到播放时间，
   * 等价于 Unity 的 `IN.TimeParameters.x`（`_MainTexturePanning / _DetailNoisePanning /
   * _AlphaOverridePanning / _DisolvePanning × TimeParameters.x`）。
   */
  private syncUberfxTime(time: number) {
    for (const b of this.quarks.batches as any[]) {
      const u = b.material?.uniforms
      if (!u) continue
      if (u.uUberfxTime) u.uUberfxTime.value = time
      if (u.uDistortTime) u.uDistortTime.value = time
      if (u.uDisolveTime) u.uDisolveTime.value = time
      if (u.uAlphaOvTime) u.uAlphaOvTime.value = time
      if (u.uDetailTime) u.uDetailTime.value = time
    }
  }

  /**
   * 软粒子深度 prepass：只把「会遮挡粒子的不透明几何」写进 depthTexture。
   * 粒子批（quarks）与编辑器辅助物临时隐藏——否则 overrideMaterial 会让 depthWrite=false
   * 的粒子也写深度，把自身当成遮挡源。无几何处 depth 保持 clear=1.0（far），
   * quarks 的 fade = saturate(invFade*((viewDepth=far) - linearDepth)) → 1，粒子不变。
   */
  private renderDepthPrepass() {
    const rt = this.depthTarget
    if (!rt) return
    // 没有任何 batch 真正启用软粒子时完全跳过：无软粒子 preset 零开销、零渲染路径变化。
    const hasSoft = (this.quarks.batches as any[]).some((b) => {
      const d = b.material?.defines
      return d && 'SOFT_PARTICLES' in d
    })
    if (!hasSoft) {
      this.quarks.setDepthTexture(null)
      return
    }
    const prevQuarks = this.quarks.visible
    const prevHelper = this.gizmo.getHelper().visible
    const prevBox = this.boxHelper.visible
    const prevPath = this.pathGroup.visible
    const prevRoot = this.root.visible
    const prevGrid = this.grid.visible
    this.quarks.visible = false
    this.gizmo.getHelper().visible = false
    this.boxHelper.visible = false
    this.pathGroup.visible = false
    // r48：this.root 是编辑器辅助/legacy 容器（每系统一个 opacity=0 的 picker 球 +
    // legacy ParticleSystem.root），this.grid 是编辑网格。二者都不是 Unity 场景里的
    // 不透明遮挡几何；overrideMaterial=MeshDepth 会把它们写进深度并让软粒子出现中心黑洞。
    // 无遮挡时 depth 保持 clear=1.0 → fade=1，与 Unity 真值一致。
    // 注：全库 kind==='model' 对象数 0（HANDOFF 缺口 5）；将来真有遮挡模型语料时
    // 需在此按「不透明 model」白名单单独接回，而不是整体隐藏 root。
    this.root.visible = false
    this.grid.visible = false
    const prevOverride = this.scene.overrideMaterial
    const prevTarget = this.renderer.getRenderTarget()
    this.scene.overrideMaterial = this.depthOverride
    this.renderer.setRenderTarget(rt)
    // 显式清成 far：scene.background 会让 render() 写色，但 depth buffer 用 renderer.clearDepth()（默认 1.0）。
    this.renderer.clear(true, true, true)
    this.renderer.render(this.scene, this.camera)
    this.renderer.setRenderTarget(prevTarget)
    this.scene.overrideMaterial = prevOverride
    this.quarks.visible = prevQuarks
    this.gizmo.getHelper().visible = prevHelper
    this.boxHelper.visible = prevBox
    this.pathGroup.visible = prevPath
    this.root.visible = prevRoot
    this.grid.visible = prevGrid
    // 幂等：applyDepthTexture 内部比对 uniform.value !== depthTexture 才赋值。
    this.quarks.setDepthTexture(rt.depthTexture)
  }

  renderFrame(time: number) {
    this.seek(time)
    this.syncUberfxTime(time)
    this.applyTransforms(time)
    this.controls.update()
    this.updateBatchOrder()
    this.renderDepthPrepass()
    if (this.state.doc.bloom) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
  }

  /* ------------------------------ 渲染预热（初始化/编译小节；不触碰粒子 update/seek） ------------------------------ */

  /**
   * 首帧前预热，只做资源/程序准备，不推进、不重算粒子模拟：
   * ① 批量收集场景内材质引用到的贴图，一次性 `initTexture` 上传 GPU，避免逐张首见上传；
   * ② `compileAsync` 预编译场景用到的 program，把 shader 编译移出首帧同步路径。
   * 返回各阶段耗时，供性能采集归因。
   */
  async warmupAsync(): Promise<{ uploadMs: number; compileMs: number; textures: number }> {
    // 性能对照开关：?nowarmup=1 跳过预热（仅测量/验收用，不改模拟语义）
    if (typeof location !== 'undefined' && /[?&]nowarmup=1/.test(location.search)) {
      return { uploadMs: 0, compileMs: 0, textures: 0 }
    }
    // 贴图以纹理缓存为准（粒子/模型材质内部引用不全部暴露在场景遍历上）
    const texs = new Set<THREE.Texture>()
    forEachCachedTexture((t) => texs.add(t))

    let t0 = performance.now()
    try {
      for (const t of texs) {
        this.renderer.initTexture(t)
      }
    } catch (err) {
      console.warn('[FastVFX] 贴图预热上传失败', err)
    }
    const uploadMs = +(performance.now() - t0).toFixed(1)

    t0 = performance.now()
    try {
      await this.renderer.compileAsync(this.scene, this.camera)
    } catch (err) {
      console.warn('[FastVFX] shader 预编译失败', err)
    }
    const compileMs = +(performance.now() - t0).toFixed(1)
    return { uploadMs, compileMs, textures: texs.size }
  }

  get viewCanvas(): HTMLCanvasElement {
    return this.canvas
  }

  private loop() {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(0.05, this.clock.getDelta())
    const st = this.state
    const doc = st.doc

    if (st.playing) {
      st.time += dt
      if (st.time >= doc.duration) {
        if (doc.loop) {
          st.time = st.time % doc.duration
          this.resetEmitters()
          this.lastSeek = -999
        } else {
          st.time = doc.duration
          st.playing = false
        }
        this.cb.onTime(st.time)
      } else if (Math.abs(st.time - this.appliedTime) > 0.4) {
        this.cb.onTime(st.time)
      }
      this.stepEmitters(dt)
      this.appliedTime = st.time
      this.lastSeek = -999
    } else if (this.dirty || Math.abs(st.time - this.lastSeek) > 1e-4) {
      this.seek(st.time)
    }

    this.applyTransforms(st.time)
    // r121：播放态下也要推进 UberFX 的时间（主体/细节/遮罩/侵蚀的 panning），
    // 之前只有 renderFrame（成片抓帧）会同步，实时播放时这些时钟停在 0。
    this.syncUberfxTime(st.time)
    this.controls.update()
    this.updateBatchOrder()

    // FPS
    this.fpsAcc += dt
    this.frameCount++
    if (this.fpsAcc > 0.5) {
      this.cb.onFps(Math.round(this.frameCount / this.fpsAcc))
      this.fpsAcc = 0
      this.frameCount = 0
    }

    if (doc.bloom) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
  }

  /* ------------------------------ 交互 ------------------------------ */
  private onPointerDown = (e: PointerEvent) => {
    this.pointerDown = { x: e.clientX, y: e.clientY, time: performance.now() }
  }

  private onPointerUp = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDown.x
    const dy = e.clientY - this.pointerDown.y
    if (Math.hypot(dx, dy) > 5) return
    const rect = this.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    )
    this.raycaster.setFromCamera(ndc, this.camera)
    const groups = Array.from(this.runtimes.values()).map((r) => r.group)
    const hits = this.raycaster.intersectObjects(groups, true)
    let id: string | null = null
    for (const hit of hits) {
      let o: THREE.Object3D | null = hit.object
      while (o) {
        if (o.userData.fxId) {
          id = o.userData.fxId
          break
        }
        o = o.parent
      }
      if (id) break
    }
    this.cb.onSelect(id)
    this.setSelection(id)
  }

  setSelection(id: string | null) {
    this.selectedId = id
    const rt = id ? this.runtimes.get(id) : null
    if (rt && this.state.mode !== 'select') {
      this.gizmo.attach(rt.group)
    } else if (rt) {
      this.gizmo.detach()
    } else {
      this.gizmo.detach()
    }
    this.updateSelectionHelper()
    this.syncPaths()
  }

  setMode(mode: GizmoMode) {
    this.state.mode = mode
    if (mode === 'select') {
      this.gizmo.detach()
    } else {
      this.gizmo.setMode(mode)
      const rt = this.selectedId ? this.runtimes.get(this.selectedId) : null
      if (rt) this.gizmo.attach(rt.group)
    }
  }

  private syncBackFromGizmo() {
    const id = this.selectedId
    if (!id) return
    const rt = this.runtimes.get(id)
    const obj = this.state.doc.objects.find((o) => o.id === id)
    if (!rt || !obj) return
    obj.transform.position = [rt.group.position.x, rt.group.position.y, rt.group.position.z]
    obj.transform.rotation = [
      rt.group.rotation.x / DEG,
      rt.group.rotation.y / DEG,
      rt.group.rotation.z / DEG
    ]
    obj.transform.scale = [rt.group.scale.x, rt.group.scale.y, rt.group.scale.z]
    this.cb.onTransform(id, 'position')
    this.cb.onTransform(id, 'rotation')
    this.cb.onTransform(id, 'scale')
  }

  /* ------------------------------ 相机 / 尺寸 ------------------------------ */
  applyCamera(immediate = false) {
    const cam = this.state.doc.camera
    this.camera.fov = cam.fov
    this.camera.updateProjectionMatrix()
    this.camera.position.set(cam.position[0], cam.position[1], cam.position[2])
    this.controls.target.set(cam.target[0], cam.target[1], cam.target[2])
    // 程序化机位（doc.camera）优先于 OrbitControls 的交互距离限制：按编写机位到 target 的
    // 距离自适应 maxDistance，避免 controls.update() 把超远机位等比钳到 60；交互缩放上界
    // 不低于原默认 60。距离 <60 的 preset 自适应值回落到 60，行为与旧版一致。
    const cd = cam.position.map((v, i) => v - cam.target[i])
    const authoredDist = Math.hypot(cd[0], cd[1], cd[2])
    this.controls.maxDistance = Math.max(60, authoredDist)
    // r266：近/远裁剪面按机位距离自适应。原来 far 硬编码 500，遇到**大尺度 prefab**
    // （ARPG_Arcane_Cage 的 Unity 参考机位距 target ≈1030）时整个特效都在 far 之外 ⇒ 画面全黑，
    // 而它的 vfx 导出机位在 hex/远景里是合法值。规则：far ≥ 4×机位距离（下限仍是 500，
    // 小尺度预设行为不变）；near 同步放大以保住深度精度（软粒子比较依赖它）。
    this.camera.far = Math.max(500, authoredDist * 4)
    this.camera.near = Math.max(0.05, authoredDist / 2000)
    this.camera.updateProjectionMatrix()
    this.controls.update()
    if (immediate) this.lastCameraKey = cam.position.join(',') + '|' + cam.target.join(',') + '|' + cam.fov
  }

  /**
   * 机位自愈（导入预设专用）：参考机位看不见效果时，按**效果自身的物理尺度**重新框住。
   *
   * 背景：`effects/<slug>.vfx.json` 里的 camera 是 Unity demo 场景的现场相机，不是效果预览机位。
   * ARPG_Arcane_Cage 的导出机位距 target ≈1030（demo 场景地面为千单位级），套到本编辑器画面里
   * 效果只剩一个点 ⇒ 表现为「不显示」。
   *
   * 判定与框法都不拍脑袋，全部用**实测像素**：在效果确实有内容的时刻先渲一帧、读回像素算覆盖率，
   * 覆盖率过低就沿原视线把机位按 8× 逐步拉近重测，最后按平方反比把覆盖率校到 ~25%（留四角余量），
   * 再用亮像素质心把 target 挪到效果中心。机位本身正常（覆盖率 ≥6%）时一根手指都不动，
   * 因此 aura 等已标定机位不受影响。测完把时间轴恢复成调用前的状态。
   */
  /* ------------------------------ 机位量测 / 视角自适应 ------------------------------ */

  /**
   * 读回当前画面：亮度 > th 的像素覆盖率 + NDC 包围盒（x 向右、y 向上，范围 -1..1）。
   * 默认阈值 12 与台账既有「可见像素」口径一致（背景 (5,5,8) 不算内容）；
   * 拟合包围盒时用更高的阈值（64）取**亮核**，避免贴地薄雾/暗罩把包围盒撑到整幅，
   * 把机位越推越远（cage 实测：低阈值包围盒高度 1.6 已出画，按它拟合会退到 dist 29）。
   */
  private measureBright(th = 12): { cover: number; nx0: number; ny0: number; nx1: number; ny1: number; w: number; h: number } {
    const w = this.renderer.domElement.width
    const h = this.renderer.domElement.height
    // 画布过小（还没首次 resize）时读不到有意义的内容，按「已充满」处理，不改机位
    if (w < 8 || h < 8) return { cover: 0.25, nx0: -0.5, ny0: -0.5, nx1: 0.5, ny1: 0.5, w, h }
    const gl = this.renderer.getContext()
    const px = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let n = 0
    let x0 = w
    let x1 = -1
    let y0 = h
    let y1 = -1
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 4
        if (Math.max(px[i], px[i + 1], px[i + 2]) > th) {
          n++
          if (x < x0) x0 = x
          if (x > x1) x1 = x
          if (y < y0) y0 = y
          if (y > y1) y1 = y
        }
      }
    }
    const total = Math.ceil(h / 2) * Math.ceil(w / 2)
    if (!n) return { cover: 0, nx0: 0, ny0: 0, nx1: 0, ny1: 0, w, h }
    // readPixels 行序自下而上，NDC 的 y 也向上 ⇒ 同向，无需翻转
    return {
      cover: n / total,
      nx0: (x0 / w) * 2 - 1,
      nx1: ((x1 + 1) / w) * 2 - 1,
      ny0: (y0 / h) * 2 - 1,
      ny1: ((y1 + 1) / h) * 2 - 1,
      w,
      h
    }
  }

  /** 把相机摆到 target + dir·dist 渲一帧指定时刻，返回亮像素量测（会推进模拟；th 见 measureBright） */
  private probeView(dist: number, at: [number, number, number], dir: [number, number, number], time: number, th = 12) {
    this.camera.fov = this.state.doc.camera.fov
    this.camera.far = Math.max(500, dist * 4)
    this.camera.near = Math.max(0.05, dist / 2000)
    this.camera.updateProjectionMatrix()
    this.camera.position.set(at[0] + dir[0] * dist, at[1] + dir[1] * dist, at[2] + dir[2] * dist)
    this.controls.target.set(at[0], at[1], at[2])
    this.controls.update()
    this.renderFrame(time)
    return this.measureBright(th)
  }

  /**
   * 取样时刻：当前时刻 + 一组**偏前密、偏后疏**的分位点。
   *
   * r280：原来只取整段时长的 1/6…5/6，遇到「爆发只在开头」的特效（`ARPG_Paladin_Empower`
   * 时长 5.51s，可见窗口只有 0.3~0.7s）会在所有取样点上都读到空帧，于是拟合退到最坏分支
   * （拉到 0.4 单位、落进内容里、画面全黑）。真实特效的起爆窗口几乎总是靠前，所以前 1/3
   * 时长里放 5 个取样点，后段只兜 3 个。
   */
  private sampleTimes(): number[] {
    const dur = Math.max(0.2, typeof this.state.doc.duration === 'number' ? this.state.doc.duration : 1)
    const fracs = [0.03, 0.07, 0.12, 0.18, 0.26, 0.36, 0.5, 0.68, 0.86]
    const out = [this.state.time]
    for (const f of fracs) out.push(Math.min(dur * 0.95, Math.max(0.02, dur * f)))
    return out
  }

  /**
   * 机位自检：按 doc 里的机位渲一帧指定时刻，读回可见像素覆盖率。
   * 拟合出来的机位必须过这一关——否则会出现「自适应成功但视口全黑」。
   * 首帧为空时再补几个偏前/偏后的时刻取最大覆盖率：内容只在某一小段时间出现
   * （`arpg_arcane_embers` 的亮点在 t≈4.2s）时，不能因为「当前时刻刚好没有」就判机位无效。
   */
  private checkCameraCover(time: number, th = 14): number {
    this.lastCameraKey = ''
    this.applyCamera(true)
    this.renderFrame(time)
    let best = this.measureBright(th).cover
    if (best >= 0.006) return best
    const dur = Math.max(0.2, typeof this.state.doc.duration === 'number' ? this.state.doc.duration : 1)
    for (const f of [0.06, 0.2, 0.5, 0.86]) {
      this.renderFrame(Math.min(dur * 0.95, dur * f))
      const c = this.measureBright(th).cover
      if (c > best) best = c
      if (best >= 0.006) break
    }
    return best
  }

  /** 按几何包围盒框住内容（像素一个都读不到时的兜底），只写 doc.camera，不渲染 */
  private fitToWorldBox(box: THREE.Box3, dir: [number, number, number], fill: number): boolean {
    const cam = this.state.doc.camera
    const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const radius = Math.max(0.25, size.length() / 2)
    const fovHalf = (Math.max(5, Math.min(120, num(cam.fov, 45))) * Math.PI) / 360
    const dist = radius / (Math.tan(fovHalf) * Math.max(0.2, fill / 2))
    cam.target = [Number(center.x.toFixed(2)), Number(center.y.toFixed(2)), Number(center.z.toFixed(2))]
    cam.position = [
      Number((center.x + dir[0] * dist).toFixed(2)),
      Number((center.y + dir[1] * dist).toFixed(2)),
      Number((center.z + dir[2] * dist).toFixed(2))
    ]
    return true
  }

  /**
   * 在「时刻 × 方向」网格上找覆盖率最高的一帧，作为机位量测依据。
   *
   * 只量当前这一帧会在三种情况下读出 0：停在起爆前的空帧、用户把相机环绕到背面、
   * 内容的出现窗口靠后（`arpg_arcane_embers` 的亮点在 t≈4.2s，时长 5s）。autoFitView 与
   * frameEffect 共用这套扫描，覆盖率够高（stopAt）就提前收手。
   */
  private findContent(
    dist: number,
    at: [number, number, number],
    dirs: [number, number, number][],
    times: number[],
    stopAt = 0.12
  ): { m: ReturnType<FXEngine['measureBright']>; dir: [number, number, number]; time: number } {
    let best = { m: this.probeView(dist, at, dirs[0], times[0]), dir: dirs[0], time: times[0] }
    if (best.m.cover >= stopAt) return best
    for (const d of dirs) {
      for (const t of times) {
        if (d === dirs[0] && t === times[0]) continue
        const m = this.probeView(dist, at, d, t)
        if (m.cover > best.m.cover) best = { m, dir: d, time: t }
        if (m.cover >= stopAt) return best
      }
    }
    return best
  }

  /** 可见内容的几何包围盒（兜底用：内容稀疏到实测像素一个都读不到时，按几何框机位） */
  private worldContentBox(): THREE.Box3 | null {
    const box = new THREE.Box3()
    let any = false
    for (const rt of this.runtimes.values()) {
      if (!rt.group.visible) continue
      box.expandByObject(rt.group)
      any = true
    }
    if (!any || box.isEmpty()) return null
    const sz = box.getSize(new THREE.Vector3())
    if (!(sz.x > 1e-4 || sz.y > 1e-4 || sz.z > 1e-4)) return null
    return box
  }

  frameEffect(): boolean {
    const doc = this.state.doc
    const cam = doc.camera
    if (!doc.objects.some((o) => o.kind === 'particles' && o.visible)) return false
    const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
    const at: [number, number, number] = [num(cam.target[0]), num(cam.target[1]), num(cam.target[2])]
    const d: [number, number, number] = [num(cam.position[0]) - at[0], num(cam.position[1]) - at[1], num(cam.position[2]) - at[2]]
    const dl = Math.hypot(d[0], d[1], d[2])
    const norm = (v: [number, number, number]): [number, number, number] => {
      const l = Math.hypot(v[0], v[1], v[2]) || 1
      return [v[0] / l, v[1] / l, v[2] / l]
    }
    const dirNow = dl > 1e-6 ? norm([d[0], d[1], d[2]]) : norm([0, 0.32, 0.95])
    const dirs: [number, number, number][] = [dirNow, norm([0, 0.32, 0.95]), norm([0.55, 0.28, 0.79])]
    const times = this.sampleTimes()
    const prevTime = this.state.time
    const origPos: [number, number, number] = [num(cam.position[0]), num(cam.position[1]), num(cam.position[2])]
    let dist = dl > 1e-6 ? dl : 8
    const minDist = Math.max(0.5, (dl > 1e-6 ? dl : 8) * 0.02)
    // 只按**当前视线**做 8× 逐级拉近：远处 1000 单位时其它方向也会读到几个噪声像素，
    // 若一路上「谁高听谁」，会把 authored 的侧视机位换成正面（cage 上就是这么丢掉侧视的）。
    // 逐级拉近只抽 3 个时刻（整段时长 1/3、1/2、5/6），每次点击的总渲帧数控制在 20 上下。
    const ladderTimes = times.filter((_, i) => i % 2 === 1)
    let found = this.findContent(dist, at, [dirNow], times, 0.08)
    const baseCover = found.m.cover
    for (let k = 0; k < 3 && found.m.cover < 0.06; k++) {
      dist = Math.max(minDist, dist / 8)
      found = this.findContent(dist, at, [dirNow], ladderTimes, 0.06)
    }
    // 当前视线在整段时长里都看不见（相机被转到背面/侧面）才换备选视线，保持 r266 的机位取向
    if (found.m.cover < 0.02) {
      dist = dl > 1e-6 ? dl : 8
      found = this.findContent(dist, at, dirs.slice(1), ladderTimes, 0.06)
      for (let k = 0; k < 3 && found.m.cover < 0.02; k++) {
        dist = Math.max(minDist, dist / 8)
        found = this.findContent(dist, at, [found.dir], ladderTimes, 0.06)
      }
    }
    let changed = false
    if (found.m.cover >= 0.02) {
      // 平方反比：覆盖率 ∝ 1/d²，把覆盖率校到 40%（内容占画幅约四成，成片观感合适；
      // cage 实测 40% ⇒ 机位 12.9，与 Unity 参考机位（0,4,12）同量级）
      const fit = Math.min(dist, Math.max(dist / 6, dist * Math.sqrt(found.m.cover / 0.4)))
      cam.position = [
        Number((at[0] + found.dir[0] * fit).toFixed(2)),
        Number((at[1] + found.dir[1] * fit).toFixed(2)),
        Number((at[2] + found.dir[2] * fit).toFixed(2))
      ]
      changed = true
    }
    // 恢复调用前的时间轴状态（探针渲过若干帧，seek 是确定性的，回放语义不变）
    this.renderFrame(prevTime)
    // 量测把相机挪到探针位置：不管有没有改机位，都要按 doc 里的机位重新校准一次，
    // 否则失败分支会让视口停在探针距离上（近到几乎全空，接着点「自适应」就会读到 0）
    this.lastCameraKey = ''
    this.applyCamera(true)
    // r280：改过的机位必须过自检（按新机位渲一帧读回可见像素）。新品种特效里
    // 「所有的均匀取样时刻都空」时拟合会给出噪声机位（拉进到贴脸、画面全黑），
    // 这类机位比不放宽更糟：还原成导出机位，交给用户按 F 手动自适应。
    if (changed && this.checkCameraCover(found.time) < Math.max(0.0015, baseCover * 0.6)) {
      cam.position = origPos
      this.lastCameraKey = ''
      this.applyCamera(true)
      this.renderFrame(prevTime)
      changed = false
    }
    return changed
  }

  /**
   * 视角自适应（工具栏「自适应」按钮）：把可见内容按目标框住并居中。
   *
   * 量法全是实测像素：读回亮像素的覆盖率与 NDC 包围盒，按竖直包围盒两轮校距离、按包围盒中心平移 target。
   * **取样不只当前这一帧**：先试当前时刻，再沿整段时长均匀取 5 个时刻，并依次试 3 条视线方向
   * （当前朝向 → 标准斜俯 → 侧斜），取覆盖率最大的一帧来拟合。这样「刚好停在起爆前的空帧」
   * 或「用户已经环绕到背面」都不会误报没有内容。逐帧都空才返回 false（对象可能被全部隐藏）。
   * 视线方向与时刻只用于量测，最终机位写入 doc，时间轴复原成调用前状态。
   */
  autoFitView(fill = 0.86): boolean {
    const doc = this.state.doc
    const cam = doc.camera
    const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
    const prevTime = this.state.time
    const at0: [number, number, number] = [num(cam.target[0]), num(cam.target[1]), num(cam.target[2])]
    const dRaw: [number, number, number] = [num(cam.position[0]) - at0[0], num(cam.position[1]) - at0[1], num(cam.position[2]) - at0[2]]
    const origPos: [number, number, number] = [num(cam.position[0]), num(cam.position[1]), num(cam.position[2])]
    const origTarget: [number, number, number] = [at0[0], at0[1], at0[2]]
    /** 拟合失败时把机位还原成调用前的样子，绝不把视口留在空机位上 */
    const restore = () => {
      cam.position = [...origPos] as [number, number, number]
      cam.target = [...origTarget] as [number, number, number]
      this.lastCameraKey = ''
      this.applyCamera(true)
      this.renderFrame(prevTime)
    }
    const dl = Math.hypot(dRaw[0], dRaw[1], dRaw[2])
    const norm = (v: [number, number, number]): [number, number, number] => {
      const l = Math.hypot(v[0], v[1], v[2]) || 1
      return [v[0] / l, v[1] / l, v[2] / l]
    }
    const dirNow = dl > 1e-6 ? norm([dRaw[0], dRaw[1], dRaw[2]]) : norm([0, 0.32, 0.95])
    const dirs: [number, number, number][] = [dirNow, norm([0, 0.32, 0.95]), norm([0.55, 0.28, 0.79])]
    let curDist = dl > 1e-6 ? dl : 8
    const dur = Math.max(0.2, num(doc.duration, 1))
    const times: number[] = this.sampleTimes()
    // 扫一遍「时刻 × 方向」，取覆盖率最大的帧当拟合依据；一帧就够（≥12%）立即收手
    // 先只看用户当前朝向：有内容就沿这个方向拟合（保持 r267 的观感），
    // 当前朝向逐帧全空时才换两条备选视线（避免像 r267 那样在背面/侧面读 0 后直接报「看不见」）
    let found = this.findContent(curDist, at0, [dirNow], times, 0.12)
    if (found.m.cover < 0.005) found = this.findContent(curDist, at0, dirs.slice(1), times, 0.12)
    const dir = found.dir
    let time = found.time
    let m = found.m
    // 内容稀薄或离得远（几颗 spark/embers 在画面里不到一个像素）时覆盖率为 0，量不出包围盒：
    // 沿最佳方向逐级 8× 拉近（与 frameEffect 同口径，最多 3 级），只在拿到更高覆盖率时采纳；
    // 同样只抽 3 个时刻，控制一次点击的总渲帧数
    // 原始机位能看到的覆盖率：自检用**相对判据**（新机位不许比原机位更空），
    // 否则稀疏特效（embers 的星点只有 ~0.1%）会被绝对阈值一律判死。
    const baseCover = found.m.cover
    const ladderTimes = times.filter((_, i) => i % 2 === 1)
    // 拉近下限：机位距离再远，也不能一路缩到 0.4 单位钻进内容里（r280 实测 paladin 从 35 缩到 0.4，
    // 相机落在粒子内部 ⇒ 自适应「成功」但视口全黑）
    const minDist = Math.max(0.4, (dl > 1e-6 ? dl : 8) * 0.02)
    for (let k = 0; k < 3 && m.cover < 0.06; k++) {
      curDist = Math.max(minDist, curDist / 8)
      const f = this.findContent(curDist, at0, [dir], ladderTimes, 0.06)
      if (f.m.cover > m.cover) {
        m = f.m
        time = f.time
      }
      if (m.cover >= 0.06) break
    }
    if (m.cover < 0.005) {
      // 兜底：像素里一个都读不到（内容过于稀疏/透明，或整层贴图在空黑背景上贡献≈0）时，
      // 退回几何包围盒框机位，保证按钮永远给出一个能看内容的机位，而不是一句「看不见」。
      // r280：框完还要**自检**一次（按新机位渲一帧读回可见像素）。自检不过就把机位还原，
      // 不再把视口留在空机位上。
      const box = this.worldContentBox()
      if (box) {
        this.fitToWorldBox(box, dirNow, fill)
        if (this.checkCameraCover(time) >= Math.max(0.0015, baseCover * 0.6)) {
          this.renderFrame(prevTime)
          return true
        }
      }
      restore()
      return false
    }
    let curAt: [number, number, number] = [at0[0], at0[1], at0[2]]
    const wantHalf = Math.max(0.12, fill / 2) // 目标包围盒半高（NDC，0..1）
    const fovHalf = (Math.max(5, Math.min(120, num(cam.fov, 45))) * Math.PI) / 360
    m = this.probeView(curDist, curAt, dir, time)
    for (let i = 0; i < 2; i++) {
      // 包围盒取**亮核**（th=64）：暗罩/贴地薄雾会把低阈值包围盒撑到出画，按它拟合会把机位越推越远
      const mb = this.probeView(curDist, curAt, dir, time, 64)
      const fit = mb.cover >= 0.008 ? mb : m
      // 按**竖直方向包围盒**拟合（视在尺寸 ∝ 1/距离），单轮限幅 2×：
      // 用面积覆盖率拟合会被「贴地一层薄雾」拖成越拉越近的死循环，宽度也不该约束宽扁特效。
      const halfH = Math.max(0.01, (fit.ny1 - fit.ny0) / 2)
      const k = Math.min(2, Math.max(0.5, wantHalf / halfH))
      curDist = Math.max(0.4, Math.min(curDist * 3, curDist / k))
      // 包围盒中心（NDC）→ 世界平移量：把内容中心移到画面中心（right/up 取当前相机基向量）
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0)
      const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)
      const halfWorldH = curDist * Math.tan(fovHalf)
      const halfWorldW = halfWorldH * (fit.h / Math.max(1, fit.w))
      const cx = (fit.nx0 + fit.nx1) / 2
      const cy = (fit.ny0 + fit.ny1) / 2
      curAt = [
        curAt[0] + right.x * cx * halfWorldW + up.x * cy * halfWorldH,
        curAt[1] + right.y * cx * halfWorldW + up.y * cy * halfWorldH,
        curAt[2] + right.z * cx * halfWorldW + up.z * cy * halfWorldH
      ]
      m = this.probeView(curDist, curAt, dir, time)
    }
    cam.target = [Number(curAt[0].toFixed(2)), Number(curAt[1].toFixed(2)), Number(curAt[2].toFixed(2))]
    cam.position = [
      Number((curAt[0] + dir[0] * curDist).toFixed(2)),
      Number((curAt[1] + dir[1] * curDist).toFixed(2)),
      Number((curAt[2] + dir[2] * curDist).toFixed(2))
    ]
    // 自检：按新机位、拟合所用的时刻渲一帧，读回可见像素。像素拟合在「各取样时刻都空」的
    // 特效上会退化成噪声机位（paladin：拉进 0.4 单位落进粒子内部，画面全黑），这里必须拦住。
    // 判据相对原始机位：新机位至少要看到原机位的六成内容（稀疏特效的绝对覆盖率本来就很低）。
    const needCover = Math.max(0.0015, baseCover * 0.6)
    if (this.checkCameraCover(time) >= needCover) {
      this.renderFrame(prevTime)
      return true
    }
    const box = this.worldContentBox()
    if (box) {
      this.fitToWorldBox(box, dir, fill)
      if (this.checkCameraCover(time) >= needCover) {
        this.renderFrame(prevTime)
        return true
      }
    }
    restore()
    return false
  }

  captureCamera() {
    const cam = this.state.doc.camera
    cam.position = [
      Number(this.camera.position.x.toFixed(2)),
      Number(this.camera.position.y.toFixed(2)),
      Number(this.camera.position.z.toFixed(2))
    ]
    cam.target = [
      Number(this.controls.target.x.toFixed(2)),
      Number(this.controls.target.y.toFixed(2)),
      Number(this.controls.target.z.toFixed(2))
    ]
    this.lastCameraKey = cam.position.join(',') + '|' + cam.target.join(',') + '|' + cam.fov
  }

  resize() {
    const parent = this.canvas.parentElement
    const w = Math.max(1, parent?.clientWidth || this.canvas.clientWidth)
    const h = Math.max(1, parent?.clientHeight || this.canvas.clientHeight)
    this.renderer.setSize(w, h, false)
    this.composer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.bloomPass.resolution.set(w, h)
    // 软粒子深度源：尺寸跟随画布；DepthTexture 用 UnsignedIntType + DepthFormat（WebGL2 原生）。
    if (!this.depthTarget || this.depthTarget.width !== w || this.depthTarget.height !== h) {
      this.depthTarget?.dispose()
      const dt = new THREE.DepthTexture(w, h)
      dt.type = THREE.UnsignedIntType
      dt.format = THREE.DepthFormat
      dt.minFilter = THREE.NearestFilter
      dt.magFilter = THREE.NearestFilter
      this.depthTarget = new THREE.WebGLRenderTarget(w, h, {
        depthTexture: dt,
        depthBuffer: true,
        stencilBuffer: false,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter
      })
    }
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.gizmo.detach()
    this.gizmo.dispose()
    for (const rt of this.runtimes.values()) {
      rt.particle?.dispose()
      rt.mesh?.geometry.dispose()
      rt.material?.dispose()
    }
    for (const child of [...this.pathGroup.children]) {
      const geo = (child as THREE.Mesh).geometry
      geo?.dispose()
      const mat = (child as THREE.Mesh).material
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
      else mat?.dispose()
    }
    this.composer.dispose()
    this.renderer.dispose()
  }
}

