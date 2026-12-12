import { reactive, watch } from 'vue'
import type { EffectDoc, FXObject, Keyframe, Track, TrackProperty, Vec3 } from './types'
import { BASE_TEXTURES, cloneDoc, createImportedModel, createModel, createParticle, emptyDoc, mergeTrack, normalizeDoc } from './doc'
import { PRESETS } from './presets'
import { sampleTrack } from './curve'
import type { FXEngine, GizmoMode } from './engine'
import type { GeoKind, ModelAsset } from './types'
import { deleteModelData, getModelData, putModelData } from './assetStore'
import { deleteServerModel, listServerModels } from './assets'
import { preloadImage } from './textures'
import { fetchUnityEffect, loadUnityManifest, type UnityLibraryManifest } from './unityLibrary'

export const S = reactive({
  doc: PRESETS[0].build() as EffectDoc,
  selectedId: null as string | null,
  /** 时间轴上被选中的关键帧（最多两个，选两个即进入对比） */
  keySel: [] as Keyframe[],
  /** 视口里是否画出位移轨道的轨迹线 */
  showPaths: true,
  time: 0,
  playing: true,
  mode: 'translate' as GizmoMode,
  autoKey: false,
  fps: 0,
  tab: 'preset' as 'preset' | 'model' | 'texture' | 'unity',
  /** 右侧属性面板的子页：特效参数 / Unity 属性（同一对象的两种视角） */
  inspTab: 'fx' as 'fx' | 'unity',
  toast: '',
  toastKind: 'info' as 'info' | 'ok' | 'warn',
  busy: false,
  helpOpen: false,
  version: 0,
  /** 当前载入的 Unity preset id（manifest.effects[].id）；用于异步载入完成后校验回写目标是否一致 */
  presetId: null as string | null,
  leftOpen: true,
  rightOpen: true,
  /** Unity 包内置特效库（public/unity-presets/manifest.json） */
  unityLib: null as UnityLibraryManifest | null,
  unityLibLoading: false,
  unityLibOffline: false,
  /** 粒子渲染后端：true = three.quarks（Unity 语义），false = 自研渲染；?backend=native 强制回退 */
  useQuarks: !(
    typeof location !== 'undefined' &&
    new URLSearchParams(location.search).get('backend') === 'native'
  ),
  /** 时间轴定位：落点帧按精确时间点对齐（循环边界精确 wrap + 颜色按精确年龄重算）。 */
  exactSeek: true,
  /** 重放细分倍数（r91）：?subSteps=4 ⇒ 1/120。仅用于 A/B 实验，默认 1（1/30） */
  subSteps: (() => {
    if (typeof location === 'undefined') return 1
    const v = Number(new URLSearchParams(location.search).get('subSteps'))
    return Number.isFinite(v) && v >= 1 ? v : 1
  })()
})

/** 当前进行中的 preset 载入控制器：新载入发起时取消上一次未完成的请求/解码 */
let loadAbort: AbortController | null = null

let engineRef: FXEngine | null = null
export function registerEngine(e: FXEngine | null) {
  engineRef = e
  ;(globalThis as any).__fastvfx_engine = e
}

export function getEngine() {
  return engineRef
}

export function captureCameraQuiet() {
  engineRef?.captureCamera()
}

export function toast(msg: string, kind: 'info' | 'ok' | 'warn' = 'info') {
  S.toast = msg
  S.toastKind = kind
  window.clearTimeout((toast as any)._t)
  ;(toast as any)._t = window.setTimeout(() => (S.toast = ''), 2600)
}

/* -------------------------------- 历史 -------------------------------- */
const undoStack: string[] = []
const redoStack: string[] = []
const MAX_HISTORY = 40

export function pushHistory() {
  const snap = JSON.stringify(S.doc)
  if (undoStack[undoStack.length - 1] === snap) return
  undoStack.push(snap)
  if (undoStack.length > MAX_HISTORY) undoStack.shift()
  redoStack.length = 0
}

function restore(snap: string) {
  S.doc = JSON.parse(snap) as EffectDoc
  if (S.selectedId && !S.doc.objects.some((o) => o.id === S.selectedId)) S.selectedId = null
  S.keySel = []
  S.time = Math.min(S.time, S.doc.duration)
  S.version++
}

export function undo() {
  if (!undoStack.length) return toast('没有可撤销的操作')
  redoStack.push(JSON.stringify(S.doc))
  restore(undoStack.pop()!)
  toast('已撤销', 'info')
}

export function redo() {
  if (!redoStack.length) return toast('没有可重做的操作')
  undoStack.push(JSON.stringify(S.doc))
  restore(redoStack.pop()!)
  toast('已重做', 'info')
}

/* -------------------------------- 对象 -------------------------------- */
export const A = {
  select(id: string | null) {
    S.selectedId = id
  },

  get selected(): FXObject | null {
    return S.doc.objects.find((o) => o.id === S.selectedId) || null
  },

  addModel(kind: GeoKind) {
    pushHistory()
    const obj = createModel(kind)
    obj.name = `${obj.name} ${S.doc.objects.filter((o) => o.kind === 'model').length + 1}`
    obj.transform.position = [0, 0.6, 0]
    S.doc.objects.push(obj)
    S.selectedId = obj.id
    S.version++
    engineRef?.sync()
  },

  addParticle() {
    pushHistory()
    const obj = createParticle({ name: `发射器 ${S.doc.objects.filter((o) => o.kind === 'particles').length + 1}` })
    obj.transform.position = [0, 1, 0]
    obj.render.textureId = S.doc.textures[0]?.id || ''
    S.doc.objects.push(obj)
    S.selectedId = obj.id
    S.version++
    engineRef?.sync()
  },

  remove(id = S.selectedId) {
    if (!id) return
    pushHistory()
    S.doc.objects = S.doc.objects.filter((o) => o.id !== id)
    S.doc.tracks = S.doc.tracks.filter((t) => t.targetId !== id)
    if (S.selectedId === id) S.selectedId = null
    S.version++
    engineRef?.sync()
  },

  duplicate(id = S.selectedId) {
    if (!id) return
    const src = S.doc.objects.find((o) => o.id === id)
    if (!src) return
    pushHistory()
    const copy = cloneDoc(S.doc).objects.find((o) => o.id === id)!
    copy.id = Math.random().toString(36).slice(2, 9)
    copy.name = `${src.name} 副本`
    copy.transform.position = [src.transform.position[0] + 0.6, src.transform.position[1], src.transform.position[2]]
    S.doc.objects.push(copy)
    S.selectedId = copy.id
    S.version++
    engineRef?.sync()
  },

  setPreset(id: string) {
    const preset = PRESETS.find((p) => p.id === id)
    if (!preset) return
    if (S.doc.objects.length) pushHistory()
    const doc = preset.build()
    doc.textures = mergeTextures(doc)
    S.doc = doc
    S.selectedId = null
    S.keySel = []
    S.time = 0
    S.playing = true
    S.version++
    engineRef?.setUnityPreset(false)
    engineRef?.sync()
    toast(`已载入预设：${preset.name}`, 'ok')
  },

  async initUnityLibrary() {
    if (S.unityLib || S.unityLibLoading) return
    S.unityLibLoading = true
    const m = await loadUnityManifest()
    S.unityLibLoading = false
    if (!m || !m.effects?.length) {
      S.unityLibOffline = true
      return
    }
    S.unityLib = m
  },

  async loadUnityPreset(id: string) {
    const item = S.unityLib?.effects.find((e) => e.id === id)
    if (!item) return
    // 取消上一次尚未完成的载入，避免过期请求/解码回写新文档
    loadAbort?.abort()
    const ctrl = new AbortController()
    loadAbort = ctrl
    S.busy = true
    S.presetId = id // 标记当前正在载入的 preset id；后续异步步骤用它做二次校验
    try {
      const doc = await fetchUnityEffect(item)
      if (ctrl.signal.aborted) return
      // 二次校验：EffectDoc 无 presetId 字段，用 name 确认 fetch 到的真是目标 preset
      if (!doc || doc.name !== item.name) {
        toast(`载入异常：${item.name} ≠ ${doc?.name ?? 'null'}`, 'warn')
        return
      }
      const urls = doc.textures.map((t) => t.dataUrl).filter((u): u is string => !!u)
      if (urls.length) await Promise.all(urls.slice(0, 64).map((u) => preloadImage(u, ctrl.signal)))
      if (ctrl.signal.aborted) return
      // 三次校验：图片预加载期间可能被 abort，也可能被新 loadUnityPreset 覆盖 presetId
      if (S.presetId !== id) return
      if (S.doc.objects.length) pushHistory()
      doc.textures = mergeTextures(doc)
      // Unity 预览里没有地面网格，比对时留着会把火焰和网格糊在一起
      doc.grid = false
      S.doc = doc
      S.selectedId = null
      S.keySel = []
      S.time = 0
      S.playing = true
      S.version++
      // Unity 端参考帧是 raw gamma 裸渲染（无 Volume/Tonemap/Bloom/颜色分级），
      // 进入 preset 隔离口径；普通编辑路径不受影响。
      engineRef?.setUnityPreset(true)
      engineRef?.sync()
      // 首帧前预热：批量上传贴图 + 预编译 program（不触碰粒子推进）；预热完成前保持 busy 加载态
      await engineRef?.warmupAsync()
      if (ctrl.signal.aborted) return
      // 四次校验：warmupAsync 耗时较长，可能被中途 abort 或被新 preset 覆盖
      if (S.presetId !== id) return
      // 机位自愈：Unity demo 场景的现场相机不是效果预览机位（cage 的导出机位在 1030 单位外，
      // 套进来效果只剩一个点）。按效果自身包围球重新框住，已在视野内的机位不动。
      engineRef?.frameEffect()
      engineRef?.sync()
      toast(`已载入 Unity 特效：${item.name}`, 'ok')
    } finally {
      S.busy = false
    }
  },

  newDoc() {
    if (S.doc.objects.length) pushHistory()
    const doc = emptyDoc('新特效')
    doc.objects.push(createModel('plane', { name: '地面', transform: { position: [0, 0, 0], rotation: [-90, 0, 0], scale: [1, 1, 1] } }))
    S.doc = doc
    S.selectedId = null
    S.keySel = []
    S.time = 0
    S.version++
    engineRef?.setUnityPreset(false)
    engineRef?.sync()
  },

  setTime(t: number) {
    S.time = Math.max(0, Math.min(S.doc.duration, t))
    S.playing = false
  },

  togglePlay() {
    if (!S.playing && S.time >= S.doc.duration) S.time = 0
    S.playing = !S.playing
  },

  addKeyframe(property: TrackProperty, targetId = S.selectedId) {
    if (!targetId) return
    const obj = S.doc.objects.find((o) => o.id === targetId)
    if (!obj) return
    pushHistory()
    const value = readProperty(obj, property)
    if (value === null) {
      toast('该对象没有这个参数', 'warn')
      return
    }
    const existing = S.doc.tracks.find((t) => t.targetId === targetId && t.property === property)
    if (!existing) S.doc.tracks.push({ id: `tr${Date.now()}`, targetId, property, keys: [], smooth: true })
    mergeTrack(S.doc.tracks, targetId, property, Number(S.time.toFixed(3)), value)
    S.version++
    toast('已添加关键帧', 'ok')
  },

  autoKeyTransform(id: string, properties: TrackProperty[] = ['position', 'rotation', 'scale']) {
    if (!S.autoKey) return
    const obj = S.doc.objects.find((o) => o.id === id)
    if (!obj) return
    for (const p of properties) {
      const v =
        p === 'position'
          ? ([...obj.transform.position] as Vec3)
          : p === 'rotation'
            ? ([...obj.transform.rotation] as Vec3)
            : ([...obj.transform.scale] as Vec3)
      mergeTrack(S.doc.tracks, id, p, Number(S.time.toFixed(3)), v)
    }
  },

  removeKey(trackId: string, index: number) {
    pushHistory()
    const tr = S.doc.tracks.find((t) => t.id === trackId)
    if (!tr) return
    const key = tr.keys[index]
    if (key) S.keySel = S.keySel.filter((k) => k !== key)
    tr.keys.splice(index, 1)
    if (!tr.keys.length) S.doc.tracks = S.doc.tracks.filter((t) => t.id !== trackId)
    S.version++
  },

  /* --------------------------- 关键帧选择 / 编辑 --------------------------- */
  selectKey(trackId: string, key: Keyframe, additive = false) {
    const tr = S.doc.tracks.find((t) => t.id === trackId)
    if (!tr) return
    if (!additive) {
      S.keySel = [key]
    } else {
      const i = S.keySel.indexOf(key)
      if (i >= 0) S.keySel.splice(i, 1)
      else if (S.keySel.length === 0) S.keySel = [key]
      else {
        const curTrackId = trackOfKey(S.keySel[0])?.id
        if (curTrackId !== tr.id) S.keySel = [key] // 换了轨道就从单帧重新开始
        else {
          S.keySel.push(key)
          if (S.keySel.length > 2) S.keySel.shift()
        }
      }
    }
    S.selectedId = tr.targetId
    S.playing = false
    S.time = key.t
    S.version++
  },

  clearKeySel() {
    S.keySel = []
  },

  setKeyTime(trackId: string, key: Keyframe, t: number) {
    const tr = S.doc.tracks.find((x) => x.id === trackId)
    if (!tr) return
    pushHistory()
    key.t = Math.max(0, Math.min(S.doc.duration, t))
    tr.keys.sort((a, b) => a.t - b.t)
    S.version++
  },

  setKeyValue(key: Keyframe, v: number | Vec3) {
    pushHistory()
    key.v = v
    S.version++
  },

  setTrackSmooth(trackId: string, smooth: boolean) {
    const tr = S.doc.tracks.find((x) => x.id === trackId)
    if (!tr) return
    pushHistory()
    tr.smooth = smooth
    S.version++
  },

  /**
   * 该参数已有轨道时，面板上改值直接写到当前播放头位置的关键帧上，
   * 否则改动会被轨道覆盖、看起来「调了没反应」。
   */
  writeTrackValue(property: TrackProperty, targetId: string, v: number | Vec3) {
    const existing = S.doc.tracks.find((t) => t.targetId === targetId && t.property === property)
    if (!existing || !existing.keys.length) return false
    mergeTrack(S.doc.tracks, targetId, property, Number(S.time.toFixed(3)), v)
    S.version++
    return true
  },

  /** 读取某对象某属性在某个时间点的生效值（考虑轨道覆盖） */
  valueAtTime(targetId: string, property: TrackProperty, t: number): number | Vec3 | null {
    const obj = S.doc.objects.find((o) => o.id === targetId)
    if (!obj) return null
    const tr = S.doc.tracks.find((x) => x.targetId === targetId && x.property === property)
    if (tr && tr.keys.length) return sampleTrack(tr, t)
    return readProperty(obj, property)
  },

  moveKey(trackId: string, index: number, t: number) {
    const tr = S.doc.tracks.find((x) => x.id === trackId)
    if (!tr) return
    tr.keys[index].t = Math.max(0, Math.min(S.doc.duration, t))
    tr.keys.sort((a, b) => a.t - b.t)
    S.version++
  },

  /** 在时间轴上写入当前属性值（用于拖拽结束） */
  writeKey(trackId: string, index: number) {
    const tr = S.doc.tracks.find((x) => x.id === trackId)
    const obj = tr ? S.doc.objects.find((o) => o.id === tr.targetId) : null
    if (!tr || !obj) return
    const key = tr.keys[index]
    if (!key) return
    const v = readProperty(obj, tr.property)
    if (v !== null) key.v = v
    S.version++
  },

  captureCamera() {
    engineRef?.captureCamera()
    engineRef?.sync()
    toast('机位已记录', 'ok')
  },

  /** 视角自适应：按当前可见内容实测像素框住并居中（引擎内部读数，见 Engine.autoFitView） */
  autoFitView() {
    const cam = S.doc.camera
    const prev = { position: [...cam.position] as number[], target: [...cam.target] as number[], fov: cam.fov }
    const ok = engineRef?.autoFitView() ?? false
    if (!ok) {
      toast('整段时长里都没有可见像素（对象可能被隐藏），无法自适应', 'warn')
      return
    }
    // 机位属于文档状态：把「改前」的快照压进撤销栈，再写回新机位（失败分支已经提前返回）
    const fitted = { position: [...cam.position] as number[], target: [...cam.target] as number[] }
    cam.position = prev.position as any
    cam.target = prev.target as any
    pushHistory()
    cam.position = fitted.position as any
    cam.target = fitted.target as any
    S.version++
    toast('视角已自适应', 'ok')
  },

  resetCamera() {
    const cam = S.doc.camera
    cam.position = [0, 2.2, 6]
    cam.target = [0, 1, 0]
    engineRef?.applyCamera(true)
    S.version++
  }
}

/** 读取轨道对应的当前值；粒子参数走专属字段 */
function readProperty(obj: FXObject, property: TrackProperty): number | Vec3 | null {
  if (property === 'position') return [...obj.transform.position] as Vec3
  if (property === 'rotation') return [...obj.transform.rotation] as Vec3
  if (property === 'scale') return [...obj.transform.scale] as Vec3
  if (property === 'opacity') return obj.kind === 'particles' ? obj.render.opacity : obj.material.opacity
  if (obj.kind !== 'particles') return null
  if (property === 'radius') return obj.emission.radius
  if (property === 'clusters') return obj.clusters
  if (property === 'size') return obj.sizeBase
  return null
}

/** 找到某个关键帧所在的轨道 */
export function trackOfKey(key: Keyframe): Track | null {
  for (const t of S.doc.tracks) if (t.keys.includes(key)) return t
  return null
}

export function keyIndexOf(track: Track, key: Keyframe): number {
  return track.keys.indexOf(key)
}

function mergeTextures(doc: EffectDoc): EffectDoc['textures'] {  const ids = new Set(doc.textures.map((t) => t.id))
  const out = doc.textures.map((t) => {
    const base = BASE_TEXTURES.find((b) => b.id === t.id)
    return base ? { ...base, ...t } : t
  })
  for (const b of BASE_TEXTURES) if (!ids.has(b.id)) out.push({ ...b })
  return out
}

export function addTexture(asset: EffectDoc['textures'][number]) {
  pushHistory()
  S.doc.textures.push(asset)
  S.version++
}

/* ------------------------------ 上传模型资产 ------------------------------ */
export const MODEL_CATEGORIES = ['岩石', '植被', '建筑', '道具', '角色', '特效件', '其他'] as const

/** 按文件名猜分类，猜不中归到「其他」，用户可随时改 */
export function guessCategory(name: string): string {
  const n = name.toLowerCase()
  const rules: Array<[string, string[]]> = [
    ['岩石', ['rock', 'stone', 'boulder', 'cliff', 'crag', '碎石', '岩']],
    ['植被', ['tree', 'plant', 'grass', 'bush', 'leaf', 'flower', '植被', '树', '草', '花']],
    ['建筑', ['building', 'house', 'wall', 'tower', 'pillar', 'column', 'gate', '建筑', '楼', '塔', '墙', '柱']],
    ['道具', ['sword', 'weapon', 'box', 'crate', 'barrel', 'chest', 'item', 'prop', '剑', '箱', '桶', '道具']],
    ['角色', ['character', 'char', 'hero', 'monster', 'creature', 'zombie', 'beast', '角色', '怪', '人']],
    ['特效件', ['fx', 'vfx', 'effect', 'magic', 'crystal', 'shard', 'orb', '特效', '晶']]
  ]
  for (const [cat, keys] of rules) if (keys.some((k) => n.includes(k))) return cat
  return '其他'
}

export function addModelAsset(asset: ModelAsset) {
  pushHistory()
  if (!S.doc.modelAssets) S.doc.modelAssets = []
  S.doc.modelAssets.push(asset)
  if (asset.dataUrl) void putModelData(asset.id, asset.dataUrl)
  S.version++
}

export function setModelCategory(assetId: string, category: string) {
  const a = (S.doc.modelAssets || []).find((x) => x.id === assetId)
  if (!a) return
  pushHistory()
  a.category = category
  S.version++
}

export function addImportedModel(assetId: string) {
  const asset = (S.doc.modelAssets || []).find((a) => a.id === assetId)
  if (!asset) return toast('模型资产不存在', 'warn')
  pushHistory()
  const m = createImportedModel(asset)
  S.doc.objects.push(m)
  S.selectedId = m.id
  S.version++
  engineRef?.sync()
  toast(`已添加「${asset.name}」`, 'ok')
}

export function removeModelAsset(assetId: string) {
  const used = S.doc.objects.some((o) => o.kind === 'model' && o.assetId === assetId)
  if (used) {
    toast('该模型仍有实例在场景里，先删除实例', 'warn')
    return
  }
  const asset = (S.doc.modelAssets || []).find((a) => a.id === assetId)
  pushHistory()
  S.doc.modelAssets = (S.doc.modelAssets || []).filter((a) => a.id !== assetId)
  if (asset?.file) void deleteServerModel(asset.file)
  void deleteModelData(assetId)
  S.version++
}

/** 扫描项目 data/models，把还没入册的 glb 补进模型库（也会读到用户手工放进目录的文件） */
export async function refreshModelLibrary(): Promise<number> {
  const files = await listServerModels()
  if (!files.length) return 0
  if (!S.doc.modelAssets) S.doc.modelAssets = []
  let added = 0
  for (const f of files) {
    const exist = S.doc.modelAssets.find((a) => a.file === f.file || a.url === f.url)
    if (exist) {
      if (exist.sizeKB !== f.sizeKB || exist.file !== f.file) {
        exist.file = f.file
        exist.url = f.url
        exist.sizeKB = f.sizeKB
      }
      continue
    }
    S.doc.modelAssets.push({
      id: 'fa_' + f.file.replace(/[^\w\u4e00-\u9fa5]/g, '_'),
      name: f.file.replace(/\.(glb|gltf)$/i, ''),
      category: guessCategory(f.file),
      sizeKB: f.sizeKB,
      file: f.file,
      url: f.url
    })
    added++
  }
  if (added) S.version++
  return added
}

/** 没有落盘的旧数据：从 IndexedDB 补回临时二进制 */
export async function hydrateModelAssets() {
  const list = S.doc.modelAssets || []
  let changed = false
  for (const a of list) {
    if (a.url) continue
    if (a.dataUrl) {
      void putModelData(a.id, a.dataUrl)
      continue
    }
    const data = await getModelData(a.id)
    if (data) {
      a.dataUrl = data
      changed = true
    }
  }
  if (changed) {
    S.version++
    engineRef?.sync()
  }
}

export function selectTexture(id: string) {
  const obj = A.selected
  if (!obj) return toast('先选中一个对象', 'warn')
  pushHistory()
  if (obj.kind === 'particles') obj.render.textureId = id
  else obj.material.textureId = id
  S.version++
  engineRef?.sync()
}

/* -------------------------------- 文件 -------------------------------- */
export function serialize(): string {
  const doc = cloneDoc(S.doc)
  return JSON.stringify(doc, null, 2)
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function saveProject() {
  engineRef?.captureCamera()
  downloadBlob(new Blob([serialize()], { type: 'application/json' }), `${S.doc.name || 'effect'}.vfx.json`)
  toast('已导出项目文件', 'ok')
}

export async function importProject(file: File) {
  const text = await file.text()
  try {
    const doc = JSON.parse(text) as EffectDoc
    if (!Array.isArray(doc.objects)) throw new Error('格式不正确')
    pushHistory()
    doc.textures = mergeTextures(doc)
    if (!doc.modelAssets) doc.modelAssets = []
    S.doc = normalizeDoc(doc)
    S.selectedId = null
    S.keySel = []
    S.time = 0
    S.version++
    engineRef?.setUnityPreset(false)
    engineRef?.sync()
    void hydrateModelAssets()
    toast('项目已载入', 'ok')
  } catch (err) {
    toast('文件解析失败：' + (err as Error).message, 'warn')
  }
}

/* -------------------------------- 自动保存 -------------------------------- */
const AUTOSAVE_KEY = 'fastvfx:autosave:v1'
let autosaveTimer = 0
watch(
  () => S.doc,
  () => {
    window.clearTimeout(autosaveTimer)
    autosaveTimer = window.setTimeout(() => {
      try {
        // 模型二进制不入 localStorage：落盘在 data/models，或临时存 IndexedDB
        const plain = JSON.parse(JSON.stringify(S.doc)) as EffectDoc
        if (plain.modelAssets) plain.modelAssets = plain.modelAssets.map((a) => ({ ...a, dataUrl: undefined }))
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(plain))
      } catch {
        /* 忽略配额错误 */
      }
    }, 900)
  },
  { deep: true }
)

export function restoreAutosave() {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY)
    if (!raw) return false
    const doc = JSON.parse(raw) as EffectDoc
    if (!Array.isArray(doc.objects) || !doc.objects.length) return false
    doc.textures = mergeTextures(doc)
    if (!doc.modelAssets) doc.modelAssets = []
    S.doc = normalizeDoc(doc)
    S.time = 0
    S.version++
    engineRef?.setUnityPreset(false)
    void hydrateModelAssets()
    return true
  } catch {
    return false
  }
}

export function clearAutosave() {
  localStorage.removeItem(AUTOSAVE_KEY)
}
