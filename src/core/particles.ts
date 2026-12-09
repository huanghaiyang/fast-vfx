import * as THREE from 'three'
import type { MeshParticleGeo, ParticleDoc, ShapeKind, TextureAsset, CurveTrack } from './types'
import { buildCurveLUT, buildGradientLUT, clamp, lerp } from './curve'
import { getTexture } from './textures'
import { getMesh, onMeshReady } from './unityMeshes'
import { combinedSeed } from './rng'
import { trackMap, liveTrack, evalMinMax, evalGradient, clamp01, scalarNum, scalarBool, scalarArr } from './curves'

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec3 iVel;
attribute vec4 iColor;
attribute float iSize;
attribute float iRot;
attribute float iStretch;
attribute float iSeed;
attribute float iProg;
attribute float iTile;

uniform float uAlign;
uniform float uFlat;
uniform float uLocal;
uniform float uVertical;
uniform vec2 uAspect;
uniform float uAxis;
uniform float uFlipV;
uniform float uFlipCols;
uniform float uFlipRows;
uniform float uFlipMode;
uniform float uFlipFps;
uniform vec2 uUvScale;
uniform vec2 uUvOffset;
uniform float uTime;

varying vec4 vColor;
varying vec2 vTexUv;
varying vec2 vLocal;
varying float vSeed;
varying float vProg;

void main() {
  vLocal = uv;
  vColor = iColor;
  vSeed = iSeed;
  vProg = iProg;

  // 每颗粒子随机镜像 UV；序列帧整图翻转会把格子拼错，必须禁用
  float mirror = uFlipCols > 0.5 ? 0.0 : 1.0;
  float sx = mod(floor(iSeed * 7.0), 2.0) * mirror;
  float sy = mod(floor(iSeed * 13.0), 2.0) * uFlipV * mirror;
  vec2 muv = vec2(sx > 0.5 ? 1.0 - uv.x : uv.x, sy > 0.5 ? 1.0 - uv.y : uv.y);

  if (uFlipCols > 0.5) {
    float total = uFlipCols * uFlipRows;
    float idx = iTile >= -0.5 ? iTile : (uFlipMode > 0.5 ? mod(floor(uTime * uFlipFps), total) : min(total - 1.0, floor(iProg * total)));
    float cu = mod(idx, uFlipCols);
    float cv = floor(idx / uFlipCols);
    vTexUv = vec2((cu + muv.x) / uFlipCols, (cv + muv.y) / uFlipRows);
  } else {
    vTexUv = muv;
  }
  // 材质的 _MainTex_ST：Unity 靠 tiling/offset 选贴图区域，不还原就会整图糊上去
  vTexUv = vTexUv * uUvScale + uUvOffset;

  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);

  float ang = iRot;
  // 竖向贴图（火焰 / 光束）不参与自由旋转，否则朝向速度方向时会被翻 180°
  if (uAxis > 0.5) ang = 0.0;
  if (uAlign > 0.001) {
    vec3 vv = (modelViewMatrix * vec4(iVel, 0.0)).xyz;
    if (length(vv.xy) > 1e-5) {
      // uAxis=1: 贴图 +Y 沿速度；否则 +X 沿速度（横向拖尾贴图）
      float target = uAxis > 0.5 ? atan(-vv.x, vv.y) : atan(vv.y, vv.x) - 1.5707963;
      ang = mix(ang, target, uAlign);
      // 对齐后再抖一点，避免所有粒子朝向完全一致而显出贴图重复
      ang += (iSeed - 0.5) * (uAxis > 0.5 ? 0.34 : 0.5);
    }
  }

  vec2 q = position.xy;
  q.y *= (1.0 + iStretch);
  q *= uAspect;

  float s = sin(ang);
  float c = cos(ang);
  vec2 rq = vec2(q.x * c - q.y * s, q.x * s + q.y * c);

  // Unity 的地面贴花（decal / ground 类）是躺在地上的水平片，不是朝向相机的公告板
  if (uFlat > 0.5) {
    vec4 lm = vec4(iPos + vec3(rq.x * iSize, 0.0, -rq.y * iSize), 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * lm;
    return;
  }
  // Unity 的 RenderAlignment = World / Local：贴片跟着对象坐标系，不随相机转
  if (uLocal > 0.5) {
    vec4 lm = vec4(iPos + vec3(rq.x * iSize, rq.y * iSize, 0.0), 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * lm;
    return;
  }
  // Unity 的 VerticalBillboard：竖直立在 Y 轴上，只绕 Y 轴转向相机（不俯仰）
  if (uVertical > 0.5) {
    vec2 hd = normalize(vec2(mv.x, mv.z) + vec2(1e-6, 0.0));
    mv.xyz += vec3(hd.x, 0.0, hd.y) * (rq.x * iSize) + vec3(0.0, 1.0, 0.0) * (rq.y * iSize);
    gl_Position = projectionMatrix * mv;
    return;
  }
  mv.xy += rq * iSize;
  // 竖向贴图往生长方向偏一点，火舌从粒子位置向上窜，避免上下对称堆成一团
  if (uAxis > 0.5) {
    float lift = 0.34 * (1.0 + iStretch) * iSize;
    mv.xy += vec2(-s, c) * lift;
  }
  gl_Position = projectionMatrix * mv;
}
`

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform float uTime;
uniform float uHot;
uniform float uFlicker;
uniform float uAxis;
// Unity _AlphaOverride 贴图（UV0）+ _AlphaOverrideChannel 掩码；无贴图时 uHasAlpha=0 直通。
uniform sampler2D uAlphaMap;
uniform vec4 uAlphaOv;
uniform float uHasAlpha;

varying vec4 vColor;
varying vec2 vTexUv;
varying vec2 vLocal;
varying float vSeed;
varying float vProg;

void main() {
  vec4 t = texture2D(uMap, vTexUv);

  // 边缘羽化，去掉贴片方角
  vec2 p = vLocal - 0.5;
  float r = length(p) * 2.0;
  float feather = 1.0 - smoothstep(0.9, 1.0, r);

  // 火焰抖动：低频亮度起伏
  float flick = mix(1.0, 0.84 + 0.16 * sin(uTime * 7.3 + vSeed * 24.0), uFlicker);

  float a = t.a * vColor.a * uOpacity * feather * flick;
  // Unity _AlphaOverride：ChannelPickerAdd = saturate(dot(aoTex.rgba, mask))，乘进主体 alpha。
  // GLSL ES 没有内置 saturate（three 的 <common> chunk 才注入该宏，本 shader 未 include），
  // 直接用 clamp 写等价式；否则该片元着色器编译失败，整层静默消失。
  if (uHasAlpha > 0.5) a *= clamp( dot( texture2D( uAlphaMap, vTexUv ).rgba, uAlphaOv ), 0.0, 1.0 );
  // 竖向贴图软化根部，防止所有火舌底边对齐后拉出一条亮线
  if (uAxis > 0.5) a *= smoothstep(0.0, 0.22, vLocal.y);
  if (a <= 0.004) discard;

  // 白热核心：只让贴图真正高亮的中心过曝，其余保持彩色。
  // 注意不能直接用 t.a —— 包里很多贴图 alpha 恒为 255（黑底白焰），会整片爆白。
  float lum = max(t.r, max(t.g, t.b));
  float core = pow(clamp(lum, 0.0, 1.0), 4.0) * t.a;
  vec3 rgb = t.rgb * vColor.rgb * (1.0 + uHot * core * 1.6) + vec3(uHot * core * 0.25);

  // 未实现：_DetailNoise 乘法/加法通道（DetailMultiplyChannel / DetailAdditiveChannel）与
  // _DetailMask。本库未导出这两组通道真值（detailMask 全 null），回退路径保持直通，不造系数。

  gl_FragColor = vec4(rgb, a);
}
`

const UP = new THREE.Vector3(0, 1, 0)

/**
 * 网格原生包围盒最大轴尺寸（**本地**单位，r120）。几何已归一到 1 单位，实例缩放取最大轴 ×
 * 粒子 size；节点的 scale 已承担 lossyScale（见 unityDocFromApi.ts:749），所以这里不能再用
 * worldSize（它含过一次 lossyScale，会导致 1×lossyScale 的重复放大）。
 * 字段缺失时按 1 渲染，不猜 0.01 等系数。
 */
function meshBoundsMaxAxis(r: ParticleDoc['render']): number {
  const b = (r as any)?.meshBounds
  const w = b ? (b.size || b.worldSize) : undefined
  if (!Array.isArray(w)) return 1
  const m = Math.max(...w.map((v) => Number(v) || 0))
  return m > 1e-6 ? m : 1
}

export class ParticleSystem {
  readonly mesh: THREE.Mesh
  /** 外壳：同时装 billboard 贴片与实例化实体几何，引擎只挂这个 */
  readonly root = new THREE.Group()
  private inst?: THREE.InstancedMesh
  private instAssetSub = ''
  private instKey = ''
  /** FBX 网格粒子的材质：贴图 + 混合模式直出，不参与光照（特效网格基本是 unlit/加色） */
  private instMatFx = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  private instFbShader?: { uniforms: Record<string, { value: any }> }
  private instMat = new THREE.MeshStandardMaterial({
    // 颜色完全来自 InstancedMesh.instanceColor；打开 vertexColors 会因几何体没有 color 属性而走错分支
    vertexColors: false,
    metalness: 0.1,
    roughness: 0.8,
    emissive: new THREE.Color(0x0d0502),
    emissiveIntensity: 0.2,
    flatShading: true
  })
  private dummy = new THREE.Object3D()
  private tmpColor = new THREE.Color()

  private geo: THREE.InstancedBufferGeometry
  private mat: THREE.ShaderMaterial
  private attrs: {
    pos: THREE.InstancedBufferAttribute
    vel: THREE.InstancedBufferAttribute
    color: THREE.InstancedBufferAttribute
    size: THREE.InstancedBufferAttribute
    rot: THREE.InstancedBufferAttribute
    stretch: THREE.InstancedBufferAttribute
    seed: THREE.InstancedBufferAttribute
    prog: THREE.InstancedBufferAttribute
    tile: THREE.InstancedBufferAttribute
  }
  private max = 1
  private count = 0

  // 每颗粒子状态
  private px = new Float32Array(1)
  private py = new Float32Array(1)
  private pz = new Float32Array(1)
  private vx = new Float32Array(1)
  private vy = new Float32Array(1)
  private vz = new Float32Array(1)
  private age = new Float32Array(1)
  private life = new Float32Array(1)
  private angle = new Float32Array(1)
  private angVel = new Float32Array(1)
  private seed = new Float32Array(1)
  /** TAS 帧索引（-1 = 未接 TAS 轨，走着色器默认推帧） */
  private tile = new Float32Array(1)

  private rateAcc = 0
  private burstTimer = 0
  private emitElapsed = 0
  private delayElapsed = 0
  private emitStarted = false

  private curveLUT: Float32Array = new Float32Array(64)
  private speedLUT: Float32Array = new Float32Array(64)
  private spinLUT: Float32Array = new Float32Array(64)
  private colorLUT: Float32Array = new Float32Array(64 * 4)
  private velXLUT: Float32Array = new Float32Array(64)
  private velYLUT: Float32Array = new Float32Array(64)
  private velZLUT: Float32Array = new Float32Array(64)
  private lutKey = ''

  /** 子发射回调：父粒子消亡/触地时把位置、速度与事件时间交给引擎路由 */
  onSpawn:
    | ((x: number, y: number, z: number, vx: number, vy: number, vz: number, at: number, spread: number) => void)
    | null = null
  /** 外部注入队列（子发射写入，下一次 simulate 消化；at 早于当前时间的才注入） */
  private inject: Array<{
    x: number
    y: number
    z: number
    vx: number
    vy: number
    vz: number
    spread: number
    at: number
  }> = []

  /** 固定种子的伪随机：暂停后重新 seek 必须复现同一帧，否则切个开关画面就换样 */
  private randState = 0x9e3779b9

  private seedRand(key: string) {
    // 装了全局 ?seed 时把种子并入系统 key；未装种子则按名字 hash（原生随机口径不变）。
    const s = combinedSeed(key)
    if (s != null) {
      this.randState = s || 0x9e3779b9
      return
    }
    let h = 2166136261
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    this.randState = (h >>> 0) || 0x9e3779b9
  }

  /** xorshift32，约 1e-9 的周期误差，对粒子抖动完全够用 */
  private rand() {
    let x = this.randState
    x ^= x << 13
    x >>>= 0
    x ^= x >>> 17
    x ^= x << 5
    x >>>= 0
    this.randState = x
    return x / 4294967296
  }

  doc: ParticleDoc
  texture: THREE.Texture
  /** 相机引用：View 公告板 / Facing 缺速度时对齐相机用；由引擎注入 */
  private camera: THREE.Camera | null = null

  /** 时间轴关键帧驱动的运行时覆盖（不改动 doc 本身） */
  overrides: { radius: number | null; clusters: number | null; size: number | null } = {
    radius: null,
    clusters: null,
    size: null
  }
  private clusterPos: Array<[number, number, number]> = [[0, 0, 0]]
  private clusterKey = ''

  /** 真值曲线轨解析结果（source=api 且 enabled!=false）；缺省全 null，走 legacy 字段 */
  private tr: {
    forceX: CurveTrack | null
    forceY: CurveTrack | null
    forceZ: CurveTrack | null
    forceSpace: CurveTrack | null
    forceRandom: CurveTrack | null
    limit: CurveTrack | null
    limitX: CurveTrack | null
    limitY: CurveTrack | null
    limitZ: CurveTrack | null
    drag: CurveTrack | null
    limitDampen: CurveTrack | null
    limitSeparate: CurveTrack | null
    mulSize: CurveTrack | null
    mulVel: CurveTrack | null
    rotZ: CurveTrack | null
    rotByZ: CurveTrack | null
    sizeBySpeed: CurveTrack | null
    colorBySpeed: CurveTrack | null
    sizeBySpeedRange: CurveTrack | null
    colorBySpeedRange: CurveTrack | null
    rotBySpeedRange: CurveTrack | null
    noiseStrength: CurveTrack | null
    noiseFreq: CurveTrack | null
    noiseScroll: CurveTrack | null
    noiseDamping: CurveTrack | null
    noiseOctaves: CurveTrack | null
    noiseOctMult: CurveTrack | null
    noiseOctScale: CurveTrack | null
    tasFrame: CurveTrack | null
    tasStart: CurveTrack | null
    tasCols: CurveTrack | null
    tasRows: CurveTrack | null
    tasCycle: CurveTrack | null
    tasRowMode: CurveTrack | null
    tasRowIndex: CurveTrack | null
    tasFps: CurveTrack | null
    tasSpeedRange: CurveTrack | null
  } = {
    forceX: null, forceY: null, forceZ: null, forceSpace: null, forceRandom: null,
    limit: null, limitX: null, limitY: null, limitZ: null, drag: null,
    limitDampen: null, limitSeparate: null, mulSize: null, mulVel: null,
    rotZ: null, rotByZ: null, sizeBySpeed: null, colorBySpeed: null,
    sizeBySpeedRange: null, colorBySpeedRange: null, rotBySpeedRange: null,
    noiseStrength: null, noiseFreq: null, noiseScroll: null, noiseDamping: null,
    noiseOctaves: null, noiseOctMult: null, noiseOctScale: null,
    tasFrame: null, tasStart: null, tasCols: null, tasRows: null, tasCycle: null,
    tasRowMode: null, tasRowIndex: null, tasFps: null, tasSpeedRange: null
  }

  private modOn(key: string): boolean {
    const m = this.doc.modules || {}
    const field: Record<string, string> = {
      forceOL: 'forceOverLifetime',
      limitVel: 'limitVelocityOverLifetime',
      rotOL: 'rotationOverLifetime',
      rotBySpeed: 'rotationBySpeed',
      sizeBySpeed: 'sizeBySpeed',
      colorBySpeed: 'colorBySpeed',
      noise: 'noise',
      tas: 'textureSheetAnimation'
    }
    const v = m[field[key]] ?? m[key]
    if (v == null) return true
    if (typeof v === 'boolean') return v
    return v.enabled == null ? true : !!v.enabled
  }

  private resolveTracks() {
    const t = trackMap(this.doc)
    const live = (k: string) => liveTrack(t.get(k))
    this.tr = {
      forceX: this.modOn('forceOL') ? live('forceOL.x') : null,
      forceY: this.modOn('forceOL') ? live('forceOL.y') : null,
      forceZ: this.modOn('forceOL') ? live('forceOL.z') : null,
      forceSpace: this.modOn('forceOL') ? live('forceOL.space') : null,
      forceRandom: this.modOn('forceOL') ? live('forceOL.randomized') : null,
      limit: this.modOn('limitVel') ? live('limitVelocityOL') : null,
      limitX: this.modOn('limitVel') ? live('limitVelocityOL.limitX') : null,
      limitY: this.modOn('limitVel') ? live('limitVelocityOL.limitY') : null,
      limitZ: this.modOn('limitVel') ? live('limitVelocityOL.limitZ') : null,
      drag: this.modOn('limitVel') ? live('limitVelocityOL.drag') : null,
      limitDampen: this.modOn('limitVel') ? live('limitVelocityOL.dampen') : null,
      limitSeparate: this.modOn('limitVel') ? live('limitVelocityOL.separateAxes') : null,
      mulSize: this.modOn('limitVel') ? live('limitVelocityOL.multiplyDragByParticleSize') : null,
      mulVel: this.modOn('limitVel') ? live('limitVelocityOL.multiplyDragByParticleVelocity') : null,
      rotZ: this.modOn('rotOL') ? live('rotationOL.z') : null,
      rotByZ: this.modOn('rotBySpeed') ? live('rotationBySpeed.z') : null,
      sizeBySpeed: this.modOn('sizeBySpeed') ? live('sizeBySpeed') : null,
      colorBySpeed: this.modOn('colorBySpeed') ? live('colorBySpeed') : null,
      sizeBySpeedRange: this.modOn('sizeBySpeed') ? live('sizeBySpeed.range') : null,
      colorBySpeedRange: this.modOn('colorBySpeed') ? live('colorBySpeed.range') : null,
      rotBySpeedRange: this.modOn('rotBySpeed') ? live('rotationBySpeed.range') : null,
      noiseStrength: this.modOn('noise') ? live('noise.strength') : null,
      noiseFreq: this.modOn('noise') ? live('noise.frequency') : null,
      noiseScroll: this.modOn('noise') ? live('noise.scrollSpeed') : null,
      noiseDamping: this.modOn('noise') ? live('noise.damping') : null,
      noiseOctaves: this.modOn('noise') ? live('noise.octaveCount') : null,
      noiseOctMult: this.modOn('noise') ? live('noise.octaveMultiplier') : null,
      noiseOctScale: this.modOn('noise') ? live('noise.octaveScale') : null,
      tasFrame: this.modOn('tas') ? live('tas.frameOverTime') : null,
      tasStart: this.modOn('tas') ? live('tas.startFrame') : null,
      tasCols: this.modOn('tas') ? live('tas.numTilesX') : null,
      tasRows: this.modOn('tas') ? live('tas.numTilesY') : null,
      tasCycle: this.modOn('tas') ? live('tas.cycleCount') : null,
      tasRowMode: this.modOn('tas') ? live('tas.rowMode') : null,
      tasRowIndex: this.modOn('tas') ? live('tas.rowIndex') : null,
      tasFps: this.modOn('tas') ? live('tas.fps') : null,
      tasSpeedRange: this.modOn('tas') ? live('tas.speedRange') : null
    }
  }

  constructor(doc: ParticleDoc, textures: TextureAsset[], camera: THREE.Camera | null = null) {
    this.doc = doc
    this.camera = camera
    this.geo = this.buildGeometry(4)
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uMap: { value: getTexture(undefined) },
        uOpacity: { value: 1 },
        uAlign: { value: 0 },
        uFlat: { value: 0 },
        uLocal: { value: 0 },
        uVertical: { value: 0 },
        uAspect: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uHot: { value: 0.45 },
        uFlicker: { value: 0.8 },
        uAxis: { value: 0 },
        uFlipV: { value: 1 },
        uFlipCols: { value: 0 },
        uFlipRows: { value: 1 },
        uFlipMode: { value: 0 },
        uFlipFps: { value: 20 },
        uUvScale: { value: new THREE.Vector2(1, 1) },
        uUvOffset: { value: new THREE.Vector2(0, 0) },
        uAlphaMap: { value: getTexture(undefined) },
        uAlphaOv: { value: new THREE.Vector4(1, 0, 0, 0) },
        uHasAlpha: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending
    })
    this.mesh = new THREE.Mesh(this.geo, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    this.mesh.visible = doc.visible
    // 拾取交给发射器的代理球，粒子网格不参与射线检测
    this.mesh.raycast = () => {}
    this.root.add(this.mesh)
    this.root.frustumCulled = false
    this.attrs = {
      pos: this.geo.getAttribute('iPos') as THREE.InstancedBufferAttribute,
      vel: this.geo.getAttribute('iVel') as THREE.InstancedBufferAttribute,
      color: this.geo.getAttribute('iColor') as THREE.InstancedBufferAttribute,
      size: this.geo.getAttribute('iSize') as THREE.InstancedBufferAttribute,
      rot: this.geo.getAttribute('iRot') as THREE.InstancedBufferAttribute,
      stretch: this.geo.getAttribute('iStretch') as THREE.InstancedBufferAttribute,
      seed: this.geo.getAttribute('iSeed') as THREE.InstancedBufferAttribute,
      prog: this.geo.getAttribute('iProg') as THREE.InstancedBufferAttribute,
      tile: this.geo.getAttribute('iTile') as THREE.InstancedBufferAttribute
    }
    this.texture = getTexture(this.findTexture(textures))
    this.mat.uniforms.uMap.value = this.texture
    this.setupMeshFlipbook()
    this.setMax(doc.render.maxCount)
    this.seedRand(doc.name)
    this.applySettings(textures)
  }

  /** 给网格粒子的材质注入 sprite-sheet 裁帧（Three 的 InstancedMesh 走标准材质，
   *  没有 UV tile 概念，只能自己改片元着色器）。 */
  private setupMeshFlipbook() {
    this.instMatFx.onBeforeCompile = (shader) => {
      shader.uniforms.uFbCols = { value: 1 }
      shader.uniforms.uFbRows = { value: 1 }
      shader.uniforms.uFbFrame = { value: 0 }
      this.instFbShader = shader
      shader.fragmentShader = `
        uniform float uFbCols;
        uniform float uFbRows;
        uniform float uFbFrame;
      ` + shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        if (uFbCols > 1.0 || uFbRows > 1.0) {
          float total = uFbCols * uFbRows;
          float idx = mod(uFbFrame, total);
          vec2 cell = floor(vMapUv * vec2(uFbCols, uFbRows));
          float cu = mod(idx, uFbCols);
          float cv = floor(idx / uFbCols);
          if (abs(cell.x - cu) > 0.5 || abs(cell.y - cv) > 0.5) discard;
        }`
      )
    }
    this.instMatFx.needsUpdate = true
  }

  private findTexture(textures: TextureAsset[]) {
    return textures.find((t) => t.id === this.doc.render.textureId)
  }

  /** 实体粒子：每帧写实例矩阵与颜色（alpha 折进颜色，近似的透明衰减） */
  private flushInst(n: number, col: Float32Array, siz: Float32Array) {
    const inst = this.inst
    if (!inst) return
    const d = this.dummy
    // Unity ParticleSystemRenderer RenderAlignment：View=0 / World=1 / Local=2 / Facing=3 / Velocity=4
    const align = Number(this.doc.render?.align ?? 0)
    // Unity lengthScale：沿网格长度轴（本地 Z）拉伸；velocityScale 沿速度方向拉伸（本路径未实现）
    const lengthScale = Number(this.doc.render?.lengthScale) > 0 ? Number(this.doc.render?.lengthScale) : 1
    // 几何均匀缩放 = meshBounds 最大轴（缺失按 1）；不再用 legacy 手工 meshScale 倍率。
    const boundsAxis = meshBoundsMaxAxis(this.doc.render)
    const m4 = new THREE.Matrix4()
    const up = new THREE.Vector3(0, 1, 0)
    const look = new THREE.Vector3()
    const rollQ = new THREE.Quaternion()
    const zAxis = new THREE.Vector3(0, 0, 1)
    const camQ = this.camera ? this.camera.quaternion : null
    for (let i = 0; i < n; i++) {
      const s = Math.max(0.001, siz[i] * boundsAxis)
      d.position.set(this.px[i], this.py[i], this.pz[i])
      const a = this.angle[i]
      const sd = this.seed[i]
      // startRotation 生成的绕 Z 初始 roll；各对齐模式在朝向基底下复合，不拍平。
      rollQ.setFromAxisAngle(zAxis, a)
      if (align === 2 || align === 1) {
        // Local / World：保留 startRotation 姿态，不清成单位四元数
        d.quaternion.copy(rollQ)
      } else if (align === 4) {
        // Velocity：朝速度方向，再复合 start roll
        look.set(this.vx[i], this.vy[i], this.vz[i])
        if (look.lengthSq() > 1e-8) {
          m4.lookAt(d.position, look.add(d.position), up)
          d.quaternion.setFromRotationMatrix(m4)
          d.quaternion.multiply(rollQ)
        } else {
          d.quaternion.copy(rollQ)
        }
      } else if (align === 0) {
        // View：相机公告板复合 start roll（camQ * roll）
        if (camQ) d.quaternion.multiplyQuaternions(camQ, rollQ)
        else d.quaternion.copy(rollQ)
      } else if (align === 3) {
        // Facing：朝速度方向复合 start roll；无速度时退相机 * roll
        look.set(this.vx[i], this.vy[i], this.vz[i])
        if (look.lengthSq() > 1e-8) {
          m4.lookAt(d.position, look.add(d.position), up)
          d.quaternion.setFromRotationMatrix(m4)
          d.quaternion.multiply(rollQ)
        } else if (camQ) {
          d.quaternion.multiplyQuaternions(camQ, rollQ)
        } else {
          d.quaternion.copy(rollQ)
        }
      } else {
        d.rotation.set(a * 1.2 + sd * 6.283, a * 0.75 + sd * 4.1, a)
      }
      d.scale.set(s, s, s * lengthScale)
      d.updateMatrix()
      inst.setMatrixAt(i, d.matrix)
      const alpha = Math.min(1, col[i * 4 + 3])
      const tint = 0.95 * (0.45 + 0.55 * alpha)
      // 实体走光照材质，颜色按 0..1 归一，避免亮部全部过曝成白块
      this.tmpColor.setRGB(
        Math.min(1, col[i * 4] * tint),
        Math.min(1, col[i * 4 + 1] * tint),
        Math.min(1, col[i * 4 + 2] * tint)
      )
      inst.setColorAt(i, this.tmpColor)
    }
    inst.count = n
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  }

  /** 实体粒子的几何：碎片/方块/晶体/碎石 */
  private meshGeometry(kind: MeshParticleGeo): THREE.BufferGeometry {
    switch (kind) {
      case 'box':
        return new THREE.BoxGeometry(0.7, 0.7, 0.7, 1, 1, 1)
      case 'crystal':
        return new THREE.OctahedronGeometry(0.62, 0)
      case 'rock':
        return new THREE.DodecahedronGeometry(0.6, 0)
      case 'sphere':
        return new THREE.SphereGeometry(0.5, 24, 16)
      case 'hemisphere':
        return new THREE.SphereGeometry(0.5, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2)
      case 'plane':
        return new THREE.PlaneGeometry(1, 1)
      case 'cylinder':
        return new THREE.CylinderGeometry(0.5, 0.5, 1, 24, 1, true)
      case 'cone':
        return new THREE.ConeGeometry(0.5, 1, 24, 1, true)
      case 'torus':
        return new THREE.TorusGeometry(0.4, 0.12, 16, 48)
      case 'ring':
        return new THREE.TorusGeometry(0.46, 0.04, 12, 48)
      case 'disc':
        return new THREE.CircleGeometry(0.5, 48)
      default:
        return new THREE.TetrahedronGeometry(0.62, 0)
    }
  }

  /** 按需创建/重建实例化实体几何（数量或形状变了就重建） */
  private ensureInst() {
    const r = this.doc.render
    const asset = r.meshAsset || ''
    // FBX 网格：优先用包里的真实几何；加载完成前先不建实例（避免先渲染成碎石再闪变）
    if (asset) {
      const resolveKey = r.meshGuid || asset
      if (this.instAssetSub !== asset) {
        this.instAssetSub = asset
        onMeshReady(resolveKey, () => {
          this.instKey = ''
        })
      }
      const geo = getMesh(resolveKey)
      if (!geo) return
      const key = `fbx:${resolveKey}|${this.max}`
      if (this.inst && this.instKey === key) return
      this.rebuildInst(geo, this.instMatFx, key)
      this.instMatFx.map = this.texture
      this.instMatFx.needsUpdate = true
      return
    }
    const key = `${r.meshGeo || 'shard'}|${this.max}`
    if (this.inst && this.instKey === key) return
    this.rebuildInst(this.meshGeometry(r.meshGeo || 'shard'), this.instMat, key)
  }

  private rebuildInst(geo: THREE.BufferGeometry, mat: THREE.Material, key: string) {
    if (this.inst) {
      this.root.remove(this.inst)
      if (!this.instAssetSub) this.inst.geometry.dispose()
      this.inst.dispose()
      this.inst = undefined
    }
    const mesh = new THREE.InstancedMesh(geo, mat, this.max)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.raycast = () => {}
    mesh.castShadow = false
    // Unity sortingFudge：粒子排序/深度偏置，落到实例渲染顺序上
    mesh.renderOrder = 3 + (Number(this.doc.render?.sortingFudge) || 0)
    this.inst = mesh
    this.instKey = key
    this.root.add(mesh)
  }

  private buildGeometry(max: number): THREE.InstancedBufferGeometry {
    const base = new THREE.PlaneGeometry(1, 1)
    const geo = new THREE.InstancedBufferGeometry()
    geo.setIndex(base.getIndex())
    geo.setAttribute('position', base.getAttribute('position'))
    geo.setAttribute('uv', base.getAttribute('uv'))
    geo.setAttribute('normal', base.getAttribute('normal'))
    const make = (n: number, size: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size)
      a.setUsage(THREE.DynamicDrawUsage)
      return a
    }
    geo.setAttribute('iPos', make(max, 3))
    geo.setAttribute('iVel', make(max, 3))
    geo.setAttribute('iColor', make(max, 4))
    geo.setAttribute('iSize', make(max, 1))
    geo.setAttribute('iRot', make(max, 1))
    geo.setAttribute('iStretch', make(max, 1))
    geo.setAttribute('iSeed', make(max, 1))
    geo.setAttribute('iProg', make(max, 1))
    geo.setAttribute('iTile', make(max, 1))
    geo.instanceCount = 0
    return geo
  }

  setMax(max: number) {    max = Math.round(clamp(max, 1, 20000))
    if (max === this.max && this.count >= 0 && this.px.length === max) return
    this.max = max
    this.count = 0
    const arr = (n: number) => new Float32Array(n)
    this.px = arr(max)
    this.py = arr(max)
    this.pz = arr(max)
    this.vx = arr(max)
    this.vy = arr(max)
    this.vz = arr(max)
    this.age = arr(max)
    this.life = arr(max)
    this.angle = arr(max)
    this.angVel = arr(max)
    this.seed = arr(max)
    this.tile = arr(max).fill(-1)
    const old = this.geo
    const base = new THREE.PlaneGeometry(1, 1)
    const geo = new THREE.InstancedBufferGeometry()
    geo.setIndex(base.getIndex())
    geo.setAttribute('position', base.getAttribute('position'))
    geo.setAttribute('uv', base.getAttribute('uv'))
    geo.setAttribute('normal', base.getAttribute('normal'))
    const make = (n: number, size: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size)
      a.setUsage(THREE.DynamicDrawUsage)
      return a
    }
    geo.setAttribute('iPos', make(max, 3))
    geo.setAttribute('iVel', make(max, 3))
    geo.setAttribute('iColor', make(max, 4))
    geo.setAttribute('iSize', make(max, 1))
    geo.setAttribute('iRot', make(max, 1))
    geo.setAttribute('iStretch', make(max, 1))
    geo.setAttribute('iSeed', make(max, 1))
    geo.setAttribute('iProg', make(max, 1))
    geo.setAttribute('iTile', make(max, 1))
    geo.instanceCount = 0
    this.geo = geo
    this.mesh.geometry = geo
    this.attrs = {
      pos: geo.getAttribute('iPos') as THREE.InstancedBufferAttribute,
      vel: geo.getAttribute('iVel') as THREE.InstancedBufferAttribute,
      color: geo.getAttribute('iColor') as THREE.InstancedBufferAttribute,
      size: geo.getAttribute('iSize') as THREE.InstancedBufferAttribute,
      rot: geo.getAttribute('iRot') as THREE.InstancedBufferAttribute,
      stretch: geo.getAttribute('iStretch') as THREE.InstancedBufferAttribute,
      seed: geo.getAttribute('iSeed') as THREE.InstancedBufferAttribute,
      prog: geo.getAttribute('iProg') as THREE.InstancedBufferAttribute,
      tile: geo.getAttribute('iTile') as THREE.InstancedBufferAttribute
    }
    old.dispose()
    this.lutKey = ''
  }

  private clusterCount() {
    const n = this.overrides.clusters ?? this.doc.clusters ?? 1
    return Math.max(1, Math.min(12, Math.round(n)))
  }

  /** 簇的分布中心：多簇时落在一条错落圆环上，单簇就是原点 */
  private ensureClusters() {
    const n = this.clusterCount()
    const rad = Math.max(0, this.doc.clusterRadius ?? 0)
    const key = `${n}|${rad.toFixed(3)}`
    if (key === this.clusterKey) return
    this.clusterKey = key
    const out: Array<[number, number, number]> = []
    for (let i = 0; i < n; i++) {
      if (n === 1) {
        out.push([0, 0, 0])
        continue
      }
      const a = (i / n) * Math.PI * 2 + 0.55
      const r = rad * (0.58 + 0.42 * (i % 2 === 0 ? 1 : 0.72))
      out.push([Math.cos(a) * r, 0.02 * (i % 2), Math.sin(a) * r])
    }
    this.clusterPos = out
  }

  applySettings(textures: TextureAsset[]) {
    const r = this.doc.render
    this.resolveTracks()
    this.mesh.visible = this.doc.visible
    this.mat.uniforms.uOpacity.value = r.opacity
    this.mat.uniforms.uAlign.value = this.doc.spin.align
    this.mat.uniforms.uFlat.value = r.orient === 'flat' ? 1 : 0
    this.mat.uniforms.uVertical.value = r.orient === 'vertical' ? 1 : 0
    // RenderAlignment: 0=View(朝相机) 其它(World/Local/Velocity…)都按对象坐标系摆
    this.mat.uniforms.uLocal.value = r.orient !== 'flat' && this.doc.spin.align > 0 ? 1 : 0
    const asp = r.sizeAspect || [1, 1]
    this.mat.uniforms.uAspect.value.set(asp[0] || 1, asp[1] || 1)
    switch (r.blend) {
      case 'alpha':
        this.mat.blending = THREE.NormalBlending
        this.mat.uniforms.uHot.value = 0
        this.mat.uniforms.uFlicker.value = 0.35
        break
      case 'multiply':
        this.mat.blending = THREE.MultiplyBlending
        this.mat.premultipliedAlpha = true
        this.mat.uniforms.uHot.value = 0
        this.mat.uniforms.uFlicker.value = 0
        break
      default:
        this.mat.blending = THREE.AdditiveBlending
        this.mat.uniforms.uHot.value = 0.16
        this.mat.uniforms.uFlicker.value = 0.8
    }
    const asset = this.findTexture(textures)
    // 竖向有方向性的贴图：+Y 沿速度对齐，且不做纵向镜像（否则火焰会上下颠倒）
    const gen = asset?.gen || ''
    const vertical = gen === 'flame' || gen === 'beam'
    this.mat.uniforms.uAxis.value = vertical ? 1 : 0
    this.mat.uniforms.uFlipV.value = vertical ? 0 : 1
    // 烟雾层不该有白热核，否则大团粒子会整片过曝
    const hot = r.textureId === 'tex_smoke' ? 0.05 : 0.18
    if (this.mat.blending === THREE.AdditiveBlending) this.mat.uniforms.uHot.value = hot
    const tex = getTexture(asset)
    if (tex !== this.texture) {
      this.texture = tex
      this.mat.uniforms.uMap.value = tex
    }
    // Unity _AlphaOverride 贴图 + 通道掩码（回退路径）；贴图不可解析时 uHasAlpha=0 直通。
    const alphaTid = (this.doc.mat as any)?.alphaTexId
    const alphaAsset = alphaTid ? textures.find((t) => t.id === alphaTid) : undefined
    const alphaTex = alphaAsset ? getTexture(alphaAsset) : null
    this.mat.uniforms.uAlphaMap.value = alphaTex || getTexture(undefined)
    const ov = (this.doc.mat as any)?.alphaOv
    ;(this.mat.uniforms.uAlphaOv.value as THREE.Vector4).set(
      Number(ov?.[0]) || 0, Number(ov?.[1]) || 0, Number(ov?.[2]) || 0, Number(ov?.[3]) || 0
    )
    this.mat.uniforms.uHasAlpha.value = alphaTex ? 1 : 0
    this.root.visible = this.doc.visible
    if (r.maxCount !== this.max) this.setMax(r.maxCount)
    // 实体几何模式：贴片隐藏，实例化几何接管
    const meshMode = r.mode === 'mesh' || Number(r.mode) === 4
    this.mesh.visible = !meshMode
    if (meshMode) {
      this.ensureInst()
      if (this.inst) this.inst.visible = true
      this.instMat.blending = r.blend === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending
      this.instMat.transparent = r.blend === 'additive'
      this.instMat.opacity = r.opacity
      this.instMat.needsUpdate = true
      this.instMatFx.blending = r.blend === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending
      this.instMatFx.opacity = r.opacity
      this.instMatFx.map = this.texture
      // Unity 的网格粒子普遍依赖贴图 alpha 裁形（软面片 / 水波网格）。
      // 不裁的话，网格自身的 UV 边界会把整张网画成线框,看起来像一堆乱线。
      this.instMatFx.alphaTest = r.blend === 'alpha' && !!this.texture ? 0.28 : 0
      this.instMatFx.needsUpdate = true
    } else if (this.inst) {
      this.inst.visible = false
    }
    // 序列帧：只有开了 flipbook 且贴图确实是图集时才按格子采样
    const fb = r.flipbook
    const fbOn = !!fb?.enabled
    this.mat.uniforms.uFlipCols.value = fbOn ? Math.max(1, Math.round(fb!.cols)) : 0
    this.mat.uniforms.uFlipRows.value = fbOn ? Math.max(1, Math.round(fb!.rows)) : 1
    this.mat.uniforms.uFlipMode.value = fbOn && !fb!.holdLast ? 1 : 0
    this.mat.uniforms.uFlipFps.value = fbOn ? Math.max(1, fb!.fps) : 20
    const uvS = r.uvScale || [1, 1]
    const uvO = r.uvOffset || [0, 0]
    ;(this.mat.uniforms.uUvScale.value as THREE.Vector2).set(uvS[0], uvS[1])
    ;(this.mat.uniforms.uUvOffset.value as THREE.Vector2).set(uvO[0], uvO[1])

    const key = JSON.stringify([
      this.doc.sizeCurve,
      this.doc.speedCurve,
      this.doc.spinCurve,
      this.doc.gradient,
      this.doc.velOverLife
    ])
    if (key !== this.lutKey) {
      this.curveLUT = buildCurveLUT(this.doc.sizeCurve, 64)
      this.speedLUT = buildCurveLUT(this.doc.speedCurve, 64)
      this.spinLUT = buildCurveLUT(this.doc.spinCurve, 64)
      this.colorLUT = buildGradientLUT(this.doc.gradient, 64)
      const vo = this.doc.velOverLife
      if (vo) {
        this.velXLUT = buildCurveLUT(vo.x, 64)
        this.velYLUT = buildCurveLUT(vo.y, 64)
        this.velZLUT = buildCurveLUT(vo.z, 64)
      }
      this.lutKey = key
    }
  }

  reset() {
    this.count = 0
    this.geo.instanceCount = 0
    this.rateAcc = 0
    this.burstTimer = 0
    this.emitElapsed = 0
    this.delayElapsed = 0
    this.emitStarted = false
    this.inject.length = 0
    this.seedRand(this.doc.name)
  }

  private sampleDir(base: THREE.Vector3, spreadDeg: number, out: THREE.Vector3) {
    const spread = THREE.MathUtils.degToRad(spreadDeg)
    if (spread <= 0.0001) {
      out.copy(base)
      return out
    }
    // 圆锥内均匀采样
    const cosT = lerp(Math.cos(spread), 1, this.rand())
    const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT))
    const phi = this.rand() * Math.PI * 2
    const t1 = new THREE.Vector3()
    const t2 = new THREE.Vector3()
    if (Math.abs(base.y) > 0.99) t1.set(1, 0, 0)
    else t1.crossVectors(base, UP).normalize()
    t2.crossVectors(base, t1).normalize()
    out
      .copy(base)
      .multiplyScalar(cosT)
      .addScaledVector(t1, Math.cos(phi) * sinT)
      .addScaledVector(t2, Math.sin(phi) * sinT)
      .normalize()
    return out
  }

  /** 由子发射器注入的粒子：直接落在给定位置，速度继承父粒子并随机扩散 */
  private emitInjected(p: { x: number; y: number; z: number; vx: number; vy: number; vz: number; spread: number }) {
    if (this.count >= this.max) return
    const e = this.doc.emission
    const m = this.motionOf()
    const s = this.doc.spin
    const i = this.count++
    const rnd = (a: number, b: number) => a + this.rand() * (b - a)

    const base = new THREE.Vector3(p.vx, p.vy, p.vz)
    if (base.lengthSq() < 1e-8) base.set(0, 1, 0)
    base.normalize()
    // 触地注入时父速度是朝下的，直接沿用会让子粒子下一秒就摔穿地面——统一反射成向上
    if (base.y < 0) base.y = Math.abs(base.y) * 0.7
    const dir = this.sampleDir(base, p.spread, new THREE.Vector3())
    const speed = rnd(m.speedMin, m.speedMax)

    this.px[i] = p.x
    this.py[i] = Math.max(0, p.y)
    this.pz[i] = p.z
    this.vx[i] = dir.x * speed
    this.vy[i] = dir.y * speed
    this.vz[i] = dir.z * speed
    this.age[i] = 0
    this.life[i] = Math.max(0.02, rnd(e.lifetimeMin, e.lifetimeMax))
    this.angle[i] = THREE.MathUtils.degToRad(rnd(s.angleMin, s.angleMax))
    this.angVel[i] = THREE.MathUtils.degToRad(rnd(s.speedMin, s.speedMax))
    this.seed[i] = this.rand()
    this.tile[i] = -1
  }

  private motionOf() {
    return this.doc.motion
  }

  /** 父系统调用：在一点注入一簇粒子（spread 为方向随机，度；at 为事件发生的时间点） */
  spawnBurst(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    count: number,
    spread: number,
    at = this.emitElapsed
  ) {
    for (let k = 0; k < count; k++) this.inject.push({ x, y, z, vx, vy, vz, spread, at })
  }

  private emitOne() {
    if (this.count >= this.max) return
    const e = this.doc.emission
    const m = this.doc.motion
    const s = this.doc.spin
    const i = this.count++

    this.ensureClusters()
    const cp = this.clusterPos[Math.floor(this.rand() * this.clusterPos.length)] || [0, 0, 0]
    const emitRadius = this.overrides.radius ?? e.radius

    const shape: ShapeKind = e.shape
    let ox = cp[0]
    let oy = cp[1]
    let oz = cp[2]
    let nx = 0
    let ny = 0
    let nz = 0

    const rnd = (a: number, b: number) => a + this.rand() * (b - a)
    // Unity Shape.arc（角度制 0..360）与 radiusThickness（1 体积 / 0 表面）
    const arcRad = (Number(e.arc ?? e.spread ?? 360) * Math.PI) / 180
    const thick = typeof e.radiusThickness === 'number' ? e.radiusThickness : e.surface ? 0 : 1
    const sc = Array.isArray(e.shapeScale) ? e.shapeScale : Array.isArray(e.size) ? e.size : [1, 1, 1]

    switch (shape) {
      case 'sphere': {
        const u = this.rand()
        const v = this.rand()
        const theta = u * arcRad
        const phi = Math.acos(2 * v - 1)
        const rad = thick >= 0.999 ? emitRadius * Math.cbrt(this.rand()) : emitRadius
        nx = Math.sin(phi) * Math.cos(theta)
        ny = Math.cos(phi)
        nz = Math.sin(phi) * Math.sin(theta)
        ox += nx * rad
        oy += ny * rad
        oz += nz * rad
        break
      }
      case 'hemisphere': {
        // 探针实测：Unity Hemisphere 占 +Z 半空间（z≥0），底面在 XY
        const theta = this.rand() * arcRad
        const phi = Math.acos(this.rand()) // 0..π/2，极轴 +Z
        const rad = thick >= 0.999 ? emitRadius * Math.cbrt(this.rand()) : emitRadius
        nx = Math.sin(phi) * Math.cos(theta)
        ny = Math.sin(phi) * Math.sin(theta)
        nz = Math.cos(phi)
        ox += nx * rad
        oy += ny * rad
        oz += nz * rad
        break
      }
      case 'box': {
        ox += rnd(-sc[0] / 2, sc[0] / 2)
        oy += rnd(-sc[1] / 2, sc[1] / 2)
        oz += rnd(-sc[2] / 2, sc[2] / 2)
        break
      }
      case 'rectangle': {
        // 探针实测：Rectangle 在 XY 平面
        ox += rnd(-sc[0] / 2, sc[0] / 2)
        oy += rnd(-sc[1] / 2, sc[1] / 2)
        break
      }
      case 'circle': {
        const a = this.rand() * arcRad
        const r = thick >= 0.999 ? emitRadius * Math.sqrt(this.rand()) : emitRadius
        nx = Math.cos(a)
        ny = Math.sin(a)
        ox += Math.cos(a) * r
        oy += Math.sin(a) * r
        break
      }
      case 'ring': {
        const a = this.rand() * arcRad
        const r = emitRadius + rnd(-0.06, 0.06) * emitRadius
        nx = Math.cos(a)
        ny = Math.sin(a)
        ox += Math.cos(a) * r
        oy += Math.sin(a) * r
        break
      }
      case 'singleSidedEdge': {
        // 探针 3b.1：全长 = 2·radius（半长 = radius），不消费 emission.length。沿本地 X，粒子朝 +Y。
        ox += rnd(-emitRadius, emitRadius)
        ny = 1
        break
      }
      case 'cone': {
        const a = this.rand() * arcRad
        const r = emitRadius * Math.sqrt(this.rand())
        ox += Math.cos(a) * r
        oy += Math.sin(a) * r
        break
      }
      default:
        break
    }

    const base = new THREE.Vector3(m.direction[0], m.direction[1], m.direction[2])
    if (base.lengthSq() < 1e-8) base.set(0, 1, 0)
    base.normalize()

    const dir = new THREE.Vector3()
    if (shape === 'cone') {
      // 探针 3b.2：Unity 全顶角 θ → 采样半角 β，tan(β) = 0.5·tan(θ)；θ clamp <90° 防 tan 发散。
      const thetaDeg = Math.min(Number(e.coneAngle) || 25, 89.9)
      const betaDeg = THREE.MathUtils.radToDeg(
        Math.atan(0.5 * Math.tan(THREE.MathUtils.degToRad(thetaDeg)))
      )
      this.sampleDir(base, betaDeg, dir)
    } else if (shape === 'sphere' && !e.surface) {
      dir.set(nx, ny, nz).addScaledVector(base, 0.35).normalize()
      this.sampleDir(dir, m.spread, dir)
    } else {
      this.sampleDir(base, m.spread, dir)
    }

    // Unity ShapeModule 位姿：scale(撒点内已完成) → rotation(欧拉角, 度) → translate(position)。
    const sp = Array.isArray(e.shapePosition) ? e.shapePosition : [0, 0, 0]
    const sr = Array.isArray(e.shapeRotation) ? e.shapeRotation : [0, 0, 0]
    const poseQ = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(Number(sr[0]) || 0),
        THREE.MathUtils.degToRad(Number(sr[1]) || 0),
        THREE.MathUtils.degToRad(Number(sr[2]) || 0),
        'XYZ'
      )
    )
    const off = new THREE.Vector3(ox, oy, oz).applyQuaternion(poseQ)
    const dirR = dir.clone().applyQuaternion(poseQ)
    const nrm = new THREE.Vector3(nx, ny, nz).applyQuaternion(poseQ)
    ox = off.x + (Number(sp[0]) || 0)
    oy = off.y + (Number(sp[1]) || 0)
    oz = off.z + (Number(sp[2]) || 0)
    dir.copy(dirR)
    nx = nrm.x; ny = nrm.y; nz = nrm.z

    const speed = rnd(m.speedMin, m.speedMax)
    this.px[i] = ox
    this.py[i] = oy
    this.pz[i] = oz
    this.vx[i] = dir.x * speed + nx * m.radial
    this.vy[i] = dir.y * speed + ny * m.radial
    this.vz[i] = dir.z * speed + nz * m.radial
    this.age[i] = 0
    this.life[i] = Math.max(0.02, rnd(e.lifetimeMin, e.lifetimeMax))
    this.angle[i] = THREE.MathUtils.degToRad(rnd(s.angleMin, s.angleMax))
    this.angVel[i] = THREE.MathUtils.degToRad(rnd(s.speedMin, s.speedMax))
    this.seed[i] = this.rand()
    this.tile[i] = -1
  }

  /** 只推进模拟，不写属性（预演/快进用） */
  simulate(dt: number) {
    const e = this.doc.emission
    const m = this.doc.motion

    // Unity 的 Start Delay：系统先等这么久才开始发射/模拟（近半数系统用到，抹掉就会所有层同时起爆）
    const delay = Number(e.delay) || 0
    if (delay > 0) {
      if (this.delayElapsed + dt <= delay) {
        this.delayElapsed += dt
        return
      }
      const skip = delay - this.delayElapsed
      this.delayElapsed = delay
      dt = Math.max(0, dt - skip)
      if (dt <= 0) return
    }

    if (!this.emitStarted) {
      this.emitStarted = true
      if (e.burst) {
        for (let k = 0; k < e.burstCount; k++) this.emitOne()
      }
      this.burstTimer = 0
    }

    this.emitElapsed += dt
    const emitting = e.duration <= 0 || this.emitElapsed < e.duration

    // 子发射注入（父粒子死亡/触地时压进来的）：只放行事件时间已到的，快进回放才能对齐
    if (this.inject.length) {
      const now = this.emitElapsed
      const pending: typeof this.inject = []
      const ready: typeof this.inject = []
      for (const it of this.inject) (it.at <= now + 1e-4 ? ready : pending).push(it)
      this.inject = pending
      for (const it of ready) this.emitInjected(it)
    }

    if (emitting && e.rate > 0) {
      this.rateAcc += e.rate * dt
      let n = Math.floor(this.rateAcc)
      this.rateAcc -= n
      while (n-- > 0) this.emitOne()
    }
    if (e.burst && emitting && e.burstInterval > 0) {
      this.burstTimer += dt
      while (this.burstTimer >= e.burstInterval) {
        this.burstTimer -= e.burstInterval
        for (let k = 0; k < e.burstCount; k++) this.emitOne()
      }
    }

    const step = dt
    const sub = this.doc.sub
    const col = this.doc.collide
    const floorY = col?.enabled ? col.floor : 0
    for (let i = 0; i < this.count; i++) {
      this.age[i] += step
      const lt0 = this.age[i] / this.life[i]
      let hitGround = false
      if (sub?.enabled && sub.trigger === 'ground' && this.py[i] < floorY) hitGround = true
      // 碰撞面「直接消亡」模式：撞线即死，与寿命结束走同一条清理分支
      if (col?.enabled && col.kill && this.py[i] < floorY) hitGround = true
      if (lt0 >= 1 || hitGround) {
        // 子发射：消亡 / 触地时把位置与（按 inherit 缩放的）速度交给引擎路由
        if (sub?.enabled && (hitGround || sub.trigger === 'death') && this.onSpawn) {
          const inh = Math.max(0, Math.min(1, sub.inherit))
          this.onSpawn(
            this.px[i],
            Math.max(0, this.py[i]),
            this.pz[i],
            this.vx[i] * inh,
            this.vy[i] * inh,
            this.vz[i] * inh,
            this.emitElapsed,
            Math.max(0, sub.spread)
          )
        }
        // swap-remove
        const last = this.count - 1
        if (i !== last) {
          this.px[i] = this.px[last]
          this.py[i] = this.py[last]
          this.pz[i] = this.pz[last]
          this.vx[i] = this.vx[last]
          this.vy[i] = this.vy[last]
          this.vz[i] = this.vz[last]
          this.age[i] = this.age[last]
          this.life[i] = this.life[last]
          this.angle[i] = this.angle[last]
          this.angVel[i] = this.angVel[last]
          this.seed[i] = this.seed[last]
          this.tile[i] = this.tile[last]
        }
        this.count--
        i--
        continue
      }

      this.vy[i] += m.gravity[1] * step
      this.vx[i] += m.gravity[0] * step
      this.vz[i] += m.gravity[2] * step

      const damp = 1 / (1 + m.damping * step)
      this.vx[i] *= damp
      this.vy[i] *= damp
      this.vz[i] *= damp

      const t01 = clamp01(lt0)
      const slot = this.seed[i]
      const tr = this.tr

      // Force over Lifetime：加速度 v += F·step（本地轴）。
      // space：0=Local / 1=World；randomized：随机方向（方向由粒子随机槽确定性派生）。
      const forceSpace = scalarNum(tr.forceSpace, 0)
      const forceRandom = scalarBool(tr.forceRandom, false)
      if (tr.forceX || tr.forceY || tr.forceZ) {
        let fx = tr.forceX ? evalMinMax(tr.forceX, t01, slot) : 0
        let fy = tr.forceY ? evalMinMax(tr.forceY, t01, slot) : 0
        let fz = tr.forceZ ? evalMinMax(tr.forceZ, t01, slot) : 0
        if (forceRandom) {
          const m = Math.sqrt(fx * fx + fy * fy + fz * fz)
          if (m > 1e-6) {
            const th = slot * Math.PI * 2
            const u = (((slot * 7.13) % 1) * 2 - 1)
            const rr = Math.sqrt(Math.max(0, 1 - u * u))
            fx = rr * Math.cos(th) * m
            fy = u * m
            fz = rr * Math.sin(th) * m
          }
        }
        // World 空间：本回退路径未传入发射器世界四元数，World 真值出现时再补轴变换。
        void forceSpace
        this.vx[i] += fx * step
        this.vy[i] += fy * step
        this.vz[i] += fz * step
      }

      // Limit Velocity over Lifetime：限速钳制（separateAxes 逐轴）+ 线性阻力 + Dampen。
      // dampen：限速区内 speed -= speed·dampen·dt；mulSize/mulVel：drag 乘粒径 / 乘速度。
      const dampen = scalarNum(tr.limitDampen, 0)
      const mulSize = scalarBool(tr.mulSize, false)
      const mulVel = scalarBool(tr.mulVel, false)
      const separate = tr.limitSeparate
        ? scalarBool(tr.limitSeparate, false)
        : !!(tr.limitX && tr.limitY && tr.limitZ)
      if (tr.limit || tr.drag || separate || dampen > 0) {
        let limited = false
        if (separate) {
          const lx = evalMinMax(tr.limitX!, t01, slot)
          const ly = evalMinMax(tr.limitY!, t01, slot)
          const lz = evalMinMax(tr.limitZ!, t01, slot)
          if (Math.abs(this.vx[i]) > lx) { this.vx[i] = Math.sign(this.vx[i]) * lx; limited = true }
          if (Math.abs(this.vy[i]) > ly) { this.vy[i] = Math.sign(this.vy[i]) * ly; limited = true }
          if (Math.abs(this.vz[i]) > lz) { this.vz[i] = Math.sign(this.vz[i]) * lz; limited = true }
        } else if (tr.limit) {
          const l = evalMinMax(tr.limit, t01, slot)
          const sp = Math.sqrt(this.vx[i] ** 2 + this.vy[i] ** 2 + this.vz[i] ** 2)
          if (sp > l && sp > 1e-6) {
            const k = l / sp
            this.vx[i] *= k
            this.vy[i] *= k
            this.vz[i] *= k
            limited = true
          }
        }
        if (dampen > 0 && limited) {
          const k = Math.max(0, 1 - dampen * step)
          this.vx[i] *= k
          this.vy[i] *= k
          this.vz[i] *= k
        }
        if (tr.drag) {
          let d = evalMinMax(tr.drag, t01, slot)
          if (mulSize) d *= Math.max(0, this.doc.sizeBase || 1)
          if (mulVel) d *= Math.sqrt(this.vx[i] ** 2 + this.vy[i] ** 2 + this.vz[i] ** 2)
          if (d > 0) {
            const k = Math.max(0, 1 - d * step)
            this.vx[i] *= k
            this.vy[i] *= k
            this.vz[i] *= k
          }
        }
      }

      if (m.turbulence > 0) {
        const ts = m.turbulenceScale
        const ph = this.emitElapsed * 1.6
        this.vx[i] += Math.sin(this.py[i] * ts * 3.1 + this.px[i] * ts * 1.7 + ph) * m.turbulence * step
        this.vy[i] += Math.cos(this.px[i] * ts * 2.3 + this.pz[i] * ts * 1.9 + ph * 0.8) * m.turbulence * step
        this.vz[i] += Math.sin(this.pz[i] * ts * 2.7 + this.py[i] * ts * 2.1 + ph * 1.2) * m.turbulence * step
      }

      // 分层噪声：多倍频程的连续扰动场，叠在速度上并按 damping 收敛。
      // tracks.noise.strength / frequency / scrollSpeed / damping / octaveCount /
      // octaveMultiplier / octaveScale 有 api 真值时优先消费；无真值轨回退 legacy doc.noise。
      const nz = this.doc.noise
      const nStrength = tr.noiseStrength ? evalMinMax(tr.noiseStrength, t01, slot) : nz?.enabled ? nz.strength : 0
      const nFreq = tr.noiseFreq ? evalMinMax(tr.noiseFreq, t01, slot) : nz?.enabled ? nz.frequency : 1
      const nScroll = tr.noiseScroll ? scalarNum(tr.noiseScroll, 0) : Number(nz?.scroll) || 0
      const nDamping = tr.noiseDamping ? scalarBool(tr.noiseDamping, true) : nz ? Boolean(nz.damping) : true
      const nOct = Math.max(1, Math.min(6, Math.round(tr.noiseOctaves ? scalarNum(tr.noiseOctaves, 1) : nz?.octaves || 1)))
      const nOctMult = tr.noiseOctMult ? scalarNum(tr.noiseOctMult, 0.5) : 0.5
      const nOctScale = tr.noiseOctScale ? scalarNum(tr.noiseOctScale, 2) : 2
      if (nStrength > 0) {
        const f = Math.max(0.05, nFreq)
        const ph = this.emitElapsed * nScroll
        let ax = 0
        let ay = 0
        let az = 0
        let amp = 1
        let norm = 0
        for (let oc = 0; oc < nOct; oc++) {
          const fr = f * Math.pow(nOctScale, oc)
          const x = this.px[i] * fr
          const y = this.py[i] * fr
          const z = this.pz[i] * fr
          // 三个方向各用一组交叉正弦，场是空间连续的，不会每颗粒子各自乱抖
          ax += Math.sin(y + ph) * Math.cos(z - ph * 0.7) * amp
          ay += Math.sin(z + ph * 1.3) * Math.cos(x - ph * 0.5) * amp
          az += Math.sin(x + ph * 0.9) * Math.cos(y - ph * 1.1) * amp
          norm += amp
          amp *= nOctMult
        }
        ax /= norm
        ay /= norm
        az /= norm
        this.vx[i] += ax * nStrength * step
        this.vy[i] += ay * nStrength * step
        this.vz[i] += az * nStrength * step
        if (nDamping) {
          const nd = 1 / (1 + nStrength * step)
          this.vx[i] *= nd
          this.vy[i] *= nd
          this.vz[i] *= nd
        }
      }

      if (m.swirl !== 0) {
        const a = m.swirl * step
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        const tvx = this.vx[i] * ca - this.vz[i] * sa
        const tvz = this.vx[i] * sa + this.vz[i] * ca
        this.vx[i] = tvx
        this.vz[i] = tvz
      }

      // 生命内速度 / 自旋倍率曲线
      const li = Math.min(63, Math.max(0, Math.round(lt0 * 63)))
      const spd = this.speedLUT[li]
      const spr = this.spinLUT[li]

      // 生命内附加速度（世界三轴曲线）：与初速无关，直接给位移，对应 Unity Velocity over Lifetime
      const vo = this.doc.velOverLife
      if (vo?.enabled) {
        this.px[i] += this.velXLUT[li] * step
        this.py[i] += this.velYLUT[li] * step
        this.pz[i] += this.velZLUT[li] * step
      }

      this.px[i] += this.vx[i] * step * spd
      this.py[i] += this.vy[i] * step * spd
      this.pz[i] += this.vz[i] * step * spd

      // 碰撞反弹：法向按 bounce 反射，切向按 friction 保留，贴地后再滚一小段
      if (col?.enabled && !col.kill && this.py[i] < col.floor) {
        this.py[i] = col.floor
        if (this.vy[i] < 0) this.vy[i] = -this.vy[i] * Math.max(0, Math.min(1, col.bounce))
        const fr = Math.max(0, Math.min(1, col.friction))
        this.vx[i] *= fr
        this.vz[i] *= fr
        // 反弹速度低于阈值就直接贴地，避免永远微微弹跳
        if (Math.abs(this.vy[i]) < 0.08) this.vy[i] = 0
      }

      // Rotation over Lifetime（rotationOL.z，rad/s）+ Rotation by Speed（rotationBySpeed.z）。
      // 本回退路径粒子姿态是 2D 绕 Z，X/Y 三轴角速度无适用姿态；与 quarks 路径同口径。
      let rotAdd = 0
      if (tr.rotZ) rotAdd += evalMinMax(tr.rotZ, t01, slot)
      if (tr.rotByZ) {
        const spdNow = Math.sqrt(this.vx[i] ** 2 + this.vy[i] ** 2 + this.vz[i] ** 2)
        const rbRange = scalarArr(tr.rotBySpeedRange, [0, 1])
        const rt = clamp01((spdNow - rbRange[0]) / Math.max(1e-6, rbRange[1] - rbRange[0]))
        rotAdd += evalMinMax(tr.rotByZ, rt, slot)
      }
      this.angle[i] += (this.angVel[i] * spr + rotAdd) * step
    }
  }

  /** 写入 GPU 实例属性 */
  flush() {
    const n = this.count
    const A = this.attrs
    const pos = A.pos.array as Float32Array
    const vel = A.vel.array as Float32Array
    const col = A.color.array as Float32Array
    const siz = A.size.array as Float32Array
    const rot = A.rot.array as Float32Array
    const str = A.stretch.array as Float32Array
    const sd = A.seed.array as Float32Array
    const pg = A.prog.array as Float32Array
    const tileAttr = A.tile.array as Float32Array

    const r = this.doc.render
    const curve = this.curveLUT
    const lut = this.colorLUT
    const brightness = this.doc.brightness
    const stretchK = this.doc.spin.stretch

    // TAS 帧选择（自研路径）：frameOverTime 曲线 × cycleCount 取模推进列；
    // rowMode Random/Index/None 定行；numTilesX/Y 覆盖网格；无真值轨时 tile=-1 走着色器默认推帧。
    const tr = this.tr
    const fb = r.flipbook
    const tasOn = !!tr.tasFrame
    const tasCols = tasOn
      ? Math.max(1, Math.round(tr.tasCols ? scalarNum(tr.tasCols, fb?.cols || 1) : fb?.cols || 1))
      : 1
    const tasRows = tasOn
      ? Math.max(1, Math.round(tr.tasRows ? scalarNum(tr.tasRows, fb?.rows || 1) : fb?.rows || 1))
      : 1
    const tasCycle = Math.max(1, scalarNum(tr.tasCycle, 1))
    const tasRowMode = tr.tasRowMode ? String(tr.tasRowMode.constants?.constant ?? 'Random') : 'Random'
    const tasRowIndex = Math.max(0, Math.round(scalarNum(tr.tasRowIndex, 0)))

    for (let i = 0; i < n; i++) {
      const t = this.age[i] / this.life[i]
      const lt = t < 0 ? 0 : t > 1 ? 1 : t

      pos[i * 3] = this.px[i]
      pos[i * 3 + 1] = this.py[i]
      pos[i * 3 + 2] = this.pz[i]
      vel[i * 3] = this.vx[i]
      vel[i * 3 + 1] = this.vy[i]
      vel[i * 3 + 2] = this.vz[i]

      const ci = Math.min(63, Math.round(lt * 63)) * 4
      // 粒度：每颗粒子的尺寸与亮度都带随机，避免整片粒子像同一张贴图复制
      const jitter = 0.82 + sd[i] * 0.42
      col[i * 4] = lut[ci] * brightness * (0.86 + sd[i] * 0.28)
      col[i * 4 + 1] = lut[ci + 1] * brightness * (0.86 + sd[i] * 0.28)
      col[i * 4 + 2] = lut[ci + 2] * brightness * (0.86 + sd[i] * 0.28)

      const fi = r.fadeIn > 0.001 ? lt / r.fadeIn : 1
      const fo = r.fadeOut > 0.001 ? (1 - lt) / r.fadeOut : 1
      // 淡入淡出 × 渐变色标透明度（生命内颜色曲线）
      col[i * 4 + 3] = Math.min(1, fi, fo, lut[ci + 3])

      const si = Math.min(63, Math.round(lt * 63))
      const baseSize = this.overrides.size ?? this.doc.sizeBase
      siz[i] = baseSize * curve[si] * jitter

      rot[i] = this.angle[i]
      sd[i] = this.seed[i]
      pg[i] = lt
      const speed = Math.sqrt(
        this.vx[i] * this.vx[i] + this.vy[i] * this.vy[i] + this.vz[i] * this.vz[i]
      )
      // SizeBySpeed：只作用尺寸（startSize 倍率）；range 真值轨缺省回退 [0,1]。
      if (this.tr.sizeBySpeed) {
        const sbRange = scalarArr(this.tr.sizeBySpeedRange, [0, 1])
        const rt = clamp01((speed - sbRange[0]) / Math.max(1e-6, sbRange[1] - sbRange[0]))
        siz[i] *= evalMinMax(this.tr.sizeBySpeed, rt, sd[i])
      }
      // ColorBySpeed：只覆盖 RGB，alpha 保留生命内渐变结果。
      if (this.tr.colorBySpeed) {
        const cbRange = scalarArr(this.tr.colorBySpeedRange, [0, 1])
        const rt = clamp01((speed - cbRange[0]) / Math.max(1e-6, cbRange[1] - cbRange[0]))
        const [cr, cg, cb] = evalGradient(this.tr.colorBySpeed, rt, sd[i])
        col[i * 4] *= cr
        col[i * 4 + 1] *= cg
        col[i * 4 + 2] *= cb
      }
      str[i] = Math.max(0, speed * stretchK)

      if (tasOn) {
        const f = clamp01(evalMinMax(tr.tasFrame!, lt, sd[i]))
        const start = tr.tasStart ? evalMinMax(tr.tasStart, lt, sd[i]) : 0
        const row = tasRowMode === 'Index'
          ? Math.min(tasRows - 1, tasRowIndex)
          : tasRowMode === 'None' ? 0 : Math.floor(sd[i] * tasRows)
        const col = Math.min(tasCols - 1, Math.floor(((f * tasCycle) % 1) * tasCols))
        this.tile[i] = Math.min(tasCols * tasRows - 1, Math.max(0, Math.floor(start) + row * tasCols + col))
      } else {
        this.tile[i] = -1
      }
      tileAttr[i] = this.tile[i]
    }

    A.pos.needsUpdate = true
    A.vel.needsUpdate = true
    A.color.needsUpdate = true
    A.size.needsUpdate = true
    A.rot.needsUpdate = true
    A.stretch.needsUpdate = true
    A.seed.needsUpdate = true
    A.prog.needsUpdate = true
    A.tile.needsUpdate = true
    this.geo.instanceCount = n
    if (this.inst && this.inst.visible) this.flushInst(n, col, siz)
  }

  update(dt: number) {
    if (!this.root.visible) return
    this.mat.uniforms.uTime.value = this.emitElapsed
    const steps = dt > 0.05 ? Math.ceil(dt / 0.05) : 1
    const stepDt = dt / steps
    for (let s = 0; s < steps; s++) this.simulate(stepDt)
    this.flush()
    this.syncMeshFlipbook()
  }

  /** 网格粒子的 sprite sheet：Unity 的 Mesh 模式同样会播 UV 动画帧，
   *  不裁帧就会把整张图集铺到网格上（看起来是一堆格子）。 */
  private syncMeshFlipbook() {
    const sh = this.instFbShader
    if (!sh) return
    const fb = this.doc.render.flipbook
    const on = !!fb?.enabled && (Math.round(fb.cols) > 1 || Math.round(fb.rows) > 1)
    sh.uniforms.uFbCols.value = on ? Math.max(1, Math.round(fb!.cols)) : 1
    sh.uniforms.uFbRows.value = on ? Math.max(1, Math.round(fb!.rows)) : 1
    sh.uniforms.uFbFrame.value = on ? Math.floor(this.emitElapsed * Math.max(1, fb!.fps)) : 0
  }

  /** 时间轴回放/拖拽：从 0 快进到目标时间；skipReset 用于引擎先统一 reset 再逐个快进（子发射需要） */
  seekTo(time: number, skipReset = false) {
    if (!skipReset) this.reset()
    const step = 1 / 30
    let t = 0
    while (t < time - 1e-6) {
      const dt = Math.min(step, time - t)
      this.simulate(dt)
      t += dt
    }
    this.mat.uniforms.uTime.value = this.emitElapsed
    this.syncMeshFlipbook()
    this.flush()
  }

  /** 清空待注入队列（引擎统一 reset 阶段调用，避免上一轮残留） */
  clearInject() {
    this.inject.length = 0
  }

  get alive() {
    return this.count
  }

  setOpacity(v: number) {
    this.mat.uniforms.uOpacity.value = v
    this.instMat.opacity = v
    this.instMat.transparent = this.instMat.blending === THREE.AdditiveBlending || v < 1
  }

  dispose() {
    this.geo.dispose()
    this.mat.dispose()
    if (this.inst) {
      this.inst.geometry.dispose()
      this.inst.dispose()
    }
    this.instMat.dispose()
  }
}
