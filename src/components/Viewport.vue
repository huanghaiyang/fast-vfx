<template>
  <section class="viewport">
    <canvas ref="canvas" class="vp-canvas"></canvas>

    <div class="vp-overlay">
      <div class="vp-top">
        <div class="seg">
          <button :class="{ on: S.mode === 'translate' }" @click="S.mode = 'translate'" title="移动 (W)">移动</button>
          <button :class="{ on: S.mode === 'rotate' }" @click="S.mode = 'rotate'" title="旋转 (E)">旋转</button>
          <button :class="{ on: S.mode === 'scale' }" @click="S.mode = 'scale'" title="缩放 (R)">缩放</button>
        </div>
        <div class="chips">
          <button class="chip" :class="{ on: S.doc.bloom }" @click="toggle('bloom')">✦ 泛光</button>
          <button class="chip" :class="{ on: S.doc.grid }" @click="toggle('grid')">▦ 网格</button>
          <button class="chip" :class="{ on: S.showPaths }" title="显示位移轨道的轨迹线" @click="togglePaths">◈ 路径</button>
          <button class="chip" title="按可见内容自动框住视角 (F)" @click="A.autoFitView()">⤢ 自适应</button>
          <button class="chip" @click="A.captureCamera()">◎ 机位</button>
        </div>
      </div>

      <!-- 坐标系指示器：跟着相机转，X 红 / Y 绿 / Z 蓝（Unity 视口习惯） -->
      <div class="vp-axis" v-if="axis.length">
        <svg viewBox="0 0 76 76">
          <line
            v-for="a in axis"
            :key="a.label"
            x1="38"
            y1="38"
            :x2="a.x"
            :y2="a.y"
            :stroke="a.color"
            :stroke-width="a.w"
            :opacity="a.op"
            stroke-linecap="round"
          />
          <circle v-for="a in axis" :key="a.label + 'd'" :cx="a.x" :cy="a.y" :r="a.r" :fill="a.color" :opacity="a.op" />
          <text v-for="a in axis" :key="a.label + 't'" :x="a.tx" :y="a.ty" :fill="a.color" :opacity="a.op">{{ a.label }}</text>
          <circle cx="38" cy="38" r="2" fill="#8b93a7" />
        </svg>
      </div>

      <div class="vp-left">
        <div class="stat"><b>{{ S.fps || '—' }}</b> FPS</div>
        <div class="stat"><b>{{ S.doc.objects.length }}</b> 对象</div>
        <div class="stat"><b>{{ S.time.toFixed(2) }}</b> / {{ S.doc.duration.toFixed(2) }}s</div>
      </div>

      <div class="vp-hint">左键环绕 · 右键平移 · 滚轮缩放 · 单击选中 · W/E/R 切换变换</div>

      <div class="vp-selected" v-if="selLabel">
        <span class="dot"></span>{{ selLabel }}
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { S, A, pushHistory, registerEngine } from '../core/store'
import { FXEngine } from '../core/engine'

const canvas = ref<HTMLCanvasElement>()
let engine: FXEngine | null = null

const selLabel = computed(() => {
  const o = S.doc.objects.find((x) => x.id === S.selectedId)
  if (!o) return ''
  return `${o.name} · ${o.kind === 'particles' ? '粒子' : '模型'}`
})

/* ------------------------------ 坐标系指示器 ------------------------------ */
// 世界三轴投到相机基向量上：投影长度 = 正冲着相机就短，垂直视线就长（跟 Unity 视口的小 gizmo 同语义）。
// 颜色固定 X 红 / Y 绿 / Z 蓝；朝向观察者的轴端点更大更亮。
type AxisItem = { label: string; color: string; x: number; y: number; tx: number; ty: number; r: number; w: number; op: number }
const axis = ref<AxisItem[]>([])
let axisRaf = 0
let axisKey = ''

function updateAxis() {
  const cam = engine?.camera
  if (!cam) return
  const q = cam.quaternion
  const key = `${q.x.toFixed(3)},${q.y.toFixed(3)},${q.z.toFixed(3)},${q.w.toFixed(3)}`
  if (key === axisKey) return
  axisKey = key
  const m = cam.matrixWorld.elements
  const right = [m[0], m[1], m[2]]
  const up = [m[4], m[5], m[6]]
  const back = [m[8], m[9], m[10]] // 相机 +Z 是「朝观察者」的反向 ⇒ 用它判前后
  const raw = [
    { label: 'X', color: '#ff6b6b', v: [1, 0, 0] },
    { label: 'Y', color: '#5ad07a', v: [0, 1, 0] },
    { label: 'Z', color: '#5c9dff', v: [0, 0, 1] }
  ]
  const list: AxisItem[] = raw.map((a) => {
    const sx = a.v[0] * right[0] + a.v[1] * right[1] + a.v[2] * right[2]
    const sy = a.v[0] * up[0] + a.v[1] * up[1] + a.v[2] * up[2]
    const sz = -(a.v[0] * back[0] + a.v[1] * back[1] + a.v[2] * back[2])
    const len = Math.hypot(sx, sy)
    const near = (Math.max(-1, Math.min(1, sz)) + 1) / 2 // 1 = 朝观察者
    const L = 22 + 5 * near
    const clamp = (v: number) => Math.max(5, Math.min(71, v))
    const x = clamp(38 + sx * L)
    const y = clamp(38 - sy * L)
    // 标签放在端点外侧一点；轴几乎正对相机时（len≈0）落在圆心旁，避免三轴标签叠死
    const dirx = len > 1e-4 ? sx / len : 0
    const diry = len > 1e-4 ? -sy / len : 0
    const reach = Math.hypot(x - 38, y - 38) + 9
    const tx = clamp(38 + dirx * reach)
    const ty = clamp(38 + diry * reach + 3)
    return {
      label: a.label,
      color: a.color,
      x,
      y,
      tx,
      ty,
      r: 2.2 + 1.3 * near,
      w: 1.5 + 1.8 * near,
      op: 0.5 + 0.5 * near
    }
  })
  axis.value = list
}

function axisLoop() {
  updateAxis()
  axisRaf = requestAnimationFrame(axisLoop)
}

function toggle(key: 'bloom' | 'grid') {
  pushHistory()
  S.doc[key] = !S.doc[key]
}

function togglePaths() {
  S.showPaths = !S.showPaths
}

onMounted(() => {
  engine = new FXEngine(canvas.value!, S as any, {
    onSelect: (id) => {
      S.selectedId = id
    },
    onTime: (t) => {
      S.time = t
    },
    onFps: (f) => {
      S.fps = f
    },
    onTransform: (id) => {
      A.autoKeyTransform(id)
    }
  })
  engine.onBeforeEdit = pushHistory
  registerEngine(engine)
  axisRaf = requestAnimationFrame(axisLoop)
})

watch(
  () => S.doc,
  () => engine?.sync(),
  { deep: true }
)
watch(() => S.version, () => engine?.sync())
watch(
  () => S.selectedId,
  (id) => engine?.setSelection(id)
)
watch(
  () => S.mode,
  (m) => engine?.setMode(m)
)
watch(
  () => S.showPaths,
  (v) => engine?.setShowPaths(v)
)

onBeforeUnmount(() => {
  cancelAnimationFrame(axisRaf)
  registerEngine(null)
  engine?.dispose()
  engine = null
})
</script>

<style scoped>
.viewport {
  position: relative;
  min-width: 0;
  min-height: 0;
  background: radial-gradient(circle at 50% 42%, #151a26 0%, #08090f 62%, #05060a 100%);
  overflow: hidden;
}
.vp-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  outline: none;
}
.vp-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.vp-top {
  position: absolute;
  top: 10px;
  left: 10px;
  right: 10px;
  display: flex;
  justify-content: space-between;
  pointer-events: none;
}
.vp-top > * {
  pointer-events: auto;
}
.chips {
  display: flex;
  gap: 6px;
}
.chip {
  background: rgba(12, 14, 22, 0.78);
  border: 1px solid var(--line);
  color: var(--dim);
  padding: 5px 9px;
  font-size: 11px;
  backdrop-filter: blur(6px);
}
.chip.on {
  color: var(--accent);
  border-color: rgba(255, 138, 61, 0.45);
  background: rgba(255, 138, 61, 0.1);
}
.vp-left {
  position: absolute;
  left: 12px;
  bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 10.5px;
  color: var(--dim-2);
  background: rgba(8, 10, 16, 0.6);
  border: 1px solid var(--line-soft);
  border-radius: 6px;
  padding: 6px 9px;
  backdrop-filter: blur(6px);
}
.stat b {
  color: #c9d1e4;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.vp-hint {
  position: absolute;
  right: 12px;
  bottom: 14px;
  font-size: 10.5px;
  color: #5c6479;
  pointer-events: none;
}
.vp-axis {
  position: absolute;
  right: 12px;
  top: 44px;
  width: 76px;
  height: 76px;
  pointer-events: none;
  background: rgba(8, 10, 16, 0.5);
  border: 1px solid var(--line-soft);
  border-radius: 8px;
  backdrop-filter: blur(6px);
}
.vp-axis svg {
  width: 100%;
  height: 100%;
  display: block;
  font-size: 9px;
  font-weight: 600;
  text-anchor: middle;
}
.vp-selected {
  position: absolute;
  left: 50%;
  top: 10px;
  transform: translateX(-50%);
  background: rgba(12, 14, 22, 0.8);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 4px 12px;
  font-size: 11px;
  color: #cdd5e6;
  display: flex;
  align-items: center;
  gap: 6px;
  backdrop-filter: blur(6px);
}
.vp-selected .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 8px var(--accent);
}
</style>
