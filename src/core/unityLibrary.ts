import type { EffectDoc } from './types'
import { normalizeDoc, cloneDoc } from './doc'
import { apiRawToRuntimeDoc, type ConverterIndexes } from './unityDocFromApi'

export type UnityLibraryEffect = {
  id: string
  name: string
  group: string
  objects: number
  duration: number
  file: string
}

export type UnityLibraryGroup = { label: string; count: number }

export type UnityLibraryManifest = {
  version: number
  source: string
  bundle: string
  generated: string
  count: number
  groups: UnityLibraryGroup[]
  textures: number
  effects: UnityLibraryEffect[]
}

/** unity-api/manifest.json：slug → 导出文件映射（canonical 为归属侧，duplicates 为冲突另一侧） */
type ApiManifest = {
  entries: Record<string, { canonical?: { file?: string }; duplicates?: Array<{ file?: string }> }>
}

const BASE = import.meta.env.BASE_URL || '/'
const PRESET_BASE = `${BASE}unity-presets/`

/** `?legacyEffects=1`：仅作同帧像素对照诊断，仍读 effects/*.vfx.json；默认关，默认路径不触碰 effects/。 */
const LEGACY_EFFECTS =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyEffects=1\b/.test((globalThis as any).location.search || '')

let manifestPromise: Promise<UnityLibraryManifest | null> | null = null
let apiManifestPromise: Promise<ApiManifest | null> | null = null
let texturesIndexPromise: Promise<ConverterIndexes['texturesIndex'] | null> | null = null
let meshesIndexPromise: Promise<ConverterIndexes['meshesIndex'] | null> | null = null

/**
 * 已解析的 preset 文档缓存：同一份 JSON 只 fetch/parse/转换一次，
 * 再次切回时直接复用内存中的结构（返回深拷贝，避免编辑污染缓存原件）。
 * key = manifest effect id。
 */
const docCache = new Map<string, EffectDoc>()
/** 进行中的请求 Promise：并发同 id 共享同一个 Promise，杜绝重复 fetch */
const inflight = new Map<string, Promise<EffectDoc | null>>()

export function loadUnityManifest(): Promise<UnityLibraryManifest | null> {
  if (!manifestPromise) {
    manifestPromise = fetch(`${PRESET_BASE}manifest.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
  }
  return manifestPromise
}

function loadApiManifest(): Promise<ApiManifest | null> {
  if (!apiManifestPromise) {
    apiManifestPromise = fetch(`${PRESET_BASE}unity-api/manifest.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
  }
  return apiManifestPromise
}

function loadTexturesIndex(): Promise<ConverterIndexes['texturesIndex'] | null> {
  if (!texturesIndexPromise) {
    texturesIndexPromise = fetch(`${PRESET_BASE}textures-index.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
  }
  return texturesIndexPromise
}

function loadMeshesIndex(): Promise<ConverterIndexes['meshesIndex'] | null> {
  if (!meshesIndexPromise) {
    meshesIndexPromise = fetch(`${PRESET_BASE}meshes/index.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
  }
  return meshesIndexPromise
}

/**
 * `?legacyCustomData=1`：关掉离线 CustomData 侧表合并，只保留 api dump 自带的真值。
 * 仅供 A/B 抓帧（对照「补 Custom1 语义之前」的画面），默认走侧表；不影响 RNG 流与 seed。
 */
const LEGACY_CUSTOM_SIDE =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyCustomData=1\b/.test((globalThis as any).location.search || '')

/**
 * `?legacyCustomPair=1`（r46 A/B 归因开关）：强制走旧的「goPath|name 同名桶出现序 +
 * Math.min clamp」对齐，不复现 r46 修复。默认产品路径按侧表全量下标 idx 精确配对。
 */
const LEGACY_CUSTOM_PAIR =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyCustomPair=1\b/.test((globalThis as any).location.search || '')

/**
 * r47 · Unity 左手系 → three 右手系的手性转换开关。
 *
 * Unity `Quaternion.LookRotation` 的 right = cross(up, forward)，three `Camera.lookAt` 的
 * right = cross(forward, up)：两者 X/Z 分量恰好反号、up 同向。把 Unity 导出的相机
 * position/target 原样搬进 three，画面会整体水平镜像（X 偏、Y 不变）。
 * 实证（holy_trail t=2.0, seed 1234, 1024²）：Unity 质心 cx=0.4512 / 修复前 0.5469 /
 * 相机 X 取反后 0.4545；diffPx 31810→15830、bboxIoU 0.2115→0.7378。
 *
 * 产品路径对 X 取反；`?legacyCameraHandedness=1` 关闭转换以精确复现修复前画面。
 * 见 `docs/unity-probe/pipeline-cutover.md` §14.26。
 */
const LEGACY_CAMERA_HAND =
  typeof globalThis !== 'undefined' &&
  typeof (globalThis as any).location !== 'undefined' &&
  /[?&]legacyCameraHandedness=1\b/.test((globalThis as any).location.search || '')

/**
 * `_USERAMP` 三色带侧表（`public/unity-presets/ramp-mid.json`）。
 *
 * unity-api dump 的材质块只有色带颜色和 `userRamp`（全库 142 个 ramp 材质恒 1），
 * 缺 HLSL L871-901 真正用来算权重的两个中点 `_MiddlePointPos` / `_MiddlePointPos1`
 * 与去饱和 `_Desaturate`。这三项在 `.mat` YAML 的 m_Floats 里 142/142 齐全，
 * `tools/unity-materials.py` 离线解析同一份资产生成侧表（与 customdata 侧表同构）。
 *
 * 只做「补缺」：dump 自带 `f_MiddlePointPos` 的材质一律不动。
 */
let rampMidPromise: Promise<Record<string, { mp?: number; mp1?: number; ds?: number }> | null> | null = null

function loadRampMid(): Promise<Record<string, { mp?: number; mp1?: number; ds?: number }> | null> {
  if (!rampMidPromise) {
    rampMidPromise = fetch(`${PRESET_BASE}ramp-mid.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && j.materials ? j.materials : null))
      .catch(() => null)
  }
  return rampMidPromise
}

async function mergeRampMid(apiRaw: any): Promise<void> {
  const systems: any[] = Array.isArray(apiRaw?.systems) ? apiRaw.systems : []
  if (!systems.length) return
  const isRamp = (m: any) => m && String(m.kw || '').includes('_USERAMP')
  const pending = systems.some((s) =>
    (Array.isArray(s?.mats) ? s.mats : []).some((m: any) => isRamp(m) && m.f_MiddlePointPos === undefined)
  )
  if (!pending) return
  const table = await loadRampMid()
  if (!table) return
  for (const s of systems) {
    for (const m of Array.isArray(s?.mats) ? s.mats : []) {
      if (!isRamp(m) || m.f_MiddlePointPos !== undefined) continue
      const e = table[m.name]
      if (!e) continue
      if (typeof e.mp === 'number') m.f_MiddlePointPos = e.mp
      if (typeof e.mp1 === 'number') m.f_MiddlePointPos1 = e.mp1
      if (typeof e.ds === 'number') m.f_Desaturate = e.ds
    }
  }
}

/**
 * r61 缺口 36：非 ramp 材质的 `_Desaturate`。
 *
 * unity-api dump 的 m_Floats 不导出 `_Desaturate`（Unity Editor API 限制），
 * 全库 475 个有 desat 真值的材质里只有 42 个 ramp 材质被 ramp-mid.json 侧表
 * 覆盖（那 42 个有 _USERAMP keyword）。剩余 433 个非 ramp 材质的 desat 真值
 * 只存在于 `materials.json` 的 `floats._Desaturate` 字段——Unity 离线批量导出
 * 的材质总表（不是 YAML，是同一套 unity-materials.py 脚本生成的 JSON）。
 *
 * 这里 fetch materials.json（全库共享一次），按材质名建索引，然后在每个 preset
 * 的材质上**只补缺**：`f_Desaturate` 已存在的（被 ramp-mid.json 补过的 ramp 材质）
 * 一律不动；不存在的（非 ramp 材质）才写入 materials.json 里的 float 值。
 * ramp-mid.json 里 ds 字段值和 materials.json 里 floats._Desaturate 是同一份
 * 真值来源（都来自同一批 `.mat` YAML 的 m_Floats），双保险门控保证两边不会打架。
 */
let materialsJsonPromise: Promise<Map<string, number> | null> | null = null

function loadMaterialsJson(): Promise<Map<string, number> | null> {
  if (!materialsJsonPromise) {
    materialsJsonPromise = fetch(`${PRESET_BASE}materials.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j?.materials) return null
        const idx = new Map<string, number>()
        for (const m of Object.values<{ name?: string; floats?: Record<string, number> }>(j.materials)) {
          const name = m?.name
          const ds = m?.floats?._Desaturate
          if (name && typeof ds === 'number' && Math.abs(ds) > 0.0005) idx.set(name, ds)
        }
        return idx
      })
      .catch(() => null)
  }
  return materialsJsonPromise
}

async function mergeNonRampDesat(apiRaw: any): Promise<void> {
  const systems: any[] = Array.isArray(apiRaw?.systems) ? apiRaw.systems : []
  if (!systems.length) return
  const idx = await loadMaterialsJson()
  if (!idx) return
  for (const s of systems) {
    for (const m of Array.isArray(s?.mats) ? s.mats : []) {
      if (!m || typeof m !== 'object') continue
      if (m.f_Desaturate !== undefined) continue // ramp-mid.json 已补过，不动
      const ds = idx.get(m.name)
      if (typeof ds === 'number') m.f_Desaturate = ds
    }
  }
}

/**
 * 离线 CustomData 侧表（`public/unity-presets/customdata/<slug>.json`）。
 *
 * api dump 的 `customData` 块只有 r38 重导过的 8 个文件带，其余 676 个仍缺（缺口 15）。
 * 整库重导要走 Unity 批处理 + 写盘 343MB；而 CustomDataModule 本来就是 prefab YAML 里
 * 序列化好的资产，`tools/unity-customdata-yaml.py` 离线解析同一份资产即可拿到同一条真值
 * （已对 8 个有 Unity 真值的 preset 逐系统对账 414/414 全等）。
 *
 * 只做「补缺」：dump 自带 `customData` 的系统一律不动，所以对已有真值的 preset 零影响。
 */
const customDataCache = new Map<string, { systems?: Array<{ idx?: number; name?: string; goPath?: string; customData?: any }> } | null>()

async function mergeCustomData(apiRaw: any, apiFile: string): Promise<void> {
  if (LEGACY_CUSTOM_SIDE) return
  const systems: any[] = Array.isArray(apiRaw?.systems) ? apiRaw.systems : []
  if (!systems.length) return
  // dump 自带真值（哪怕全是 enabled=false）时不掺侧表，避免两条来源打架
  if (systems.every((s) => s && s.customData !== undefined)) return
  const slug = apiFile.replace(/\.json$/i, '')
  let table = customDataCache.get(slug) ?? null
  if (table === null) {
    try {
      const r = await fetch(`${PRESET_BASE}customdata/${slug}.json`, { cache: 'no-cache' })
      table = r.ok ? await r.json() : null
    } catch {
      table = null
    }
    customDataCache.set(slug, table)
  }
  const entries = table?.systems
  if (!Array.isArray(entries) || !entries.length) return

  // A/B 归因专用：新侧表已全量保留，同名桶不再被压缩，仅回退「对齐算法」无法复现
  // 修复前的错配。?legacyCustomPair=1 时额外按 effective 过滤（模拟旧产表），再走旧
  // 桶+clamp 对齐，完整复现 r46 修复前行为。产品路径零开销、零影响。
  const legacyEffective = (cd: any): boolean => {
    if (!cd || !cd.enabled) return false
    const c1 = Array.isArray(cd.custom1) ? cd.custom1 : []
    for (let i = 0; i < 2; i++) {
      const c = c1[i]
      if (!c) continue
      if ([c.constant, c.constantMin, c.constantMax].some((v) => Math.abs(Number(v) || 0) > 1e-6)) return true
      const mult = Number(c.curveMultiplier) || 1
      for (const cu of [c.curve, c.curveMin, c.curveMax]) {
        const keys = cu && Array.isArray(cu.keys) ? cu.keys : []
        if (keys.some((k) => Math.abs((Number(k?.v) || 0) * mult) > 1e-6)) return true
      }
    }
    return false
  }
  const pairEntries = LEGACY_CUSTOM_PAIR
    ? entries.filter((e) => legacyEffective(e?.customData))
    : entries

  // r46：侧表每条带 `idx` —— 它在**未过滤的 Unity 全量系统列表**中的 0-based 下标。
  // 产表脚本不再过滤非 effective 系统（19 条全保留），因此侧表与 api dump 的 systems
  // 同序同数，按 idx 直接精确配对即可，无需再靠 `goPath|name` 出现序猜同名层。
  // 根因：旧侧表只留 effective 系统（19→12），同名桶被压缩，mergeCustomData 用
  // Math.min(i, len-1) 把多余同名层 clamp 到桶内最后一条曲线 —— holy_trail 的
  // FuzzAdd_Soft 4 个系统里 idx7/idx17 被错误注入 x=250 的 Custom1（×(250+1) 把
  // 暗蓝放大 251 倍 → 灰白亮晕）。Unity 全量真值里这两层 effective=false、x=0。
  const indexed = !LEGACY_CUSTOM_PAIR && entries.some((e) => Number.isInteger(e?.idx))
  if (indexed) {
    // 结构性可信判据：侧表全量保留 → 条数与 api dump 相等、idx 连续覆盖 0..n-1。
    // 此时 idx 就是权威下标（同一 prefab YAML 的 Unity 深度优先序，与 dump 同口径），
    // 直接按 idx 赋值。刻意不做逐条 name 硬校验：全库有 9 条 name 字面差异
    // （如 prefab YAML '11'/'21' vs dump 归一化 '1_1'/'2_1'），idx/顺序仍严格对齐，
    // 硬校验反而会把这些层的 Custom1 静默丢掉。
    // 仅当条数不等或 idx 不连续（侧表与 dump 可能不同源）时才逐条核对 name。
    const maxIdx = entries.reduce((m, e) => Math.max(m, Number.isInteger(e?.idx) ? (e.idx as number) : -1), -1)
    const trusted = entries.length === systems.length && maxIdx === systems.length - 1
    for (const e of entries) {
      if (!Number.isInteger(e?.idx)) continue
      const s = systems[e.idx as number]
      if (!s || s.customData !== undefined) continue
      if (!trusted && e.name && s.name && e.name !== s.name) continue
      s.customData = e.customData
    }
    return
  }

  // 旧格式侧表（无 idx）或 ?legacyCustomPair=1：按 goPath|name 出现序对齐。
  // r46 修复：产品路径不再 Math.min clamp —— 同名层超出侧表条数时该层视为「无 Custom1」
  // （Unity 里这些层本来就是 effective=false），绝不复用桶内最后一条曲线。
  // legacyCustomPair=1 时保留旧 clamp 行为，供 A/B 归因复现。
  const buckets = new Map<string, any[]>()
  for (const e of pairEntries) {
    const k = `${e?.goPath || ''}|${e?.name || ''}`
    const arr = buckets.get(k)
    if (arr) arr.push(e)
    else buckets.set(k, [e])
  }
  const used = new Map<string, number>()
  for (const s of systems) {
    if (!s || s.customData !== undefined) continue
    const k = `${s.goPath || ''}|${s.name || ''}`
    const cand = buckets.get(k)
    if (!cand) continue
    const i = used.get(k) || 0
    used.set(k, i + 1)
    if (LEGACY_CUSTOM_PAIR) {
      s.customData = cand[Math.min(i, cand.length - 1)]?.customData
    } else if (i < cand.length) {
      s.customData = cand[i].customData
    }
    // i >= cand.length：跳过，保持「无 Custom1」（Unity 语义正确）
  }
}

/**
 * 以 manifest 为权威做 slug → api 文件解析：
 *  1. entry key 与 effect id 完全相等；
 *  2. api key 去序号前缀（`4_xxx` → `xxx`）后与 effect id 相等。
 * 不硬编码前缀猜测；解析不到返回 null（不回退 effects 兜底）。
 */
/**
 * 从 legacy vfx 只读 camera 元信息合并进转换 doc（api dump 不导机位）。
 * 不读取 vfx 的粒子参数，不影响转换器纯函数契约；fetch 失败/缺字段时保留兜底机位。
 */
async function mergeLegacyCamera(doc: EffectDoc, effectId: string, manifest: UnityLibraryManifest | null): Promise<void> {
  const entry = manifest?.effects?.find((e) => e.id === effectId)
  const file = entry?.file
  if (!file) return
  try {
    const r = await fetch(`${PRESET_BASE}${file}`, { cache: 'no-store' })
    if (!r.ok) return
    const legacy = (await r.json()) as { camera?: { position?: number[]; target?: number[]; fov?: number } }
    const cam = legacy?.camera
    if (cam && Array.isArray(cam.position) && cam.position.length >= 3) {
      const pos = cam.position.map(Number) as [number, number, number]
      const tgt = Array.isArray(cam.target) && cam.target.length >= 3
        ? (cam.target.map(Number) as [number, number, number])
        : ([0, 1, 0] as [number, number, number])
      // r47 · 手性转换：legacy vfx 的 camera 是 Unity 参考相机（左手系 X 右 / Z 前），
      // three 是右手系（X 右 / Z 后）。相机 position 与 target 的 X 分量必须同步取反，
      // 否则 three 的 right 与 Unity 相反 → 画面水平镜像（X 偏 ~0.1、Y 完全对齐）。
      // 数学与像素实证见 LEGACY_CAMERA_HAND 注释 / pipeline-cutover.md §14.26。
      // 注意：这里只动「Unity 数据进入 three」的边界；presets.ts 里为 three 手写机位不经过此函数。
      const hand = LEGACY_CAMERA_HAND ? 1 : -1
      doc.camera = {
        position: [pos[0] * hand, pos[1], pos[2]],
        target: [tgt[0] * hand, tgt[1], tgt[2]],
        fov: Number(cam.fov) || 45
      }
    }
  } catch {
    // 机位合并失败不阻断转换：保留转换器兜底相机。
  }
}

function resolveApiFile(api: ApiManifest | null, effectId: string): string | null {
  const entries = api?.entries || {}
  const direct = entries[effectId]?.canonical?.file
  if (direct) return direct
  for (const [key, ent] of Object.entries(entries)) {
    const stripped = key.replace(/^\d+_/, '')
    if (stripped === effectId && ent?.canonical?.file) return ent.canonical.file
  }
  return null
}

/** 载入 preset 文档：默认走 api raw + 内存转换；`?legacyEffects=1` 才读 effects vfx 对照。 */
export function fetchUnityEffect(item: UnityLibraryEffect): Promise<EffectDoc | null> {
  const cached = docCache.get(item.id)
  if (cached) return Promise.resolve(cloneDoc(cached))

  const hit = inflight.get(item.id)
  if (hit) return hit

  const task = (async (): Promise<EffectDoc | null> => {
    try {
      if (LEGACY_EFFECTS) {
        const r = await fetch(`${PRESET_BASE}${item.file}`, { cache: 'no-store' })
        if (!r.ok) return null
        const doc = normalizeDoc((await r.json()) as EffectDoc)
        docCache.set(item.id, doc)
        return cloneDoc(doc)
      }

      const [apiManifest, texturesIndex, meshesIndex, manifest] = await Promise.all([
        loadApiManifest(),
        loadTexturesIndex(),
        loadMeshesIndex(),
        loadUnityManifest()
      ])
      const apiFile = resolveApiFile(apiManifest, item.id)
      if (!apiFile) return null
      const r = await fetch(`${PRESET_BASE}unity-api/${apiFile}`, { cache: 'no-store' })
      if (!r.ok) return null
      const apiRaw = await r.json()
      // 缺 customData 的 preset（全库 676/679）用离线 YAML 侧表补 Custom1 语义；
      // 自带真值的 8 个文件不动。见 mergeCustomData 注释与缺口 15 / 缺口 18。
      await mergeCustomData(apiRaw, apiFile)
      // _USERAMP 三色带：dump 缺两个中点与去饱和，按材质名从 ramp-mid.json 侧表补。
      await mergeRampMid(apiRaw)
      // r61 缺口 36：materials.json 里的 _Desaturate 真值按材质名 merge，只补 ramp-mid 没覆盖的非 ramp 材质。
      await mergeNonRampDesat(apiRaw)
      const doc = apiRawToRuntimeDoc(apiRaw, {
        meshesIndex: meshesIndex ?? undefined,
        texturesIndex: texturesIndex ?? undefined,
        manifest: manifest ?? undefined
      })
      // api dump 不含机位：legacy vfx 的 camera 是 Unity 参考相机（holy cam46 与之一致），
      // 只读其 camera 元信息合并进转换结果；转换器本身仍为纯函数。缺机位时保留兜底。
      await mergeLegacyCamera(doc, item.id, manifest)
      normalizeDoc(doc)
      docCache.set(item.id, doc)
      return cloneDoc(doc)
    } catch {
      return null
    } finally {
      inflight.delete(item.id)
    }
  })()
  inflight.set(item.id, task)
  return task
}

/** 分组配色：按分组名散列，UI 上给每条一个稳定的色带 */
export function groupAccent(label: string): string {
  let h = 0
  for (let i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) % 360
  return `hsl(${h} 62% 52%)`
}
