<template>
  <section class="timeline panel">
    <div class="tl-bar">
      <button class="play" @click="A.togglePlay()" :title="S.playing ? '暂停 (空格)' : '播放 (空格)'">
        {{ S.playing ? '❚❚' : '▶' }}
      </button>
      <div class="clock">
        <span class="cur">{{ S.time.toFixed(2) }}</span>
        <span class="tot">/ {{ S.doc.duration.toFixed(2) }} s</span>
      </div>
      <button class="icon" title="回到起点" @click="A.setTime(0)">⟲</button>
      <div class="seg">
        <button :class="{ on: S.doc.loop }" @click="toggleLoop">循环</button>
        <button :class="{ on: S.autoKey }" @click="S.autoKey = !S.autoKey">自动 K</button>
      </div>
      <div class="spacer"></div>
      <div class="cmp" v-if="S.keySel.length === 2">
        <span class="cmp-l">{{ S.keySel[0].t.toFixed(2) }}s</span>
        <span class="cmp-m">⇄ 对比</span>
        <span class="cmp-l">{{ S.keySel[1].t.toFixed(2) }}s</span>
      </div>
      <span class="hint tl-hint" v-if="S.keySel.length !== 2">拖 ◆ 改时间 · 双击 ◆ 删除 · Shift 点两帧对比 · 蓝点＝Unity 关键帧（寿命进度）</span>
      <button class="primary mini" :disabled="!S.selectedId" @click="addAllKeys">＋ 关键帧</button>
    </div>

    <div class="tl-main">
      <div class="tl-labels">
        <div class="lbl-head">轨道</div>
        <div
          class="lbl"
          v-for="r in rows"
          :key="r.key"
          :class="{ sel: r.targetId === S.selectedId, ph: r.placeholder, ro: r.readOnly }"
          @click="S.selectedId = r.targetId"
        >
          <span class="nm">{{ r.objName }}</span>
          <span class="pr">{{ r.propName }}</span>
          <button v-if="!r.placeholder && !r.readOnly" class="del" title="删除轨道" @click.stop="removeTrack(r.id)">×</button>
        </div>
        <div class="lbl empty" v-if="!rows.length">场景里还没有可打关键帧的对象</div>
      </div>

      <div class="tl-area" ref="area" @pointerdown="onAreaDown">
        <div class="ruler">
          <div class="tick" v-for="tk in ticks" :key="tk.t" :style="{ left: tk.pct + '%' }">
            <span class="tl-label">{{ tk.label }}</span>
          </div>
        </div>

        <div
          class="lane"
          v-for="r in rows"
          :key="r.key"
          :class="{ sel: r.targetId === S.selectedId, ph: r.placeholder, ro: r.readOnly }"
        >
          <div
            v-for="(k, i) in r.keys"
            :key="i"
            class="key"
            :class="{ drag: dragKey === r.id + ':' + i, sel: S.keySel.includes(k), cmp: S.keySel.length === 2 && S.keySel.includes(k) }"
            :style="{ left: Math.min(99.2, (k.t / S.doc.duration) * 100) + '%' }"
            :title="k.t.toFixed(2) + 's（Shift 点击可对比相邻两帧）'"
            @pointerdown.stop="startKeyDrag(r.id, i, $event, k)"
            @dblclick.stop="A.removeKey(r.id, i)"
          ></div>
          <div
            v-for="(lt, i) in r.ltKeys"
            :key="'lt' + i"
            class="ltkey"
            :style="{ left: Math.min(99.2, lt * 100) + '%' }"
            :title="'Unity 关键帧：寿命进度 ' + (lt * 100).toFixed(0) + '%'"
          ></div>
        </div>

        <div class="playhead" :style="{ left: (S.time / S.doc.duration) * 100 + '%' }"></div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { S, A, pushHistory } from '../core/store'
import { unityModuleRows } from '../core/unityLabels'
import type { Keyframe, TrackProperty } from '../core/types'

const area = ref<HTMLDivElement>()
const dragKey = ref('')

const PROP: Record<TrackProperty, string> = {
  position: '位置',
  rotation: '旋转',
  scale: '缩放',
  opacity: '透明度',
  radius: '范围',
  clusters: '簇',
  size: '尺寸'
}

const rows = computed(() => {
  const order = S.doc.objects.map((o) => o.id)
  const out: Array<{
    key: string
    id: string
    targetId: string
    objName: string
    propName: string
    keys: Keyframe[]
    /** Unity 曲线关键帧：粒子寿命进度 0..1（只读刻度，不是文档时间） */
    ltKeys: number[]
    placeholder: boolean
    readOnly: boolean
  }> = []
  // 先按「对象」排一遍：有可编辑轨道就逐条列出；Unity 特效没有顶层 doc.tracks，
  // 改列该层**真实有关键帧的 Unity 曲线**（只读，刻度按寿命进度）；连曲线都是常量时
  // 才给一行「常量层」，不再出现「无关键帧」这种与 Unity 事实相悖的文案。
  for (const oid of order) {
    const obj = S.doc.objects.find((o) => o.id === oid)
    const objName = obj?.name || '（已删除）'
    const tracks = S.doc.tracks.filter((t) => t.targetId === oid && t.keys.length)
    if (tracks.length) {
      for (const t of tracks) {
        out.push({
          key: t.id,
          id: t.id,
          targetId: t.targetId,
          objName,
          propName: PROP[t.property],
          keys: t.keys,
          ltKeys: [],
          placeholder: false,
          readOnly: false
        })
      }
      continue
    }
    const unityRows = obj && obj.kind === 'particles' ? unityModuleRows(obj) : []
    if (unityRows.length) {
      for (const ur of unityRows) {
        out.push({
          key: oid + ':u:' + ur.module,
          id: '',
          targetId: oid,
          objName,
          propName: ur.label,
          keys: [],
          ltKeys: ur.ticks,
          placeholder: false,
          readOnly: true
        })
      }
      continue
    }
    out.push({
      key: oid + ':ph',
      id: '',
      targetId: oid,
      objName,
      propName:
        obj && obj.kind === 'particles'
          ? obj.visible
            ? '常量层（Unity 未写关键帧）'
            : '容器层（Unity 不渲染）'
          : '—',
      keys: [],
      ltKeys: [],
      placeholder: true,
      readOnly: false
    })
  }
  return out
})

const ticks = computed(() => {
  const d = S.doc.duration
  const step = d <= 1 ? 0.1 : d <= 2.5 ? 0.25 : d <= 6 ? 0.5 : 1
  const out: Array<{ t: number; pct: number; label: string }> = []
  const count = Math.floor(d / step)
  for (let i = 0; i <= count; i++) {
    const t = i * step
    out.push({ t, pct: (t / d) * 100, label: step < 1 ? t.toFixed(1) : t.toFixed(0) })
  }
  return out
})

function timeFromEvent(e: PointerEvent | MouseEvent) {
  const rect = area.value!.getBoundingClientRect()
  const x = Math.min(rect.width, Math.max(0, e.clientX - rect.left))
  return (x / rect.width) * S.doc.duration
}

function onAreaDown(e: PointerEvent) {
  if ((e.target as HTMLElement).classList.contains('key')) return
  S.playing = false
  A.clearKeySel()
  A.setTime(timeFromEvent(e))
  const move = (ev: PointerEvent) => {
    A.setTime(timeFromEvent(ev))
  }
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

function startKeyDrag(trackId: string, index: number, e: PointerEvent, key: Keyframe) {
  e.preventDefault()
  const tr = S.doc.tracks.find((t) => t.id === trackId)
  if (!tr) return
  A.selectKey(trackId, key, e.shiftKey)
  pushHistory()
  dragKey.value = trackId + ':' + index
  S.playing = false
  A.setTime(tr.keys[index].t)
  const move = (ev: PointerEvent) => {
    const t = Math.max(0, Math.min(S.doc.duration, timeFromEvent(ev)))
    A.moveKey(trackId, index, Number(t.toFixed(3)))
    A.setTime(t)
  }
  const up = () => {
    dragKey.value = ''
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

function addAllKeys() {
  if (!S.selectedId) return
  pushHistory()
  A.addKeyframe('position')
  A.addKeyframe('rotation')
  A.addKeyframe('scale')
  const obj = A.selected
  if (obj && obj.kind === 'particles') {
    A.addKeyframe('radius')
    A.addKeyframe('clusters')
    A.addKeyframe('size')
  }
}

function removeTrack(id: string) {
  pushHistory()
  S.doc.tracks = S.doc.tracks.filter((t) => t.id !== id)
  S.version++
}

function toggleLoop() {
  pushHistory()
  S.doc.loop = !S.doc.loop
}
</script>

<style scoped>
.timeline {
  border-top: 1px solid var(--line);
  background: #0d0f17;
}
.tl-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-bottom: 1px solid var(--line-soft);
  flex: none;
}
.play {
  width: 32px;
  height: 26px;
  display: grid;
  place-items: center;
  font-size: 11px;
  background: var(--accent-soft);
  border-color: rgba(255, 138, 61, 0.35);
  color: var(--accent);
  padding: 0;
}
.clock {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-variant-numeric: tabular-nums;
  padding: 0 4px;
}
.clock .cur {
  color: #f0f3fb;
  font-size: 13px;
  font-weight: 600;
}
.clock .tot {
  color: var(--dim-2);
  font-size: 10.5px;
}
.spacer {
  flex: 1;
}
.tl-hint {
  white-space: nowrap;
}
.mini {
  padding: 4px 9px;
  font-size: 11px;
}
.tl-main {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 216px minmax(0, 1fr);
  overflow: hidden;
}
.tl-labels {
  border-right: 1px solid var(--line-soft);
  overflow-y: auto;
  background: #0b0d14;
}
.lbl-head {
  height: 22px;
  display: flex;
  align-items: center;
  padding: 0 10px;
  color: var(--dim-2);
  font-size: 10px;
  letter-spacing: 0.08em;
  border-bottom: 1px solid var(--line-soft);
}
.lbl {
  height: 24px;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 8px 0 10px;
  border-bottom: 1px solid #12151f;
  cursor: pointer;
}
.lbl.sel {
  background: rgba(255, 138, 61, 0.07);
}
.lbl .nm {
  font-size: 11px;
  color: #c4ccdf;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 116px;
}
.lbl .pr {
  font-size: 10px;
  color: var(--dim-2);
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lbl .del {
  background: transparent;
  border: none;
  color: #4b5468;
  padding: 0 4px;
  font-size: 12px;
  visibility: hidden;
}
.lbl:hover .del {
  visibility: visible;
}
.lbl .del:hover {
  color: var(--red);
  background: transparent;
}
.lbl.empty {
  color: var(--dim-2);
  font-size: 11px;
  cursor: default;
  padding-left: 12px;
}
/* 占位行（该对象还没有关键帧）：整行压暗，但仍然可点选对象、补关键帧 */
.lbl.ph .nm {
  color: #6c7590;
}
.lbl.ph .pr {
  color: #3f4657;
  font-style: italic;
}
.tl-area {
  position: relative;
  overflow: hidden;
  background:
    repeating-linear-gradient(90deg, transparent 0, transparent 49px, #10131c 49px, #10131c 50px),
    #0a0c12;
  touch-action: none;
}
.ruler {
  height: 22px;
  border-bottom: 1px solid var(--line-soft);
  position: relative;
  cursor: pointer;
}
.tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: #1d2231;
}
.tl-label {
  position: absolute;
  left: 3px;
  top: 3px;
  font-size: 9.5px;
  color: #525b70;
  font-variant-numeric: tabular-nums;
}
.lane {
  height: 24px;
  border-bottom: 1px solid #12151f;
  position: relative;
}
.lane.sel {
  background: rgba(255, 138, 61, 0.04);
}
/* 占位轨道的泳道：给一条虚线基准线，提示「这里可以放关键帧」 */
.lane.ph {
  background-image: linear-gradient(90deg, rgba(120, 132, 160, 0.16) 0 4px, transparent 4px 8px);
  background-size: 8px 100%;
  opacity: 0.55;
}
/* Unity 曲线轨（只读）：泳道给一条淡底纹，关键帧刻度用方形小点 */
.lane.ro {
  background-image: linear-gradient(180deg, rgba(90, 120, 200, 0.06) 0, rgba(90, 120, 200, 0.06) 100%);
}
.ltkey {
  position: absolute;
  top: 50%;
  width: 3px;
  height: 13px;
  margin-left: -1.5px;
  margin-top: -6.5px;
  background: #6f9de0;
  border-radius: 1px;
}
.lbl.ro .nm {
  color: #9aa6c4;
}
.lbl.ro .pr {
  color: #6f8ac0;
}
.key {
  position: absolute;
  top: 50%;
  width: 9px;
  height: 9px;
  margin-left: -4.5px;
  margin-top: -4.5px;
  transform: rotate(45deg);
  background: var(--accent);
  border-radius: 2px;
  box-shadow: 0 0 6px rgba(255, 138, 61, 0.55);  cursor: grab;
}
.key:hover,
.key.drag {
  background: #ffd2a8;
  box-shadow: 0 0 10px rgba(255, 170, 90, 0.9);
}
.key.sel {
  background: var(--cyan);
  box-shadow: 0 0 0 1px rgba(94, 200, 255, 0.55), 0 0 12px rgba(94, 200, 255, 0.85);
}
.key.sel.cmp {
  background: #c9f0ff;
  box-shadow: 0 0 0 1px rgba(94, 200, 255, 0.9), 0 0 16px rgba(94, 200, 255, 1);
}
.cmp {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 5px;
  border: 1px solid rgba(94, 200, 255, 0.35);
  background: rgba(94, 200, 255, 0.08);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}
.cmp .cmp-l {
  color: #bfe8ff;
}
.cmp .cmp-m {
  color: var(--cyan);
  font-size: 10px;
}
.playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--cyan);
  box-shadow: 0 0 10px rgba(94, 200, 255, 0.6);
  pointer-events: none;
}
.playhead::before {
  content: '';
  position: absolute;
  top: 0;
  left: -3px;
  width: 7px;
  height: 7px;
  background: var(--cyan);
  clip-path: polygon(0 0, 100% 0, 50% 100%);
}
</style>
