// 把 Unity 探针导出的 rich MinMaxCurve / MinMaxGradient 原始轨道（含 minCurve/maxCurve、
// gradient/gradientMin/gradientMax、moduleEnabled）完整翻译成 effects 对象的 `tracks` 数组。
// 只读 api，不改任何渲染用派生字段（sizeCurve / overLife.* / sizeOL.keys / colorOL.grad）。
//
// 契约（下游面板与渲染按此读，字段名冻结）：
// { key, label, module, enabled, api, mode, kind, multiplier,
//   min?, max?, gradient?, gradientMin?, gradientMax?, constants?, source, note? }
//   kind: minmax | gradient | constant | random
//   source: "api" | "derived" | "export-missing"

const CURVE_MODE_NAME = { 0: 'Constant', 1: 'Curve', 2: 'TwoCurves', 3: 'TwoConstants' }
const GRAD_MODE_NAME = { 0: 'Color', 1: 'Gradient', 2: 'TwoColors', 3: 'TwoGradients', 4: 'RandomColor' }

const VEL_CHANNELS = [
  ['x', 'linearX'], ['y', 'linearY'], ['z', 'linearZ'],
  ['orbitalX', 'orbitalX'], ['orbitalY', 'orbitalY'], ['orbitalZ', 'orbitalZ'],
  ['orbitalOffsetX', 'orbitalOffsetX'], ['orbitalOffsetY', 'orbitalOffsetY'], ['orbitalOffsetZ', 'orbitalOffsetZ'],
  ['radial', 'radial'], ['speedModifier', 'speedModifier']
]

// 描述符：key=track 稳定键；api=api 路径；mod=moduleEnabled/modules 开关键；kind=轨道类型
const DESCRIPTORS = [
  // —— Main 模块 ——
  { key: 'lifetime', label: 'Start Lifetime', api: 'lifetime', kind: 'curve' },
  { key: 'startSize', label: 'Start Size', api: 'size', kind: 'curve' },
  { key: 'startSize.x', label: 'Start Size X', api: 'sizeX', kind: 'curve' },
  { key: 'startSize.y', label: 'Start Size Y', api: 'sizeY', kind: 'curve' },
  { key: 'startSize.z', label: 'Start Size Z', api: 'sizeZ', kind: 'curve' },
  { key: 'startRotation', label: 'Start Rotation', api: 'startRotation', kind: 'curve' },
  { key: 'startRotation.x', label: 'Start Rotation X', api: 'startRotationX', kind: 'curve' },
  { key: 'startRotation.y', label: 'Start Rotation Y', api: 'startRotationY', kind: 'curve' },
  { key: 'startRotation.z', label: 'Start Rotation Z', api: 'startRotationZ', kind: 'curve' },
  { key: 'startColor', label: 'Start Color', api: 'startColor', kind: 'gradient' },
  { key: 'startSpeed', label: 'Start Speed', api: 'speed', kind: 'curve' },
  { key: 'gravity', label: 'Gravity Modifier', api: 'gravity', kind: 'scalar' },
  { key: 'gravityCurve', label: 'Gravity Modifier Curve', api: 'gravityCurve', kind: 'curve' },

  // —— Emission 模块 ——
  { key: 'rate', label: 'Emission Rate', api: 'rate', kind: 'scalar', mod: 'emission' },
  { key: 'rateMultiplier', label: 'Rate Multiplier', api: 'rateMultiplier', kind: 'scalar', mod: 'emission' },
  { key: 'rateOverTime', label: 'Rate Over Time', api: 'rateOverTime', kind: 'curve', mod: 'emission' },
  { key: 'rateOverDistance', label: 'Rate Over Distance', api: 'rateOverDistance', kind: 'curve', mod: 'emission' },

  // —— Size over Lifetime ——
  { key: 'sizeOL', label: 'Size over Lifetime', api: 'sizeOL', kind: 'curve', mod: 'sizeOverLifetime' },
  { key: 'sizeOLAxes.x', label: 'SizeOL Axes X', api: 'sizeOLAxes.x', kind: 'curve', mod: 'sizeOverLifetime' },
  { key: 'sizeOLAxes.y', label: 'SizeOL Axes Y', api: 'sizeOLAxes.y', kind: 'curve', mod: 'sizeOverLifetime' },
  { key: 'sizeOLAxes.z', label: 'SizeOL Axes Z', api: 'sizeOLAxes.z', kind: 'curve', mod: 'sizeOverLifetime' },

  // —— Color over Lifetime ——
  { key: 'colorOL', label: 'Color over Lifetime', api: 'colorOL', kind: 'gradient', mod: 'colorOverLifetime' },

  // —— Rotation over Lifetime ——
  { key: 'rotOL', label: 'Rotation over Lifetime Z (legacy)', api: 'rotOL', kind: 'curve', mod: 'rotationOverLifetime' },
  { key: 'rotationOL.x', label: 'RotationOL X', api: 'rotationOL.x', kind: 'curve', mod: 'rotationOverLifetime' },
  { key: 'rotationOL.y', label: 'RotationOL Y', api: 'rotationOL.y', kind: 'curve', mod: 'rotationOverLifetime' },
  { key: 'rotationOL.z', label: 'RotationOL Z', api: 'rotationOL.z', kind: 'curve', mod: 'rotationOverLifetime' },

  // —— Velocity over Lifetime ——
  ...VEL_CHANNELS.map(([ch, label]) => ({
    key: `velocityOL.${ch}`, label: `Velocity OL · ${label}`, api: `velocityOL.${ch}`,
    kind: 'curve', mod: 'velocityOverLifetime'
  })),

  // —— Force over Lifetime ——
  { key: 'forceOL.x', label: 'Force OL · X', api: 'forceOL.x', kind: 'curve', mod: 'forceOverLifetime' },
  { key: 'forceOL.y', label: 'Force OL · Y', api: 'forceOL.y', kind: 'curve', mod: 'forceOverLifetime' },
  { key: 'forceOL.z', label: 'Force OL · Z', api: 'forceOL.z', kind: 'curve', mod: 'forceOverLifetime' },
  { key: 'forceOL.space', label: 'Force OL · Space (0 Local / 1 World)', api: 'forceOL.space', kind: 'scalar', mod: 'forceOverLifetime' },
  { key: 'forceOL.randomized', label: 'Force OL · Randomized Direction', api: 'forceOL.randomized', kind: 'scalar', mod: 'forceOverLifetime' },

  // —— Limit Velocity over Lifetime ——
  { key: 'limitVelocityOL', label: 'Limit Velocity OL · Limit', api: 'limitVelocityOL.limit', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.drag', label: 'Limit Velocity OL · Drag', api: 'limitVelocityOL.drag', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.limitX', label: 'Limit Velocity OL · Limit X', api: 'limitVelocityOL.limitX', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.limitY', label: 'Limit Velocity OL · Limit Y', api: 'limitVelocityOL.limitY', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.limitZ', label: 'Limit Velocity OL · Limit Z', api: 'limitVelocityOL.limitZ', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.dampen', label: 'Limit Velocity OL · Dampen', api: 'limitVelocityOL.dampen', kind: 'scalar', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.separateAxes', label: 'Limit Velocity OL · Separate Axes', api: 'limitVelocityOL.separateAxes', kind: 'scalar', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.multiplyDragByParticleSize', label: 'Limit Velocity OL · Drag × Particle Size', api: 'limitVelocityOL.multiplyDragByParticleSize', kind: 'scalar', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.multiplyDragByParticleVelocity', label: 'Limit Velocity OL · Drag × Particle Velocity', api: 'limitVelocityOL.multiplyDragByParticleVelocity', kind: 'scalar', mod: 'limitVelocityOverLifetime' },

  // —— Trails ——
  { key: 'trails.lifetime', label: 'Trails · Lifetime', api: 'trails.lifetime', kind: 'curve', mod: 'trails' },
  { key: 'trails.widthOverTrail', label: 'Trails · Width over Trail', api: 'trails.widthOverTrail', kind: 'curve', mod: 'trails' },
  { key: 'trails.colorOverTrail', label: 'Trails · Color over Trail', api: 'trails.colorOverTrail', kind: 'gradient', mod: 'trails' },
  { key: 'trails.colorOverLifetime', label: 'Trails · Color over Lifetime', api: 'trails.colorOverLifetime', kind: 'gradient', mod: 'trails' },

  // —— Noise ——
  { key: 'noise.strength', label: 'Noise · Strength', api: 'noise.strength', kind: 'curve', mod: 'noise' },
  { key: 'noise.strengthX', label: 'Noise · Strength X', api: 'noise.strengthX', kind: 'curve', mod: 'noise' },
  { key: 'noise.strengthY', label: 'Noise · Strength Y', api: 'noise.strengthY', kind: 'curve', mod: 'noise' },
  { key: 'noise.strengthZ', label: 'Noise · Strength Z', api: 'noise.strengthZ', kind: 'curve', mod: 'noise' },
  { key: 'noise.frequency', label: 'Noise · Frequency', api: 'noise.frequency', kind: 'scalar', mod: 'noise' },
  { key: 'noise.scrollSpeed', label: 'Noise · Scroll Speed', api: 'noise.scrollSpeed', kind: 'curve', mod: 'noise' },
  { key: 'noise.damping', label: 'Noise · Damping', api: 'noise.damping', kind: 'scalar', mod: 'noise' },
  { key: 'noise.octaveCount', label: 'Noise · Octave Count', api: 'noise.octaveCount', kind: 'scalar', mod: 'noise' },
  { key: 'noise.octaveMultiplier', label: 'Noise · Octave Multiplier', api: 'noise.octaveMultiplier', kind: 'scalar', mod: 'noise' },
  { key: 'noise.octaveScale', label: 'Noise · Octave Scale', api: 'noise.octaveScale', kind: 'scalar', mod: 'noise' },
  { key: 'noise.remap', label: 'Noise · Remap', api: 'noise.remap', kind: 'curve', mod: 'noise' },
  { key: 'noise.positionAmount', label: 'Noise · Position Amount', api: 'noise.positionAmount', kind: 'curve', mod: 'noise' },
  { key: 'noise.rotationAmount', label: 'Noise · Rotation Amount', api: 'noise.rotationAmount', kind: 'curve', mod: 'noise' },
  { key: 'noise.sizeAmount', label: 'Noise · Size Amount', api: 'noise.sizeAmount', kind: 'curve', mod: 'noise' },

  // —— Texture Sheet Animation ——
  { key: 'tas.frameOverTime', label: 'TAS · Frame over Time', api: 'textureSheetAnimation.frameOverTime', kind: 'curve', mod: 'textureSheetAnimation' },
  { key: 'tas.startFrame', label: 'TAS · Start Frame', api: 'textureSheetAnimation.startFrame', kind: 'curve', mod: 'textureSheetAnimation' },
  { key: 'tas.cycleCount', label: 'TAS · Cycle Count', api: 'textureSheetAnimation.cycleCount', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.rowMode', label: 'TAS · Row Mode', api: 'textureSheetAnimation.rowMode', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.rowIndex', label: 'TAS · Row Index', api: 'textureSheetAnimation.rowIndex', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.numTilesX', label: 'TAS · Num Tiles X', api: 'textureSheetAnimation.numTilesX', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.numTilesY', label: 'TAS · Num Tiles Y', api: 'textureSheetAnimation.numTilesY', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.fps', label: 'TAS · FPS', api: 'textureSheetAnimation.fps', kind: 'scalar', mod: 'textureSheetAnimation' },
  { key: 'tas.speedRange', label: 'TAS · Speed Range', api: 'textureSheetAnimation.speedRange', kind: 'scalar', mod: 'textureSheetAnimation' },

  // —— By Speed ——
  { key: 'colorBySpeed', label: 'Color by Speed', api: 'colorBySpeed.color', kind: 'gradient', mod: 'colorBySpeed' },
  { key: 'sizeBySpeed', label: 'Size by Speed', api: 'sizeBySpeed.size', kind: 'curve', mod: 'sizeBySpeed' },
  { key: 'sizeBySpeed.x', label: 'Size by Speed X', api: 'sizeBySpeed.x', kind: 'curve', mod: 'sizeBySpeed' },
  { key: 'sizeBySpeed.y', label: 'Size by Speed Y', api: 'sizeBySpeed.y', kind: 'curve', mod: 'sizeBySpeed' },
  { key: 'sizeBySpeed.z', label: 'Size by Speed Z', api: 'sizeBySpeed.z', kind: 'curve', mod: 'sizeBySpeed' },
  { key: 'rotationBySpeed.x', label: 'Rotation by Speed X', api: 'rotationBySpeed.x', kind: 'curve', mod: 'rotationBySpeed' },
  { key: 'rotationBySpeed.y', label: 'Rotation by Speed Y', api: 'rotationBySpeed.y', kind: 'curve', mod: 'rotationBySpeed' },
  { key: 'rotationBySpeed.z', label: 'Rotation by Speed Z', api: 'rotationBySpeed.z', kind: 'curve', mod: 'rotationBySpeed' },
  { key: 'sizeBySpeed.range', label: 'Size by Speed · Speed Range', api: 'sizeBySpeed.range', kind: 'scalarArr', mod: 'sizeBySpeed' },
  { key: 'colorBySpeed.range', label: 'Color by Speed · Speed Range', api: 'colorBySpeed.range', kind: 'scalarArr', mod: 'colorBySpeed' },
  { key: 'rotationBySpeed.range', label: 'Rotation by Speed · Speed Range', api: 'rotationBySpeed.range', kind: 'scalarArr', mod: 'rotationBySpeed' }
]

function resolvePath(obj, dotted) {
  let v = obj
  for (const p of dotted.split('.')) {
    if (v == null) return undefined
    v = v[p]
  }
  return v
}

// rich AnimationCurve → 契约 min/max 轨；legacy keys [t,v,inT,outT] 包成同构
function normAnimCurve(c, legacyKeys) {
  if (c && Array.isArray(c.keys)) {
    return {
      length: Number.isFinite(c.length) ? c.length : c.keys.length,
      preWrap: Number.isFinite(c.preWrap) ? c.preWrap : 8,
      postWrap: Number.isFinite(c.postWrap) ? c.postWrap : 8,
      keys: c.keys.map((k) => ({
        t: Number(k.t) || 0,
        v: Number(k.v) || 0,
        inT: Number(k.inT) || 0,
        outT: Number(k.outT) || 0,
        inW: Number(k.inW ?? 0.333333),
        outW: Number(k.outW ?? 0.333333),
        weightedMode: Number(k.weightedMode ?? 0)
      }))
    }
  }
  if (Array.isArray(legacyKeys) && legacyKeys.length) {
    return {
      length: legacyKeys.length,
      preWrap: 8,
      postWrap: 8,
      keys: legacyKeys.map((k) => ({
        t: Number(k[0]) || 0,
        v: Number(k[1]) || 0,
        inT: Number(k[2]) || 0,
        outT: Number(k[3]) || 0,
        inW: 0.333333,
        outW: 0.333333,
        weightedMode: 0
      }))
    }
  }
  return null
}

// rich Gradient {colorKeys,alphaKeys,mode,colorSpace} → 契约 gradient；
// legacy grad {c:[r,g,b,t], a:[alpha,t]} 同构转换（顺序按探针旧轨口径，note 标注）
function normGradient(g) {
  if (!g) return null
  if (Array.isArray(g.colorKeys)) {
    return {
      colorKeys: g.colorKeys.map((k) => ({
        t: Number(k.t) || 0, r: Number(k.r) || 0, g: Number(k.g) || 0,
        b: Number(k.b) || 0, a: Number(k.a) ?? 1
      })),
      alphaKeys: (Array.isArray(g.alphaKeys) ? g.alphaKeys : []).map((k) => ({
        t: Number(k.t) || 0, a: Number(k.a) ?? 1
      })),
      mode: g.mode || 'Blend',
      colorSpace: g.colorSpace || 'Uninitialized'
    }
  }
  if (Array.isArray(g.c) || Array.isArray(g.a)) {
    const cLen = Array.isArray(g.c) ? g.c.length : 0
    return {
      colorKeys: (g.c || []).map((k, i) => ({
        t: Number(k[3] ?? (cLen > 1 ? i / (cLen - 1) : 0)) || 0,
        r: Number(k[0]) || 0, g: Number(k[1]) || 0, b: Number(k[2]) || 0, a: 1
      })),
      alphaKeys: (g.a || []).map((k) => ({ t: Number(k[1]) || 0, a: Number(k[0]) ?? 1 })),
      mode: 'Blend',
      colorSpace: 'Uninitialized'
    }
  }
  return null
}

function enabledOf(s, modKey, nested) {
  if (modKey) {
    if (s.moduleEnabled && modKey in s.moduleEnabled) return !!s.moduleEnabled[modKey]
    if (s.modules && modKey in s.modules) return !!s.modules[modKey]
  }
  if (nested && typeof nested === 'object' && 'enabled' in nested) return !!nested.enabled
  return undefined
}

function absentTrack(d, enabled, sysRich, reason) {
  const kind = d.kind === 'gradient' ? 'gradient' : (d.kind === 'scalar' || d.kind === 'scalarArr') ? 'constant' : 'minmax'
  return {
    key: d.key,
    label: d.label,
    module: d.mod || null,
    enabled: enabled ?? null,
    api: d.api,
    mode: null,
    kind,
    multiplier: 1,
    ...(d.kind === 'gradient'
      ? {}
      : { constants: { constant: null, constantMin: null, constantMax: null } }),
    source: 'export-missing',
    note: reason || (sysRich ? 'api 字段缺失' : 'legacy dump 未导出该模块')
  }
}

function buildCurveTrack(d, raw, enabled, sysRich) {
  if (raw == null || typeof raw !== 'object') {
    return absentTrack(d, enabled, sysRich)
  }
  const mode = Number.isFinite(raw.mode) ? raw.mode : null
  const modeName = raw.modeName || CURVE_MODE_NAME[mode] || 'Constant'
  const rawMultiplier = Number(raw.curveMultiplier ?? raw.mult ?? 1)
  const multiplier = Number.isFinite(rawMultiplier) ? rawMultiplier : 1
  const min = normAnimCurve(raw.minCurve)
  const max = normAnimCurve(raw.maxCurve, Array.isArray(raw.keys) ? raw.keys : null)

  const track = {
    key: d.key,
    label: d.label,
    module: d.mod || null,
    enabled: enabled ?? null,
    api: d.api,
    mode: modeName,
    multiplier
  }

  if (mode === 1 || mode === 2) {
    const minLen = min ? min.keys.length : 0
    const maxLen = max ? max.keys.length : 0
    track.kind = 'minmax'
    track.min = min
    track.max = max
    if (minLen < 2 && maxLen < 2) {
      track.source = 'export-missing'
      track.note = `api keys.length min=${minLen} max=${maxLen}（曲线轨空或单关键帧）`
    } else {
      track.source = 'api'
      if (!min || !max) {
        track.note = `api 仅导出单侧轨（min=${minLen} max=${maxLen}，legacy dump 缺另一侧）`
      }
    }
  } else {
    track.kind = mode === 3 ? 'random' : 'constant'
    // legacy 旧 dump 只有 min/max，无 constant/constantMin/constantMax，回退 min/max
    const num = (v) => (Number.isFinite(v) ? v : null)
    track.constants = {
      constant: num(raw.constant ?? raw.max),
      constantMin: num(raw.constantMin ?? raw.min),
      constantMax: num(raw.constantMax ?? raw.max)
    }
    track.source = 'api'
    if (track.constants.constant == null && track.constants.constantMin == null && track.constants.constantMax == null) {
      track.note = 'api 未导出常数轨值（legacy dump 缺 min/max）'
    } else if (
      Number.isFinite(track.constants.constantMin) && Number.isFinite(track.constants.constantMax) &&
      track.constants.constantMin > track.constants.constantMax
    ) {
      // Unity MinMaxCurve 不强制 min≤max；探针直拷 constantMin/constantMax，转换器未交换顺序。
      track.note = 'Unity 原值 min>max（探针直拷，转换器未交换）'
    }
  }
  return track
}

function buildGradientTrack(d, raw, enabled, sysRich) {
  if (raw == null || typeof raw !== 'object') {
    return absentTrack(d, enabled, sysRich)
  }
  const mode = Number.isFinite(raw.mode) ? raw.mode : null
  const modeName = raw.modeName || GRAD_MODE_NAME[mode] || 'Color'
  const track = {
    key: d.key,
    label: d.label,
    module: d.mod || null,
    enabled: enabled ?? null,
    api: d.api,
    mode: modeName,
    multiplier: 1
  }

  if (mode === 1 || mode === 3) {
    const gradient = normGradient(raw.gradient || raw.grad)
    track.kind = 'gradient'
    track.gradient = gradient
    if (mode === 3) {
      track.gradientMin = normGradient(raw.gradientMin)
      track.gradientMax = normGradient(raw.gradientMax)
    }
    if (!gradient) {
      track.source = 'export-missing'
      track.note = 'api 渐变轨为空'
    } else {
      track.source = 'api'
    }
  } else {
    track.kind = mode === 2 || mode === 4 ? 'random' : 'constant'
    // legacy 旧 dump 只有 min/max 颜色数组，回退 min/max
    track.constants = {
      constant: raw.colorMax ?? raw.max ?? null,
      constantMin: raw.colorMin ?? raw.min ?? null,
      constantMax: raw.colorMax ?? raw.max ?? null
    }
    track.source = 'api'
  }
  return track
}

function buildScalarTrack(d, raw, enabled, sysRich) {
  if (raw == null || typeof raw === 'undefined') {
    return absentTrack(d, enabled, sysRich)
  }
  return {
    key: d.key,
    label: d.label,
    module: d.mod || null,
    enabled: enabled ?? null,
    api: d.api,
    mode: 'Constant',
    kind: 'constant',
    multiplier: 1,
    constants: { constant: raw, constantMin: null, constantMax: null },
    source: 'api'
  }
}

// 二元数组轨（BySpeed speedRange [min,max]）；非数组回退缺值轨。
function buildScalarArrTrack(d, raw, enabled, sysRich) {
  if (!Array.isArray(raw) || raw.length < 2) {
    return absentTrack(d, enabled, sysRich)
  }
  return {
    key: d.key,
    label: d.label,
    module: d.mod || null,
    enabled: enabled ?? null,
    api: d.api,
    mode: 'Constant',
    kind: 'constant',
    multiplier: 1,
    constants: { constant: [Number(raw[0]) || 0, Number(raw[1]) || 0], constantMin: null, constantMax: null },
    source: 'api'
  }
}

/**
 * 为单个 api system 生成 tracks 数组。legacy 旧 dump（无 moduleEnabled、无 forceOL）
 * 嵌套模块缺失时不崩，对应条目标 source:"export-missing"。
 */
export function buildTracks(system) {
  if (!system || typeof system !== 'object') return []
  const sysRich = !!(system.moduleEnabled || system.forceOL !== undefined)
  const tracks = []
  for (const d of DESCRIPTORS) {
    const raw = resolvePath(system, d.api)
    const parentApi = d.api.split('.').slice(0, -1).join('.')
    const nested = parentApi ? resolvePath(system, parentApi) : undefined
    const enabled = enabledOf(system, d.mod, nested)
    let track
    if (d.kind === 'gradient') track = buildGradientTrack(d, raw, enabled, sysRich)
    else if (d.kind === 'scalar') track = buildScalarTrack(d, raw, enabled, sysRich)
    else if (d.kind === 'scalarArr') track = buildScalarArrTrack(d, raw, enabled, sysRich)
    else track = buildCurveTrack(d, raw, enabled, sysRich)
    tracks.push(track)
  }
  return tracks
}

export { DESCRIPTORS }
