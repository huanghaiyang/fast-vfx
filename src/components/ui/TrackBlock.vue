<template>
  <div class="track-block" :class="{ dimmed: track.enabled === false }">
    <div class="tb-head">
      <span class="tb-label">{{ track.label }}</span>
      <span class="badge mode">{{ track.mode || '—' }}</span>
      <span v-if="track.enabled === false" class="badge off">Unity 侧模块关闭</span>
      <span v-else class="badge" :class="sourceClass(track)">{{ sourceText(track) }}</span>
    </div>
    <div class="api-line">api: {{ track.api }}</div>

    <!-- minmax 曲线轨：TwoCurves 并排 min / max 两条轨 -->
    <template v-if="track.kind === 'minmax'">
      <div v-if="track.min?.keys?.length && track.max?.keys?.length" class="curve-pair">
        <div class="curve-col">
          <div class="block-label">min 轨</div>
          <div class="table-scroll">
            <table class="curve-table kf-table">
              <thead><tr><th>t</th><th>v</th><th>inT</th><th>outT</th><th>inW</th><th>outW</th></tr></thead>
              <tbody>
                <tr v-for="(k, i) in track.min!.keys" :key="'min' + i">
                  <td>{{ ft(k.t) }}</td>
                  <td>{{ fv(k.v) }}</td>
                  <td>{{ fv(k.inT) }}</td>
                  <td>{{ fv(k.outT) }}</td>
                  <td>{{ fv(k.inW) }}</td>
                  <td>{{ fv(k.outW) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="curve-col">
          <div class="block-label">max 轨</div>
          <div class="table-scroll">
            <table class="curve-table kf-table">
              <thead><tr><th>t</th><th>v</th><th>inT</th><th>outT</th><th>inW</th><th>outW</th></tr></thead>
              <tbody>
                <tr v-for="(k, i) in track.max!.keys" :key="'max' + i">
                  <td>{{ ft(k.t) }}</td>
                  <td>{{ fv(k.v) }}</td>
                  <td>{{ fv(k.inT) }}</td>
                  <td>{{ fv(k.outT) }}</td>
                  <td>{{ fv(k.inW) }}</td>
                  <td>{{ fv(k.outW) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <template v-else-if="track.max?.keys?.length || track.min?.keys?.length">
        <div class="table-scroll">
          <table class="curve-table kf-table">
            <thead><tr><th>t</th><th>v</th><th>inT</th><th>outT</th><th>inW</th><th>outW</th></tr></thead>
            <tbody>
              <tr v-for="(k, i) in singleKeys" :key="i">
                <td>{{ ft(k.t) }}</td>
                <td>{{ fv(k.v) }}</td>
                <td>{{ fv(k.inT) }}</td>
                <td>{{ fv(k.outT) }}</td>
                <td>{{ fv(k.inW) }}</td>
                <td>{{ fv(k.outW) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <div v-else-if="scalarView" class="tb">{{ scalarView.text }}</div>
      <div v-else class="tb">无 k 帧</div>
    </template>

    <!-- gradient 轨：颜色键 + alpha 键两段；TwoGradients 并排 min / max -->
    <template v-else-if="track.kind === 'gradient'">
      <div v-if="track.gradient" class="gradient-block">
        <div class="block-label">颜色轨道</div>
        <div class="table-scroll">
          <table class="curve-table grad-table">
            <thead><tr><th>t</th><th>R</th><th>G</th><th>B</th><th>A</th><th></th></tr></thead>
            <tbody>
              <tr v-for="(k, i) in track.gradient!.colorKeys" :key="'c' + i">
                <td>{{ ft(k.t) }}</td>
                <td>{{ fv(k.r) }}</td>
                <td>{{ fv(k.g) }}</td>
                <td>{{ fv(k.b) }}</td>
                <td>{{ fv(k.a) }}</td>
                <td><span class="swatch" :style="{ background: swatch(k) }" /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="block-label" style="margin-top: 6px">Alpha 轨道</div>
        <div class="table-scroll">
          <table class="curve-table grad-table">
            <thead><tr><th>t</th><th>a</th></tr></thead>
            <tbody>
              <tr v-for="(k, i) in track.gradient!.alphaKeys" :key="'a' + i">
                <td>{{ ft(k.t) }}</td>
                <td>{{ fv(k.a) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div v-if="track.gradientMin && track.gradientMax" class="curve-pair">
        <div class="curve-col">
          <div class="block-label">min 渐变 · 颜色</div>
          <div class="table-scroll">
            <table class="curve-table grad-table">
              <thead><tr><th>t</th><th>R</th><th>G</th><th>B</th><th>A</th><th></th></tr></thead>
              <tbody>
                <tr v-for="(k, i) in track.gradientMin!.colorKeys" :key="'gc' + i">
                  <td>{{ ft(k.t) }}</td>
                  <td>{{ fv(k.r) }}</td>
                  <td>{{ fv(k.g) }}</td>
                  <td>{{ fv(k.b) }}</td>
                  <td>{{ fv(k.a) }}</td>
                  <td><span class="swatch" :style="{ background: swatch(k) }" /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="block-label" style="margin-top: 6px">min 渐变 · alpha</div>
          <div class="table-scroll">
            <table class="curve-table grad-table">
              <thead><tr><th>t</th><th>a</th></tr></thead>
              <tbody>
                <tr v-for="(k, i) in track.gradientMin!.alphaKeys" :key="'ga' + i">
                  <td>{{ ft(k.t) }}</td>
                  <td>{{ fv(k.a) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="curve-col">
          <div class="block-label">max 渐变 · 颜色</div>
          <div class="table-scroll">
            <table class="curve-table grad-table">
              <thead><tr><th>t</th><th>R</th><th>G</th><th>B</th><th>A</th><th></th></tr></thead>
              <tbody>
                <tr v-for="(k, i) in track.gradientMax!.colorKeys" :key="'hgc' + i">
                  <td>{{ ft(k.t) }}</td>
                  <td>{{ fv(k.r) }}</td>
                  <td>{{ fv(k.g) }}</td>
                  <td>{{ fv(k.b) }}</td>
                  <td>{{ fv(k.a) }}</td>
                  <td><span class="swatch" :style="{ background: swatch(k) }" /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="block-label" style="margin-top: 6px">max 渐变 · alpha</div>
          <div class="table-scroll">
            <table class="curve-table grad-table">
              <thead><tr><th>t</th><th>a</th></tr></thead>
              <tbody>
                <tr v-for="(k, i) in track.gradientMax!.alphaKeys" :key="'hga' + i">
                  <td>{{ ft(k.t) }}</td>
                  <td>{{ fv(k.a) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div v-else-if="scalarView" class="tb">{{ scalarView.text }}</div>
      <div v-else class="tb">无渐变键</div>
    </template>

    <!-- 颜色常值（Color / TwoColors / RandomColor）：min → max RGBA，A 单列 -->
    <template v-else-if="colorConst">
      <table class="curve-table grad-table color-const">
        <thead><tr><th></th><th></th><th>R</th><th>G</th><th>B</th><th>A</th></tr></thead>
        <tbody>
          <tr v-if="colorConst.min && colorConst.max">
            <td>min</td>
            <td><span class="swatch" :style="{ background: swatch(colorConst.min) }" /></td>
            <td>{{ fv(colorConst.min.r) }}</td>
            <td>{{ fv(colorConst.min.g) }}</td>
            <td>{{ fv(colorConst.min.b) }}</td>
            <td>{{ fv(colorConst.min.a) }}</td>
          </tr>
          <tr>
            <td>{{ colorConst.min && colorConst.max ? 'max' : 'color' }}</td>
            <td><span class="swatch" :style="{ background: swatch(colorConst.max) }" /></td>
            <td>{{ fv(colorConst.max.r) }}</td>
            <td>{{ fv(colorConst.max.g) }}</td>
            <td>{{ fv(colorConst.max.b) }}</td>
            <td>{{ fv(colorConst.max.a) }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <!-- 标量常值 / 随机区间 -->
    <template v-else-if="scalarView">
      <div class="tb">{{ scalarView.text }}</div>
      <div v-if="scalarView.sub" class="tb sub">{{ scalarView.sub }}</div>
    </template>

    <div v-if="track.source === 'export-missing' && track.enabled !== false" class="tb missing-note">导出缺失（api keys 空）</div>
    <div v-if="track.note" class="tb">{{ track.note }}</div>
    <div v-if="extraNote" class="tb sub">{{ extraNote }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CurveTrack, CurveTrackSource } from '../../core/types'

const props = defineProps<{ track: CurveTrack; extraNote?: string }>()

/** 数值 4 位有效；t 保留 3 位 */
const fv = (v: any) => (Number.isFinite(Number(v)) ? Number(v).toPrecision(4) : '—')
const ft = (v: any) => (Number.isFinite(Number(v)) ? Number(v).toFixed(3) : '—')

function swatch(c: { r: number; g: number; b: number; a: number } | undefined | null): string {
  if (!c) return 'transparent'
  const r = Math.round(Math.min(1, Math.max(0, Number(c.r) || 0)) * 255)
  const g = Math.round(Math.min(1, Math.max(0, Number(c.g) || 0)) * 255)
  const b = Math.round(Math.min(1, Math.max(0, Number(c.b) || 0)) * 255)
  const a = Number.isFinite(Number(c.a)) ? Number(c.a) : 1
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`
}

type Rgba = { r: number; g: number; b: number; a: number }

function toRgba(v: unknown): Rgba | null {
  if (!Array.isArray(v) || v.length < 3) return null
  const n = v.map((x) => Number(x))
  if (!n.every(Number.isFinite)) return null
  return { r: n[0], g: n[1], b: n[2], a: Number.isFinite(n[3]) ? n[3] : 1 }
}

/** 颜色常值：constant / constantMin / constantMax 为 RGBA 数组 */
const colorConst = computed<{ min: Rgba | null; max: Rgba } | null>(() => {
  const c = props.track.constants
  if (!c) return null
  const min = toRgba(c.constantMin) || toRgba(c.constant)
  const max = toRgba(c.constantMax) || toRgba(c.constant) || min
  if (!max) return null
  return { min, max }
})

const isArrVal = (v: unknown) => Array.isArray(v)

/** 常值通用格式化：布尔 / 字符串 / 数组（非 RGBA，如 speedRange [min,max]）/ 数值 */
function constText(v: unknown): string {
  if (v == null) return '—'
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (typeof v === 'string') return `"${v}"`
  if (Array.isArray(v)) return `[${v.map((x) => (typeof x === 'boolean' ? String(x) : fv(x))).join(', ')}]`
  return fv(v)
}

/** 标量 / 枚举 / 布尔 / 双值数组常值规则：mode=Constant 主显 constant，区间仅在 min!==max 时小字附注；TwoConstants/Random 主显随机区间 */
const scalarView = computed<{ text: string; sub?: string | null } | null>(() => {
  const c = props.track.constants
  if (!c) return null
  const t = props.track
  const lo = c.constantMin ?? c.constant
  const hi = c.constantMax ?? c.constant
  // 数组型：RGBA 走颜色块；其余（长度 2 的范围向量等）按数组文本显示
  if (isArrVal(c.constant) || isArrVal(c.constantMin) || isArrVal(c.constantMax)) {
    if (colorConst.value) return null
    return { text: constText(c.constant ?? c.constantMin ?? c.constantMax) }
  }
  const randomMode = t.mode === 'TwoConstants' || t.mode === 'RandomTwoConstants' || t.kind === 'random'
  if (randomMode) {
    if (lo == null && hi == null) return null
    if (typeof lo === 'number' && typeof hi === 'number') return { text: `随机区间 ${fv(lo)} ~ ${fv(hi)}` }
    return { text: constText(c.constant ?? lo ?? hi) }
  }
  if (c.constant != null) {
    if (typeof c.constant === 'number') {
      const sub =
        c.constantMin != null && c.constantMax != null && Number(c.constantMin) !== Number(c.constantMax)
          ? `区间 ${fv(c.constantMin)} ~ ${fv(c.constantMax)}`
          : null
      const main =
        t.key === 'forceOL.space'
          ? `${fv(c.constant)} (${Number(c.constant) === 1 ? 'World' : 'Local'})`
          : `常值 ${fv(c.constant)}`
      return { text: main, sub }
    }
    return { text: constText(c.constant) }
  }
  if (lo == null && hi == null) return null
  return { text: `${fv(lo)} ~ ${fv(hi)}` }
})

const singleKeys = computed(() => props.track.max?.keys || props.track.min?.keys || [])

const SOURCE_TEXT: Record<CurveTrackSource, string> = {
  api: 'api',
  derived: '派生',
  'export-missing': '导出缺失（api keys 空）'
}
const sourceText = (t: CurveTrack) => SOURCE_TEXT[t.source] || t.source
function sourceClass(t: CurveTrack): string {
  if (t.source === 'derived') return 'src-derived'
  if (t.source === 'export-missing') return 'src-missing'
  return 'src-api'
}
</script>

<style scoped>
.track-block {
  margin: 6px 0 10px;
  border-top: 1px dashed var(--line-soft);
  padding-top: 6px;
}
.tb-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.tb-label {
  font-size: 11px;
  color: #b9c0d4;
  font-weight: 600;
  white-space: normal;
  overflow-wrap: anywhere;
}
.tb {
  font: 11px/1.5 ui-monospace, 'Cascadia Mono', Consolas, monospace;
  color: var(--dim);
  word-break: break-all;
}
.api-line {
  font: 10px/1.4 ui-monospace, 'Cascadia Mono', Consolas, monospace;
  color: var(--dim-2);
  margin: 1px 0 6px;
}
.badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 4px;
  white-space: nowrap;
}
.badge.mode {
  color: var(--dim-2);
  background: var(--line-soft);
}
.badge.src-derived {
  color: var(--dim-2);
  background: var(--line-soft);
}
.badge.src-missing {
  color: #ff7a7a;
  background: rgba(255, 80, 80, 0.12);
}
.badge.src-api {
  color: var(--dim-2);
}
.badge.off {
  color: #ff7a7a;
  background: rgba(255, 80, 80, 0.12);
}
.curve-pair {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}
.table-scroll {
  overflow-x: auto;
  margin: 4px 0;
}
.curve-table {
  width: 100%;
  border-collapse: collapse;
  font: 10.5px/1.5 ui-monospace, 'Cascadia Mono', Consolas, monospace;
  color: var(--dim);
  margin: 4px 0;
}
.curve-table th,
.curve-table td {
  text-align: left;
  padding: 2px 6px;
  border-bottom: 1px solid var(--line-soft);
}
.kf-table th,
.kf-table td,
.grad-table th,
.grad-table td {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.kf-table th:first-child,
.kf-table td:first-child,
.grad-table th:first-child,
.grad-table td:first-child {
  text-align: left;
}
.swatch {
  display: inline-block;
  width: 14px;
  height: 10px;
  border-radius: 2px;
  border: 1px solid var(--line-soft);
}
.missing-note {
  color: #ff6b6b;
}
.tb.sub {
  color: var(--dim-2);
  font-size: 10px;
}
.color-const td:nth-child(2) {
  text-align: center;
}
.dimmed {
  opacity: 0.45;
}
</style>
