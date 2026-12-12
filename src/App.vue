<template>
  <div class="app">
    <TopBar />
    <div class="main" :class="{ 'no-left': !S.leftOpen, 'no-right': !S.rightOpen }">
      <AssetPanel v-if="S.leftOpen" />
      <Viewport />
      <Inspector v-if="S.rightOpen" />
    </div>
    <TimelinePanel />
    <div v-if="S.toast" class="toast" :class="S.toastKind">{{ S.toast }}</div>
    <HelpModal v-if="S.helpOpen" @close="S.helpOpen = false" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import TopBar from './components/TopBar.vue'
import AssetPanel from './components/AssetPanel.vue'
import Viewport from './components/Viewport.vue'
import Inspector from './components/Inspector.vue'
import TimelinePanel from './components/TimelinePanel.vue'
import HelpModal from './components/HelpModal.vue'
import { S, A, addImportedModel, undo, redo, saveProject, restoreAutosave, refreshModelLibrary, toast } from './core/store'
import { texVariant } from './core/doc'
import { VARIANT_COUNT } from './core/textures'
import { installSeededRandom } from './core/rng'

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function onKey(e: KeyboardEvent) {
  if (isTyping(e.target)) return
  const meta = e.ctrlKey || e.metaKey
  if (meta && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    e.shiftKey ? redo() : undo()
    return
  }
  if (meta && e.key.toLowerCase() === 's') {
    e.preventDefault()
    saveProject()
    return
  }
  if (e.code === 'Space') {
    e.preventDefault()
    A.togglePlay()
    return
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    A.remove()
    return
  }
  if (e.key === 'Escape') {
    S.mode = 'select'
    S.selectedId = null
    return
  }
  if (e.key.toLowerCase() === 'w') S.mode = 'translate'
  else if (e.key.toLowerCase() === 'e') S.mode = 'rotate'
  else if (e.key.toLowerCase() === 'r') S.mode = 'scale'
  else if (e.key.toLowerCase() === 'f') A.autoFitView()
  else if (e.key.toLowerCase() === 'k' && S.selectedId) A.addKeyframe('position')
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  if (restoreAutosave()) toast('已恢复上次编辑的自动存档', 'info')
  const q = new URLSearchParams(location.search)
  // ?seed=<n>：安装全局种子，各粒子系统走独立确定性 PRNG 流；不传 seed 保持原生随机。
  const seedRaw = q.get('seed')
  if (seedRaw != null && seedRaw !== '') installSeededRandom(Number(seedRaw))
  const preset = q.get('preset')
  if (preset) {
    // 先确保 Unity 库已加载；若 preset 在 manifest.effects 里则走 loadUnityPreset（异步 + 有 presetId 校验），
    // 否则回退到本地 PRESETS 的 setPreset。onMounted 顶层非 async，用 IIFE 包裹。
    ;(async () => {
      await A.initUnityLibrary()
      const hit = S.unityLib?.effects?.find((e) => e.id === preset)
      if (hit) {
        await A.loadUnityPreset(preset)
      } else {
        A.setPreset(preset)
      }
    })()
  }
  const t = q.get('t')
  if (t) {
    S.playing = false
    A.setTime(parseFloat(t) || 0)
  }
  const tab = q.get('tab')
  if (tab === 'preset' || tab === 'model' || tab === 'texture') S.tab = tab
  const sel = q.get('sel')
  if (sel !== null) {
    const obj = S.doc.objects[parseInt(sel, 10) || 0]
    if (obj) S.selectedId = obj.id
  }
  if (q.get('help') === '1') S.helpOpen = true
  // 调试：?texvar=3 把场景里所有基础贴图换成第 3 号变形
  const tv = parseInt(q.get('texvar') || '', 10)
  if (tv >= 1 && tv <= VARIANT_COUNT) {
    for (const o of S.doc.objects) {
      const id = o.kind === 'particles' ? o.render.textureId : o.material.textureId
      if (!id) continue
      const base = S.doc.textures.find((x) => x.id === id.replace(/_v\d+$/, ''))
      if (!base || (base.params?.variant ?? 0) > 0) continue
      const asset = texVariant(base, tv)
      if (!S.doc.textures.some((x) => x.id === asset.id)) S.doc.textures.push(asset)
      if (o.kind === 'particles') o.render.textureId = asset.id
      else o.material.textureId = asset.id
    }
    S.version++
  }
  // 调试：?variant=2 把场景里所有模型换成第 2 号变种
  const varN = parseInt(q.get('variant') || '', 10)
  if (varN >= 0 && varN <= 8) {
    for (const o of S.doc.objects) if (o.kind === 'model') o.params.variant = varN
    S.version++
  }
  // 调试：?asset=文件名 直接往场景里加一个上传模型实例
  const assetQ = q.get('asset')
  if (assetQ) {
    void (async () => {
      await refreshModelLibrary()
      const a = (S.doc.modelAssets || []).find((x) => x.file === assetQ || x.name === assetQ || x.id === assetQ)
      if (a) addImportedModel(a.id)
    })()
  }
  // 调试：?key=0:1,2 选中第 0 条轨道的第 1、2 个关键帧（两个即进入比对）
  const kq = q.get('key')
  if (kq) {
    const [ti, list] = kq.split(':')
    const tr = S.doc.tracks[parseInt(ti || '0', 10)]
    if (tr) {
      const idx = (list || '0')
        .split(',')
        .map((n) => parseInt(n, 10))
        .filter((n) => !isNaN(n))
      const keys = idx.map((i) => tr.keys[i]).filter(Boolean)
      if (keys.length) {
        A.selectKey(tr.id, keys[0], false)
        for (const k of keys.slice(1)) A.selectKey(tr.id, k, true)
      }
    }
  }
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>
