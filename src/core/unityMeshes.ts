// Unity 包内真实网格（tools/unity-meshes.mjs 从 FBX 提取的紧凑二进制）
// 供 Mesh 渲染模式按名字取几何；几何在加载后归一化到「直径 1」，由 sizeBase 控制实际大小。
import * as THREE from 'three'

interface MeshEntry {
  file: string
  verts: number
  tris: number
  bbox: { min: number[]; max: number[] }
  /** 2 = MeshDump.DumpAll 新格式（16 字节头 + flags + 可选 uv2/顶点色） */
  fmt?: number
}

interface MeshIndex {
  count: number
  meshes: Record<string, MeshEntry>
}

const BASE = '/unity-presets/meshes'
const cache = new Map<string, THREE.BufferGeometry>()
const loading = new Set<string>()
const failed = new Set<string>()
const waiters = new Map<string, Set<() => void>>()

let index: MeshIndex | null = null
let indexPromise: Promise<MeshIndex> | null = null
/** 文件名 → 元数据（库里按 guid 精确定位后直接给 .bin 文件名） */
const fileMap = new Map<string, MeshEntry>()
/** 网格 guid → 元数据（prefab Renderer.m_Mesh 的 guid 直查） */
const guidMap = new Map<string, MeshEntry>()

export function loadMeshIndex(): Promise<MeshIndex> {
  if (index) return Promise.resolve(index)
  if (!indexPromise) {
    indexPromise = fetch(`${BASE}/index.json`)
      .then((r) => (r.ok ? r.json() : { count: 0, meshes: {} }))
      .then((j: MeshIndex) => {
        index = j
        for (const m of Object.values(j.meshes || {})) fileMap.set(m.file, m)
        for (const [guid, arr] of Object.entries((j as any).byGuid || {})) {
          const first = (arr as MeshEntry[])[0]
          if (first) guidMap.set(guid, first)
        }
        return j
      })
      .catch(() => {
        index = { count: 0, meshes: {} }
        return index
      })
  }
  return indexPromise
}

/** 按显示名 / .bin 文件名 / 网格 guid 三种口径解析索引条目 */
function resolveEntry(name: string): MeshEntry | undefined {
  return index?.meshes[name] || fileMap.get(name) || guidMap.get(name)
}

/** 已加载的网格直接返回；未加载则后台拉取，完成后通知订阅者 */
export function getMesh(name: string): THREE.BufferGeometry | undefined {
  if (!name) return undefined
  const hit = cache.get(name)
  if (hit) return hit
  if (failed.has(name) || loading.has(name)) return undefined
  loading.add(name)
  void (async () => {
    try {
      await loadMeshIndex()
      const entry = resolveEntry(name)
      if (!entry) throw new Error('not found')
      const buf = await fetch(`${BASE}/${entry.file}`).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.arrayBuffer()
      })
      const geo = parseMeshBuffer(buf, entry)
      cache.set(name, geo)
      for (const cb of waiters.get(name) || []) cb()
    } catch {
      failed.add(name)
    } finally {
      loading.delete(name)
    }
  })()
  return undefined
}

/** 网格加载完成回调（用于让粒子系统重建实例几何） */
export function onMeshReady(name: string, cb: () => void): () => void {
  let set = waiters.get(name)
  if (!set) {
    set = new Set()
    waiters.set(name, set)
  }
    set.add(cb)
  return () => set!.delete(cb)
}

export function meshLoadState() {
  return { loaded: cache.size, loading: loading.size, failed: failed.size }
}

function parseMeshBuffer(buf: ArrayBuffer, entry: MeshEntry): THREE.BufferGeometry {
  const dv = new DataView(buf)
  const verts = dv.getUint32(0, true)
  const indices = dv.getUint32(4, true)
  // fmt=2（MeshDump.DumpAll 导出）：第三个 u32 是 flags（bit0 顶点色、bit1 第二套 UV），
  // 流顺序 position → normal → uv0 → [uv2] → [color] → indices。
  // 老 bin 是 12 字节头、只有 position/normal/uv0（flags 位恒 0）。
  const fmt2 = entry.fmt === 2
  const flags = fmt2 ? dv.getUint32(8, true) : 0
  const header = 12
  const hasColor = (flags & 1) === 1
  const hasUv2 = (flags & 2) === 2
  const posBytes = verts * 12
  const norBytes = verts * 12
  const uvBytes = verts * 8
  let off = header

  const pos = new Float32Array(buf, off, verts * 3).slice()
  off += posBytes
  const nor = new Float32Array(buf, off, verts * 3).slice()
  off += norBytes
  const uv = new Float32Array(buf, off, verts * 2).slice()
  off += uvBytes
  let uv2: Float32Array | null = null
  if (hasUv2) {
    uv2 = new Float32Array(buf, off, verts * 2).slice()
    off += uvBytes
  }
  let col: Float32Array | null = null
  if (hasColor) {
    col = new Float32Array(buf, off, verts * 4).slice()
    off += verts * 16
  }
  // FBX 导出的 UV 与 position 同处 0..255 量化空间（position 已在下方按包围盒归一化，
  // UV 若留在 0..255：ClampToEdge 贴图会被钳到边缘纹素、Repeat 贴图平铺 255 次，
  // AO 遮罩与 MainAlpha 通道全部采错。这里按 UV 自身极差归一化回 0..1（Unity mesh UV 口径）。
  if (verts > 0) {
    let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity
    for (let i = 0; i < uv.length; i += 2) {
      uMin = Math.min(uMin, uv[i]); uMax = Math.max(uMax, uv[i])
      vMin = Math.min(vMin, uv[i + 1]); vMax = Math.max(vMax, uv[i + 1])
    }
    const uSpan = uMax - uMin, vSpan = vMax - vMin
    if (uMax > 2 || vMax > 2) {
      for (let i = 0; i < uv.length; i += 2) {
        uv[i] = uSpan > 1e-6 ? (uv[i] - uMin) / uSpan : 0
        uv[i + 1] = vSpan > 1e-6 ? (uv[i + 1] - vMin) / vSpan : 0
      }
    }
  }
  const idx = new Uint32Array(buf, off, indices).slice()

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  // 顶点色与第二套 UV 用独立属性名，避开 three 内置 `color`（quarks 实例化批次里
  // 顶点色来自 iColor 逐实例流，同名会互相顶掉）。着色器按 uniform 开关乘/加。
  if (col) geo.setAttribute('meshColor', new THREE.BufferAttribute(col, 4))
  if (uv2) geo.setAttribute('meshUv2', new THREE.BufferAttribute(uv2, 2))
  geo.userData.hasMeshColor = !!col
  geo.userData.hasMeshUv2 = !!uv2
  geo.setIndex(new THREE.BufferAttribute(idx, 1))

  // 只缩放、不平移：Unity 网格的枢轴就是节点原点，居中会让粒子几何整体偏位
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = pos[i + k]
      if (v < min[k]) min[k] = v
      if (v > max[k]) max[k] = v
    }
  }
  const nativeSpan = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
  const span = Math.max(...nativeSpan, 1e-6)
  const s = 1 / span
  geo.applyMatrix4(new THREE.Matrix4().makeScale(s, s, s))
  // 原生包围盒尺寸保留在 userData：归一化只丢绝对尺度，不丢各轴比例；
  // 后续「原生尺寸 × 粒子 size」的语义从这里取数，不再用手工 meshScale 补。
  geo.userData.nativeBBox = entry.bbox
  geo.userData.nativeSpan = nativeSpan.map((v) => +v.toFixed(4))
  geo.userData.nativeMaxSpan = +span.toFixed(4)
  geo.computeBoundingSphere()
  return geo
}

/** 已加载网格的原生包围盒尺度（未加载返回 null），供原生尺寸语义使用 */
export function meshNativeSpan(name: string): number[] | null {
  const g = cache.get(name)
  return (g?.userData?.nativeSpan as number[]) || null
}

/** 薄轴索引（圆盘类平面几何）；三轴都有明显跨度时返回 -1。比例阈值 0.05。 */
function thinAxis(span: number[] | null | undefined): number {
  if (!Array.isArray(span) || span.length !== 3) return -1
  const m = Math.max(...span.map((v) => Number(v) || 0), 1e-6)
  let axis = -1
  let minRatio = Infinity
  for (let k = 0; k < 3; k++) {
    const r = (Number(span[k]) || 0) / m
    if (r < minRatio) { minRatio = r; axis = k }
  }
  return minRatio < 0.05 ? axis : -1
}

/**
 * 对齐网格本地薄轴到 Unity meshBounds 给出的薄轴（真值见 docs/unity-probe/post-pipeline.json
 * shockwave 段）。FBX 提取的平面圆盘在 bin 里躺成 XZ 平面（法线 +Y），而 Unity 运行时
 * Mesh.bounds 是 XY 平面（法线 +Z），差一个绕 X 的 90° 轴置换。两侧都识别出薄轴且不一致时
 * 按 90° 补回；实体几何（无明显薄轴）或轴已一致时原样返回，不做猜测旋转。
 *
 * 注意：这是 FBX 提取坐标系置换修正，不含 Shape 模块的 shapeRotation —— 发射形状姿态
 * 另走 emitter，绝不烘进网格朝向（探针结论：节点本地旋转为单位四元数）。
 */
export function alignMeshAxis(geo: THREE.BufferGeometry, boundsSize?: number[] | null): THREE.BufferGeometry {
  const nAxis = thinAxis(geo.userData.nativeSpan as number[] | undefined)
  const bAxis = thinAxis(Array.isArray(boundsSize) ? boundsSize.map(Number) : null)
  if (nAxis < 0 || bAxis < 0 || nAxis === bAxis) return geo
  const clone = geo.clone()
  if ((nAxis === 1 && bAxis === 2) || (nAxis === 2 && bAxis === 1)) {
    clone.rotateX(nAxis === 1 ? Math.PI / 2 : -Math.PI / 2)
  }
  clone.computeVertexNormals()
  clone.computeBoundingSphere()
  return clone
}
