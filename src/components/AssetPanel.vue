<template>
  <aside class="panel left">
    <div class="tabs">
      <button :class="{ on: S.tab === 'preset' }" @click="S.tab = 'preset'">预设</button>
      <button :class="{ on: S.tab === 'model' }" @click="S.tab = 'model'">模型</button>
      <button :class="{ on: S.tab === 'texture' }" @click="S.tab = 'texture'">贴图</button>
      <button :class="{ on: S.tab === 'unity' }" @click="S.tab = 'unity'">Unity</button>
    </div>

    <div class="panel-body">
      <div v-if="S.tab === 'preset'" class="pad">
        <div class="phint">一键载入完整特效，可直接在此基础上改造。</div>
        <template v-for="g in groups" :key="g.tag">
          <div class="pgroup">
            <em>{{ g.tag }}</em>
            <i>{{ g.items.length }}</i>
            <span class="pline"></span>
          </div>
          <button class="preset" v-for="p in g.items" :key="p.id" @click="A.setPreset(p.id)">
            <span class="stripe" :style="{ background: p.accent }"></span>
            <span class="pi">
              <span class="pn">{{ p.name }}</span>
              <span class="pd">{{ p.desc }}</span>
            </span>
            <span class="arrow">›</span>
          </button>
        </template>
        <button class="blank" @click="A.newDoc()">＋ 新建空场景</button>

        <div class="pgroup">
          <em>Unity 特效库</em>
          <i>{{ unityCount }}</i>
          <span class="pline"></span>
        </div>
        <div class="vhint2" v-if="S.unityLibLoading">正在载入内置库清单…</div>
        <div class="vhint2" v-else-if="S.unityLibOffline">未找到内置库清单（public/unity-presets/manifest.json）。</div>
        <template v-else-if="unityCount">
          <input class="usearch" v-model="uq" :placeholder="`在 ${unityCount} 套里搜索特效名 / 分组`" />
          <div v-if="!unityGroups.length" class="vhint2">没有匹配的特效。</div>
          <div class="urow" v-for="g in unityGroups" :key="g.label">
            <div class="pgroup cat">
              <em>{{ g.label }}</em>
              <i>{{ g.total }}</i>
              <span class="pline"></span>
            </div>
            <button class="preset" v-for="e in g.items" :key="e.id" :disabled="S.busy" @click="A.loadUnityPreset(e.id)">
              <span class="stripe" :style="{ background: groupAccent(g.label) }"></span>
              <span class="pi">
                <span class="pn">{{ e.name }}</span>
                <span class="pd">{{ e.objects }} 个粒子系统 · {{ e.duration }}s</span>
              </span>
              <span class="arrow">›</span>
            </button>
            <button v-if="g.more > 0" class="blank" @click="expandGroup(g.label)">显示更多（还有 {{ g.more }}）</button>
          </div>
        </template>
      </div>

      <div v-else-if="S.tab === 'model'" class="pad">
        <div class="phint">内置参数化模型，全部可导出为 Godot 网格。</div>
        <div class="grid">
          <button class="geo" v-for="g in GEO_LIST" :key="g.kind" @click="A.addModel(g.kind)" :title="g.hint">
            <span class="ico" v-html="GEO_ICONS[g.kind]"></span>
            <span class="gl">{{ g.label }}</span>
          </button>
        </div>
        <div class="tipbox">
          <b>建模流程</b>
          <div class="hint">添加模型 → 右侧调尺寸 / 细分 / 形变 / 材质 → 时间轴打关键帧 → 导出 Godot。</div>
        </div>

        <div class="pgroup">
          <em>上传模型</em>
          <i>{{ assets.length }}</i>
          <span class="pline"></span>
        </div>
        <button class="blank" @click="glbInput?.click()">＋ 上传 GLB / GLTF（存到 data/models）</button>
        <input ref="glbInput" type="file" accept=".glb,.gltf" multiple hidden @change="onGlbUpload" />
        <div v-if="!assets.length" class="vhint2">暂无上传模型；文件会写进项目目录 data/models，可被 git 管理。</div>
        <template v-for="g in assetGroups" :key="g.category">
          <div class="pgroup cat">
            <em>{{ g.category }}</em>
            <i>{{ g.items.length }}</i>
            <span class="pline"></span>
          </div>
          <div class="asset" v-for="a in g.items" :key="a.id">
            <button class="aMain" @click="useAsset(a)" :title="'添加实例：' + a.name">
              <span class="aName">{{ a.name }}</span>
              <span class="aMeta">{{ a.sizeKB }} KB{{ a.tris ? ' · ' + a.tris + ' tri' : '' }}{{ a.url ? '' : ' · 仅临时' }}</span>
            </button>
            <select :value="a.category" @change="changeCat(a.id, ($event.target as HTMLSelectElement).value)">
              <option v-for="c in MODEL_CATEGORIES" :key="c" :value="c">{{ c }}</option>
            </select>
            <button class="aDel" @click="dropAsset(a.id)" title="从库中移除">×</button>
          </div>
        </template>
      </div>

      <div v-else-if="S.tab === 'unity'" class="pad">
        <div class="phint">上传 unitypackage 或已导出的 unity-dump.json，服务端转成可编辑工程，直接载入继续改。</div>
        <button class="blank" :disabled="unityBusy" @click="pkgInput?.click()">＋ 上传 .unitypackage（需 UnityPy）</button>
        <input ref="pkgInput" type="file" accept=".unitypackage" hidden @change="onUnityUpload" />
        <button class="blank" :disabled="unityBusy" @click="dumpInput?.click()">＋ 上传 unity-dump.json</button>
        <input ref="dumpInput" type="file" accept=".json,application/json" hidden @change="onUnityUpload" />
        <div class="vhint2" v-if="unityBusy">转换中… 大包可能要一两分钟，别切页。</div>
        <div class="vhint2" v-if="unityMsg">{{ unityMsg }}</div>

        <div class="pgroup">
          <em>待转换</em>
          <i>{{ unityUploads.length }}</i>
          <span class="pline"></span>
        </div>
        <div v-if="!unityUploads.length" class="vhint2">上传只入队，不会自动转换；点条目上的「转换」再生成工程。</div>
        <div class="asset" v-for="u in unityUploads" :key="u.id">
          <div class="aMain">
            <span class="aName">{{ u.name }}</span>
            <span class="aMeta">{{ u.kind === 'package' ? 'unitypackage' : 'dump json' }} · {{ u.sizeKB }} KB{{ u.converted ? ' · 已转换' : '' }}</span>
          </div>
          <button class="aConv" :disabled="convertingId === u.id" @click="convertUpload(u)">
            {{ convertingId === u.id ? '转换中' : '转换' }}
          </button>
          <button class="aDel" @click="removeUpload(u)" title="移除上传">×</button>
        </div>

        <div class="pgroup">
          <em>包库</em>
          <i>{{ unityItems.length }}</i>
          <span class="pline"></span>
        </div>
        <div v-if="!unityItems.length" class="vhint2">还没有转换好的包；转换结果会存到 data/unity。</div>
        <div class="asset" v-for="it in unityItems" :key="it.slug">
          <button class="aMain" @click="loadUnity(it)" :title="'载入「' + it.name + '」'">
            <span class="aName">{{ it.name }}</span>
            <span class="aMeta">{{ it.particles }} 粒子 / {{ it.objects }} 对象 · {{ it.duration }}s · {{ it.sizeKB }} KB</span>
          </button>
          <button class="aDel" @click="reportUnity(it)" title="下载转换报告">i</button>
          <button class="aDel" @click="delUnity(it)" title="删除">×</button>
        </div>
      </div>

      <div v-else class="pad">
        <div class="phint">程序化贴图实时生成；也可上传 PNG 作为粒子贴图。</div>
        <div class="grid tex-grid">
          <button class="tex" v-for="t in S.doc.textures.filter((x) => !x.params?.variant)" :key="t.id" @click="pickTexture(t.id)" :title="'应用「' + t.name + '」'">
            <img :src="thumb(t)" alt="" />
            <span class="tn">{{ t.name }}</span>
          </button>
        </div>
        <button class="blank" @click="fileInput?.click()">＋ 上传贴图 (PNG/JPG)</button>
        <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="onUpload" />

        <div class="pgroup">
          <em>变形贴图</em>
          <i>{{ variantGroups.length * VARIANT_COUNT }}</i>
          <span class="pline"></span>
        </div>
        <div class="phint">每类额外 {{ VARIANT_COUNT }} 种程序化变形，点缩略图直接套到选中对象。</div>
        <div class="vg" v-for="g in variantGroups" :key="g.base.id">
          <div class="vgname">{{ g.base.name }}</div>
          <div class="vrow">
            <button
              class="vtex"
              :class="{ on: curTexId === t.id }"
              v-for="(t, i) in g.items"
              :key="t.id"
              @click="pickVariant(t)"
              :title="t.name"
            >
              <img :src="thumb(t, 72)" alt="" />
              <span>{{ i + 1 }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  S,
  A,
  MODEL_CATEGORIES,
  addImportedModel,
  addModelAsset,
  addTexture,
  guessCategory,
  refreshModelLibrary,
  removeModelAsset,
  selectTexture,
  setModelCategory,
  toast,
  pushHistory,
  importProject,
  downloadBlob
} from '../core/store'
import { PRESETS } from '../core/presets'
import { GEO_LIST } from '../core/geometry'
import { BASE_TEXTURES, texVariant } from '../core/doc'
import { GEO_ICONS } from './icons'
import { canvasToDataURL, VARIANT_COUNT } from '../core/textures'
import { countTriangles, parseModel, saveServerModel } from '../core/assets'
import type { Preset } from '../core/presets'
import { groupAccent } from '../core/unityLibrary'
import type { ModelAsset, TextureAsset } from '../core/types'

const groups = computed(() => {
  const out: Array<{ tag: string; items: Preset[] }> = []
  for (const p of PRESETS) {
    let g = out.find((x) => x.tag === p.tag)
    if (!g) {
      g = { tag: p.tag, items: [] }
      out.push(g)
    }
    g.items.push(p)
  }
  return out
})

const variantGroups = computed(() =>
  BASE_TEXTURES.map((base) => ({
    base,
    items: Array.from({ length: VARIANT_COUNT }, (_, k) => texVariant(base, k + 1))
  }))
)

/* -------------------------------- Unity 内置特效库 -------------------------------- */
const uq = ref('')
const unityLimit = ref<Record<string, number>>({})
const LIB_STEP = 12

const unityCount = computed(() => S.unityLib?.effects.length || 0)

const unityGroups = computed(() => {
  const all = S.unityLib?.effects || []
  const q = uq.value.trim().toLowerCase()
  const shown: Array<{ label: string; total: number; more: number; items: typeof all }> = []
  const map = new Map<string, typeof all>()
  for (const e of all) {
    if (q && !`${e.name} ${e.group}`.toLowerCase().includes(q)) continue
    let arr = map.get(e.group)
    if (!arr) {
      arr = []
      map.set(e.group, arr)
    }
    arr.push(e)
  }
  for (const [label, items] of map) {
    const limit = unityLimit.value[label] || LIB_STEP
    shown.push({ label, total: items.length, more: Math.max(0, items.length - limit), items: items.slice(0, limit) })
  }
  return shown
})

function expandGroup(label: string) {
  unityLimit.value[label] = (unityLimit.value[label] || LIB_STEP) + LIB_STEP * 2
}

const curTexId = computed(() => {
  const obj = A.selected
  if (!obj) return ''
  return obj.kind === 'particles' ? obj.render.textureId : obj.material.textureId
})

const fileInput = ref<HTMLInputElement>()
const glbInput = ref<HTMLInputElement>()
const thumbCache = new Map<string, string>()

/* -------------------------------- 模型库 -------------------------------- */
const assets = computed<ModelAsset[]>(() => S.doc.modelAssets || [])

const assetGroups = computed(() => {
  const order = [...MODEL_CATEGORIES] as string[]
  const out: Array<{ category: string; items: ModelAsset[] }> = []
  for (const a of assets.value) {
    let g = out.find((x) => x.category === a.category)
    if (!g) {
      g = { category: a.category, items: [] }
      out.push(g)
    }
    g.items.push(a)
  }
  return out.sort((a, b) => {
    const ai = order.indexOf(a.category)
    const bi = order.indexOf(b.category)
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
  })
})

function useAsset(a: ModelAsset) {
  addImportedModel(a.id)
}

function changeCat(id: string, category: string) {
  setModelCategory(id, category)
}

function dropAsset(id: string) {
  removeModelAsset(id)
}

async function onGlbUpload(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  for (const file of files) {
    if (file.size > 60 * 1024 * 1024) {
      toast(`「${file.name}」超过 60MB，已跳过`, 'warn')
      continue
    }
    const buf = await file.arrayBuffer()
    const name = file.name.replace(/\.(glb|gltf)$/i, '')
    // 首选：写进项目 data/models
    const saved = await saveServerModel(name, buf)
    let asset: ModelAsset
    if (saved) {
      asset = {
        id: 'fa_' + saved.file.replace(/[^\w\u4e00-\u9fa5]/g, '_'),
        name,
        category: guessCategory(file.name),
        sizeKB: saved.sizeKB,
        file: saved.file,
        url: saved.url
      }
    } else {
      // 兜底：没有落盘能力时退回 base64 + IndexedDB 临时存储
      const dataUrl = await toDataUrl(buf)
      asset = {
        id: 'fa_' + Math.random().toString(36).slice(2, 8),
        name,
        category: guessCategory(file.name),
        sizeKB: Math.round(file.size / 1024),
        dataUrl
      }
      toast('开发服务器未启用落盘，先用临时存储', 'warn')
    }
    addModelAsset(asset)
    // 解析一次拿三角面数，顺便验证文件可用
    try {
      const g = await parseModel(asset.url || asset.dataUrl || '')
      const rec = (S.doc.modelAssets || []).find((x) => x.id === asset.id)
      if (rec) {
        rec.tris = countTriangles(g)
        S.version++
      }
    } catch {
      toast(`「${file.name}」解析失败，可能不是有效的 GLB`, 'warn')
    }
    toast(`已导入「${name}」`, 'ok')
  }
}

function toDataUrl(buf: ArrayBuffer): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.readAsDataURL(new Blob([buf], { type: 'model/gltf-binary' }))
  })
}

/* -------------------------------- Unity 包库 -------------------------------- */
interface UnityItem {
  slug: string
  file: string
  name: string
  objects: number
  particles: number
  duration: number
  sizeKB: number
  report: boolean
}

interface UnityUpload {
  id: string
  file: string
  name: string
  kind: 'package' | 'dump'
  sizeKB: number
  created: number
  converted: string
}

const pkgInput = ref<HTMLInputElement>()
const dumpInput = ref<HTMLInputElement>()
const unityItems = ref<UnityItem[]>([])
const unityUploads = ref<UnityUpload[]>([])
const unityBusy = ref(false)
const convertingId = ref('')
const unityMsg = ref('')

async function refreshUnity() {
  try {
    const res = await fetch('/api/unity/list')
    if (!res.ok) throw new Error(await res.text())
    const data = (await res.json()) as { items: UnityItem[] }
    unityItems.value = data.items || []
  } catch (err) {
    unityMsg.value = '包库读取失败：' + (err as Error).message
  }
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)))
  }
  return btoa(bin)
}

async function refreshUploads() {
  try {
    const res = await fetch('/api/unity/uploads')
    if (!res.ok) throw new Error(await res.text())
    const data = (await res.json()) as { uploads: UnityUpload[] }
    unityUploads.value = data.uploads || []
  } catch (err) {
    unityMsg.value = '上传队列读取失败：' + (err as Error).message
  }
}

async function onUnityUpload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || unityBusy.value) return
  if (file.size > 200 * 1024 * 1024) {
    unityMsg.value = '文件超过 200MB，先拆包再上传'
    return
  }
  unityBusy.value = true
  unityMsg.value = `正在上传「${file.name}」…`
  try {
    const kind = /\.unitypackage$/i.test(file.name) ? 'package' : 'dump'
    const res = await fetch('/api/unity/upload', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: file.name.replace(/\.(unitypackage|json)$/i, ''),
        kind,
        base64: arrayBufferToBase64(await file.arrayBuffer())
      })
    })
    const data = (await res.json()) as { upload?: UnityUpload; error?: string }
    if (!res.ok || !data.upload) {
      unityMsg.value = data.error || '上传失败'
      toast(unityMsg.value, 'warn')
      return
    }
    unityMsg.value = `已上传「${data.upload.name}」，点「转换」开始解析`
    toast('文件已上传，等待手动转换', 'ok')
    await refreshUploads()
  } catch (err) {
    unityMsg.value = '上传失败：' + (err as Error).message
    toast(unityMsg.value, 'warn')
  } finally {
    unityBusy.value = false
  }
}

async function convertUpload(u: UnityUpload) {
  if (convertingId.value || unityBusy.value) return
  convertingId.value = u.id
  unityMsg.value = `正在转换「${u.name}」…`
  try {
    const res = await fetch('/api/unity/convert', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: u.id })
    })
    const data = (await res.json()) as { item?: UnityItem; log?: string[]; error?: string; hint?: string }
    if (!res.ok || !data.item) {
      unityMsg.value = data.error || '转换失败'
      if (data.hint) unityMsg.value += `（${data.hint}）`
      toast(unityMsg.value, 'warn')
      return
    }
    unityMsg.value = `已转换：${data.item.name} · ${data.item.particles} 个粒子系统，可在包库载入`
    toast('转换完成', 'ok')
    await Promise.all([refreshUploads(), refreshUnity()])
  } catch (err) {
    unityMsg.value = '转换失败：' + (err as Error).message
    toast(unityMsg.value, 'warn')
  } finally {
    convertingId.value = ''
  }
}

async function removeUpload(u: UnityUpload) {
  try {
    await fetch('/api/unity/deleteUpload', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: u.id })
    })
    await refreshUploads()
    toast('已移除上传', 'info')
  } catch (err) {
    toast('移除失败：' + (err as Error).message, 'warn')
  }
}

async function loadUnity(it: UnityItem) {
  try {
    const text = await (await fetch(`/data/unity/${encodeURIComponent(it.file)}`)).text()
    await importProject(new File([text], it.file, { type: 'application/json' }))
  } catch (err) {
    toast('载入失败：' + (err as Error).message, 'warn')
  }
}

async function reportUnity(it: UnityItem) {
  try {
    const res = await fetch(`/data/unity/${encodeURIComponent(it.slug + '-report.md')}`)
    if (!res.ok) throw new Error('没有转换报告')
    downloadBlob(new Blob([await res.text()], { type: 'text/markdown' }), `${it.slug}-report.md`)
  } catch (err) {
    toast((err as Error).message, 'warn')
  }
}

async function delUnity(it: UnityItem) {
  try {
    await fetch('/api/unity/delete', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug: it.slug })
    })
    await refreshUnity()
    toast(`已删除「${it.name}」`, 'info')
  } catch (err) {
    toast('删除失败：' + (err as Error).message, 'warn')
  }
}

// 侧栏列表 / 清单 / 模型库都是非首屏关键数据：推迟到空闲窗口再拉取，
// 避免 4 个面板接口与首屏 JS 编译、首帧渲染抢主线程与带宽。
const whenIdle = (cb: () => void, timeout = 1200) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(cb, { timeout })
  else window.setTimeout(cb, 200)
}

onMounted(() => {
  whenIdle(() => {
    void refreshUnity()
    void refreshUploads()
    void A.initUnityLibrary()
  })
  whenIdle(async () => {
    const added = await refreshModelLibrary()
    if (added) toast(`data/models 里发现 ${added} 个模型`, 'info')
  })
})

function thumb(t: TextureAsset, size = 96): string {
  if (t.dataUrl) return t.dataUrl
  const key = `${t.id}|${t.gen}|${t.params.seed}|${t.params.softness}|${t.params.variant ?? 0}|${size}`
  let v = thumbCache.get(key)
  if (!v) {
    v = canvasToDataURL(t.gen, t.params, size)
    thumbCache.set(key, v)
  }
  return v
}

function pickTexture(id: string) {
  if (!S.selectedId) {
    toast('先选中一个对象，再点击贴图应用', 'warn')
    return
  }
  selectTexture(id)
  toast('贴图已应用', 'ok')
}

function pickVariant(asset: TextureAsset) {
  if (!S.selectedId) {
    toast('先选中一个对象，再点击贴图应用', 'warn')
    return
  }
  const exist = S.doc.textures.find((t) => t.id === asset.id)
  if (!exist) addTexture({ ...asset })
  selectTexture(asset.id)
  toast(`已应用「${asset.name}」`, 'ok')
}

function onUpload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (file.size > 4 * 1024 * 1024) {
    toast('图片过大（上限 4MB）', 'warn')
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const asset: TextureAsset = {
      id: 'up_' + Math.random().toString(36).slice(2, 8),
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 12),
      gen: '',
      dataUrl: reader.result as string,
      params: { seed: 1, contrast: 1, softness: 0.5 }
    }
    addTexture(asset)
    if (S.selectedId) selectTexture(asset.id)
    toast('贴图已导入', 'ok')
  }
  reader.readAsDataURL(file)
  input.value = ''
}
</script>
