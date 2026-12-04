// 全库「曲线关键帧轨道」量化审计（只读，不写 effects、不改 src、不 commit）。
//
// 数据源：public/unity-presets/unity-api/*.json（{prefab,id,systems:[...]}）
// 存量为双 schema 混库：
//   legacy 旧 build：扁平键，MinMaxCurve 只落 mode/min/max（部分带 legacy keys）；
//   rich   新 build：Range/ModuleCurve/VelCurve 追加 RichCurve(minCurve/maxCurve)，
//                    MinMaxGrad 追加 RichGradient(gradient/gradientMin/gradientMax)，
//                    并反射 forceOL/limitVelocityOL/trails/textureSheetAnimation/noise/rateOverTime/rateOverDistance 等嵌套模块。
// 产出：
//   docs/unity-probe/curve-audit.json  机器可读全量统计 + 问题明细
//   docs/unity-probe/curve-audit.md    人读表格 + 三张缺口清单
//
// 用法：node tools/unity-curve-audit.mjs [--dry]
//
// 口径：mode 0 Constant / 1 Curve / 2 TwoCurves / 3 TwoConstants / 4 RandomColor
//   legacy keys 四元组 [t,value,inTangent,outTangent]；rich minCurve/maxCurve.keys 为 {t,v,inT,outT,...}
//   渐变 legacy c=[r,g,b,t] / a=[alpha,t]；rich colorKeys/alphaKeys 为 {t,r,g,b,a} / {t,a}
//   真缺口 = mode 1/2 且所有曲线轨（legacy keys / minCurve / maxCurve）均为空，且模块未被标记关闭。

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const API_DIR = path.join(ROOT, 'public', 'unity-presets', 'unity-api')
const FX_DIR = path.join(ROOT, 'public', 'unity-presets', 'effects')
const OUT_JSON = path.join(ROOT, 'docs', 'unity-probe', 'curve-audit.json')
const OUT_MD = path.join(ROOT, 'docs', 'unity-probe', 'curve-audit.md')
const DRY = process.argv.includes('--dry')

// module 标志位在 moduleEnabled(rich) / modules(legacy) 中的键名
const MOD_FLAG = {
  emission: 'emission', shape: 'shape',
  colorOverLifetime: 'colorOverLifetime', sizeOverLifetime: 'sizeOverLifetime',
  rotationOverLifetime: 'rotationOverLifetime', velocityOverLifetime: 'velocityOverLifetime',
  forceOverLifetime: 'forceOverLifetime', limitVelocityOverLifetime: 'limitVelocityOverLifetime',
  trails: 'trails', textureSheetAnimation: 'textureSheetAnimation', noise: 'noise'
}

const VEL = [
  ['x', 'linearX'], ['y', 'linearY'], ['z', 'linearZ'],
  ['orbitalX', 'orbitalX'], ['orbitalY', 'orbitalY'], ['orbitalZ', 'orbitalZ'],
  ['orbitalOffsetX', 'orbitalOffsetX'], ['orbitalOffsetY', 'orbitalOffsetY'], ['orbitalOffsetZ', 'orbitalOffsetZ'],
  ['radial', 'radial'], ['speedModifier', 'speedModifier']
]

// kind: curve | minmax | grad-c | grad-a | minmax-gradient | scalar | module-object | burst
const FIELDS = [
  // —— 任务清单主表 ——
  { key: 'sizeOL', label: 'Size over Lifetime · size', api: 'sizeOL', kind: 'curve', mod: 'sizeOverLifetime' },
  { key: 'colorOL.c', label: 'Color over Lifetime · 色键 c', api: 'colorOL.grad.c', parentApi: 'colorOL', kind: 'grad-c', mod: 'colorOverLifetime' },
  { key: 'colorOL.a', label: 'Color over Lifetime · 透明度键 a', api: 'colorOL.grad.a', parentApi: 'colorOL', kind: 'grad-a', mod: 'colorOverLifetime' },
  { key: 'rotOL', label: 'Rotation over Lifetime · z（旧轨）', api: 'rotOL', kind: 'curve', mod: 'rotationOverLifetime' },
  ...VEL.map(([ch, label]) => ({
    key: `velocityOL.${ch}`, label: `Velocity over Lifetime · ${label}`, api: `velocityOL.${ch}`,
    kind: 'curve', mod: 'velocityOverLifetime'
  })),
  { key: 'forceOL.x', label: 'Force over Lifetime · x', api: 'forceOL.x', kind: 'curve', mod: 'forceOverLifetime' },
  { key: 'forceOL.y', label: 'Force over Lifetime · y', api: 'forceOL.y', kind: 'curve', mod: 'forceOverLifetime' },
  { key: 'forceOL.z', label: 'Force over Lifetime · z', api: 'forceOL.z', kind: 'curve', mod: 'forceOverLifetime' },
  { key: 'rateOverTime', label: 'Emission · rateOverTime 曲线', api: 'rateOverTime', kind: 'curve', mod: 'emission' },
  { key: 'rateOverDistance', label: 'Emission · rateOverDistance 曲线', api: 'rateOverDistance', kind: 'curve', mod: 'emission' },
  { key: 'rate', label: 'Emission · rate（constant 标量）', api: 'rate', kind: 'scalar', mod: 'emission' },
  { key: 'rateMultiplier', label: 'Emission · rateOverTimeMultiplier', api: 'rateMultiplier', kind: 'scalar', mod: 'emission' },
  { key: 'lifetime', label: 'Main · startLifetime', api: 'lifetime', kind: 'minmax' },
  { key: 'size', label: 'Main · startSize', api: 'size', kind: 'minmax' },
  { key: 'sizeX', label: 'Main · startSizeX', api: 'sizeX', kind: 'minmax' },
  { key: 'sizeY', label: 'Main · startSizeY', api: 'sizeY', kind: 'minmax' },
  { key: 'sizeZ', label: 'Main · startSizeZ', api: 'sizeZ', kind: 'minmax' },
  { key: 'startRotation', label: 'Main · startRotation', api: 'startRotation', kind: 'minmax' },
  { key: 'startColor', label: 'Main · startColor', api: 'startColor', kind: 'minmax-gradient' },
  { key: 'startSpeed', label: 'Main · startSpeed（api 键名 speed）', api: 'speed', kind: 'minmax' },
  { key: 'gravity', label: 'Main · gravityModifier（constant 标量）', api: 'gravity', kind: 'scalar' },
  { key: 'noise', label: 'Noise 模块（对象）', api: 'noise', kind: 'module-object', mod: 'noise' },
  { key: 'textureSheetAnimation.frameOverTime', label: 'Texture Sheet Animation · frameOverTime', api: 'textureSheetAnimation.frameOverTime', kind: 'curve', mod: 'textureSheetAnimation' },
  { key: 'trails', label: 'Trails 模块（对象）', api: 'trails', kind: 'module-object', mod: 'trails' },
  { key: 'limitVelocityOL.limit', label: 'Limit Velocity OL · limit', api: 'limitVelocityOL.limit', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'bursts', label: 'Emission · bursts', api: 'bursts', kind: 'burst', mod: 'emission' },

  // —— rich schema 额外轨道（次级表）——
  { key: 'gravityCurve', label: 'Main · gravityModifier 曲线', api: 'gravityCurve', kind: 'minmax' },
  { key: 'limitVelocityOL.drag', label: 'Limit Velocity OL · drag', api: 'limitVelocityOL.drag', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.limitX', label: 'Limit Velocity OL · limitX', api: 'limitVelocityOL.limitX', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.limitY', label: 'Limit Velocity OL · limitY', api: 'limitVelocityOL.limitY', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'limitVelocityOL.limitZ', label: 'Limit Velocity OL · limitZ', api: 'limitVelocityOL.limitZ', kind: 'curve', mod: 'limitVelocityOverLifetime' },
  { key: 'trails.lifetime', label: 'Trails · lifetime', api: 'trails.lifetime', kind: 'curve', mod: 'trails' },
  { key: 'trails.widthOverTrail', label: 'Trails · widthOverTrail', api: 'trails.widthOverTrail', kind: 'curve', mod: 'trails' },
  { key: 'trails.colorOverTrail', label: 'Trails · colorOverTrail（渐变）', api: 'trails.colorOverTrail', kind: 'minmax-gradient', mod: 'trails' },
  { key: 'trails.colorOverLifetime', label: 'Trails · colorOverLifetime（渐变）', api: 'trails.colorOverLifetime', kind: 'minmax-gradient', mod: 'trails' },
  { key: 'noise.strength', label: 'Noise · strength', api: 'noise.strength', kind: 'curve', mod: 'noise' },
  { key: 'noise.strengthX', label: 'Noise · strengthX', api: 'noise.strengthX', kind: 'curve', mod: 'noise' },
  { key: 'noise.strengthY', label: 'Noise · strengthY', api: 'noise.strengthY', kind: 'curve', mod: 'noise' },
  { key: 'noise.strengthZ', label: 'Noise · strengthZ', api: 'noise.strengthZ', kind: 'curve', mod: 'noise' },
  { key: 'noise.scrollSpeed', label: 'Noise · scrollSpeed', api: 'noise.scrollSpeed', kind: 'curve', mod: 'noise' },
  { key: 'noise.remap', label: 'Noise · remap', api: 'noise.remap', kind: 'curve', mod: 'noise' },
  { key: 'noise.positionAmount', label: 'Noise · positionAmount', api: 'noise.positionAmount', kind: 'curve', mod: 'noise' },
  { key: 'noise.rotationAmount', label: 'Noise · rotationAmount', api: 'noise.rotationAmount', kind: 'curve', mod: 'noise' },
  { key: 'noise.sizeAmount', label: 'Noise · sizeAmount', api: 'noise.sizeAmount', kind: 'curve', mod: 'noise' },
  { key: 'rotationBySpeed.x', label: 'Rotation by Speed · x', api: 'rotationBySpeed.x', kind: 'curve' },
  { key: 'rotationBySpeed.y', label: 'Rotation by Speed · y', api: 'rotationBySpeed.y', kind: 'curve' },
  { key: 'rotationBySpeed.z', label: 'Rotation by Speed · z', api: 'rotationBySpeed.z', kind: 'curve' },
  { key: 'sizeBySpeed.size', label: 'Size by Speed · size', api: 'sizeBySpeed.size', kind: 'curve' },
  { key: 'sizeBySpeed.x', label: 'Size by Speed · x', api: 'sizeBySpeed.x', kind: 'curve' },
  { key: 'sizeBySpeed.y', label: 'Size by Speed · y', api: 'sizeBySpeed.y', kind: 'curve' },
  { key: 'sizeBySpeed.z', label: 'Size by Speed · z', api: 'sizeBySpeed.z', kind: 'curve' },
  { key: 'colorBySpeed.color', label: 'Color by Speed · color（渐变）', api: 'colorBySpeed.color', kind: 'minmax-gradient' },
  { key: 'rotationOL.x', label: 'RotationOL · x（三轴）', api: 'rotationOL.x', kind: 'curve', mod: 'rotationOverLifetime' },
  { key: 'rotationOL.y', label: 'RotationOL · y（三轴）', api: 'rotationOL.y', kind: 'curve', mod: 'rotationOverLifetime' },
  { key: 'rotationOL.z', label: 'RotationOL · z（三轴）', api: 'rotationOL.z', kind: 'curve', mod: 'rotationOverLifetime' },
  { key: 'sizeOLAxes.x', label: 'SizeOL Axes · x', api: 'sizeOLAxes.x', kind: 'curve' },
  { key: 'sizeOLAxes.y', label: 'SizeOL Axes · y', api: 'sizeOLAxes.y', kind: 'curve' },
  { key: 'sizeOLAxes.z', label: 'SizeOL Axes · z', api: 'sizeOLAxes.z', kind: 'curve' },
  { key: 'textureSheetAnimation.startFrame', label: 'Texture Sheet Animation · startFrame', api: 'textureSheetAnimation.startFrame', kind: 'curve', mod: 'textureSheetAnimation' }
]

const CURVE_MODES = new Set([1, 2])

function resolvePath(obj, dotted) {
  let v = obj
  for (const p of dotted.split('.')) {
    if (v == null) return undefined
    v = v[p]
  }
  return v
}

function median(arr) {
  if (!arr.length) return null
  const s = [...arr].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : +((s[mid - 1] + s[mid]) / 2).toFixed(4)
}

// MinMaxCurve 提取：legacy keys + rich minCurve/maxCurve
function curveOf(v) {
  if (v == null || typeof v !== 'object') return null
  const mode = Number.isFinite(v.mode) ? v.mode : null
  const legacy = Array.isArray(v.keys) ? v.keys : null
  const minC = v.minCurve && Array.isArray(v.minCurve.keys) ? v.minCurve.keys : null
  const maxC = v.maxCurve && Array.isArray(v.maxCurve.keys) ? v.maxCurve.keys : null
  const lens = [legacy?.length ?? 0, minC?.length ?? 0, maxC?.length ?? 0]
  return {
    mode,
    legacy, minC, maxC,
    legacyLen: legacy?.length ?? null,
    richMinLen: minC?.length ?? null,
    richMaxLen: maxC?.length ?? null,
    maxTrackLen: Math.max(...lens),
    nonEmptyTracks: lens.filter((n) => n > 0).length,
    empty: lens.every((n) => n === 0)
  }
}

// 渐变提取：兼容 legacy grad.c/a 与 rich gradient.colorKeys/alphaKeys / gradientMin / gradientMax
function gradOf(v) {
  if (v == null || typeof v !== 'object') return null
  const grad = v.grad || v.gradient || null
  const cLeg = grad && Array.isArray(grad.c) ? grad.c : null
  const aLeg = grad && Array.isArray(grad.a) ? grad.a : null
  const cRich = grad && Array.isArray(grad.colorKeys) ? grad.colorKeys : null
  const aRich = grad && Array.isArray(grad.alphaKeys) ? grad.alphaKeys : null
  return {
    mode: Number.isFinite(v.mode) ? v.mode : null,
    c: cLeg || cRich,
    a: aLeg || aRich,
    gradientMin: v.gradientMin ?? null,
    gradientMax: v.gradientMax ?? null,
    gradMinNonNull: v.gradientMin != null,
    gradMaxNonNull: v.gradientMax != null
  }
}

const CS = 'D:\\unity-editor\\projects\\VFXRef\\Assets\\Editor\\BatchRenderVFX.cs'
const CSI = 'D:\\unity-editor\\projects\\VFXRef\\Assets\\Editor\\VFXInspect.cs'
const APPLY = 'tools/unity-apply-api.mjs'
const TRACKS = 'tools/unity-tracks.mjs'
const BRIDGE = 'src/core/quarksBridge.ts'
const PANEL = 'src/components/ParticleInspector.vue'
const CONVERT = 'tools/unity-convert.mjs'

const CODE_AUDIT = {
  questions: [
    {
      q: 'keys 是在哪些分支下才写进 effects？是否只在模块 enabled 时写？',
      a: '落 effects 时不按模块 enabled 门控，按「字段存在 + keys 非空」门控；模块 enabled 门控发生在 bridge 消费侧。apply-api 只在 sizeOL.keys 非空时写 o.sizeOL（APPLY L273-279）；velocityOL 直拷（L270）；rotOL 不经 apply-api，由 tracks.mjs 在 keys 非空时写 overLife.rot（TRACKS L80-83）。bridge 侧 modOn() 才按 modules/moduleEnabled 开关门控（BRIDGE L648-653，挂行为见 L673/L682/L697/L728）。'
    },
    {
      q: '是否存在重采样后覆盖/截断原始 keys（例如只留 17 点采样曲线 sizeCurve）？原始 k 帧是否还有地方保留？',
      a: 'tracks.mjs 把 size 曲线 Hermite 重采样成 17 点写 o.sizeCurve.points（TRACKS L35 SAMPLES=17，L86-95），这是派生 LUT，不覆盖原始 keys；原始四元组 keys 保留在 o.overLife.size.keys（TRACKS L75）与 o.sizeOL.keys（APPLY L277）。旧 YAML 链路 unity-convert.mjs 另用 9 点采样（CONVERT L21 SAMPLES=9，L69-80），那条链路只留采样点、不留原始 keys。注意 bridge 尺寸曲线优先读 doc.sizeOL.keys，回退 doc.sizeCurve.points（BRIDGE L676-686），并不读 overLife.size.keys。rich schema 的 minCurve/maxCurve 未被 apply-api 读取（见 B10）。'
    },
    {
      q: 'colorOL 的 grad.c/a 是否被当作 2 端点渐变直接消费？中间 k 帧是否有别处读取？',
      a: 'apply-api 原样直拷 c/a 全量键（APPLY L395-397）；bridge gradientOf 全量读 cl.c / cl.a 进 Q.Gradient（BRIDGE L83-99），中间 k 帧有读取，但 RGB 键时间 k[3] 被丢弃、按键位 i/(n-1) 均分（BRIDGE L87-90）；alpha 用 k[1] 作时间（L96）。2 端点是 api 数据本身被压扁（清单②，条数见规模总结），不是转换层截断。rich 的 gradientMin/gradientMax 双轨未进 apply-api/effects。面板显示侧 colorLife.c 读 k[3]、a 读 k[1]（PANEL L531/L541）。'
    }
  ],
  categories: {
    'probe-miss': {
      title: 'A. 探针侧：旧 build 未重 dump + 源码残留局限',
      items: [
        {
          id: 'A1',
          title: 'legacy 旧 build 缺整套嵌套模块（forceOL/limitVelocityOL/trails/TAS/noise 曲线/rateOverTime/rateOverDistance）',
          count: '53 个字段仅 rich 存在；legacy 旧 build system 未覆盖（清单③b，条数见汇总）。当前源码已反射，重 dump 即可补齐',
          evidence: [
            { file: CS, lines: '419-425', snippet: 'sb.Append(",\\"forceOL\\":{")\n  .Append("\\"enabled\\":").Append(force.enabled ? "true" : "false")\n  .Append(",\\"space\\":").Append((int)force.space)\n  .Append(",\\"randomized\\":").Append(force.randomized ? "true" : "false")\n  .Append(",\\"x\\":").Append(Range(force.x, ic))\n  .Append(",\\"y\\":").Append(Range(force.y, ic))\n  .Append(",\\"z\\":").Append(Range(force.z, ic))' },
            { file: CS, lines: '543-544', snippet: 'sb.Append(",\\"rateOverTime\\":").Append(Range(em.rateOverTime, ic));\nsb.Append(",\\"rateOverDistance\\":").Append(Range(em.rateOverDistance, ic));' },
            { file: CS, lines: '459-470', snippet: 'sb.Append(",\\"textureSheetAnimation\\":{")\n  ...\n  .Append(",\\"frameOverTime\\":").Append(Range(tas.frameOverTime, ic))\n  .Append(",\\"startFrame\\":").Append(Range(tas.startFrame, ic))' }
          ]
        },
        {
          id: 'A2',
          title: '源码层：Range() 始终追加 RichCurve(minCurve/maxCurve)；旧 build dump 未落这两条轨',
          count: '本次快照 legacy 仅 5 文件 / 39 system；重 dump 后 RichCurve 缺口已基本消除，残留见清单①。下方为源码反射点证据，非当前存量计数。',
          evidence: [
            { file: CS, lines: '933-935', snippet: 'static string Range(ParticleSystem.MinMaxCurve c, System.Globalization.CultureInfo ic)\n    => "{\\"mode\\":" + (int)c.mode + ",\\"min\\":" + F(c.constantMin, ic) + ",\\"max\\":" + F(c.constantMax, ic)\n       + RichCurve(c, ic) + "}";' },
            { file: CS, lines: '940-949', snippet: 'static string RichCurve(ParticleSystem.MinMaxCurve c, System.Globalization.CultureInfo ic)\n{\n  return ",\\"modeName\\":\\"" + c.mode + "\\""\n    + ",\\"curveMultiplier\\":" + F(c.curveMultiplier, ic)\n    + ",\\"constant\\":" + F(c.constant, ic)\n    + ",\\"constantMin\\":" + F(c.constantMin, ic)\n    + ",\\"constantMax\\":" + F(c.constantMax, ic)\n    + ",\\"minCurve\\":" + CurveJson(c.curveMin, ic)\n    + ",\\"maxCurve\\":" + CurveJson(c.curveMax, ic);\n}' },
            { file: CSI, lines: '294-298', snippet: 'case ParticleSystemCurveMode.Curve:\n    sb.Append(", \\"curve\\": ").Append(CURVE(c.curve));\n    break;\ncase ParticleSystemCurveMode.TwoCurves:\n    sb.Append(", \\"curveMin\\": ").Append(CURVE(c.curveMin)).Append(", \\"curveMax\\": ").Append(CURVE(c.curveMax));', note: '对照证明 API 层 curve/curveMin/curveMax 可读；legacy dump 早于 RichCurve 版本。' }
          ]
        },
        {
          id: 'A3',
          title: 'ModuleCurve 旧 keys 数组只读 c.curve；mode 2 次曲线只在 RichCurve minCurve/maxCurve',
          count: 'mode 2 计数见主表「TwoCurves」列（本次快照 totalTwoCurveMin 见汇总）',
          evidence: [
            { file: CS, lines: '1059-1067', snippet: 'static string ModuleCurve(ParticleSystem.MinMaxCurve c, System.Globalization.CultureInfo ic)\n{\n    var curve = c.curve;\n    var keys = new List<string>();\n    if (curve != null && curve.length > 0)\n    {\n        foreach (var k in curve.keys)\n            keys.Add("[" + F(k.time, ic) + "," + F(k.value, ic) + "," + F(k.inTangent, ic) + "," + F(k.outTangent, ic) + "]");' }
          ]
        },
        {
          id: 'A4',
          title: 'startColor/colorOL TwoGradients(mode 3) 第二组渐变：legacy 无 gradientMin/Max；另 mode 1 Gradient 无 grad 轨',
          count: '见清单「附：渐变轨缺失」（mode 2 = TwoColors 常量双色，不计缺口）',
          evidence: [
            { file: CS, lines: '976-985', snippet: 'static string MinMaxGrad(ParticleSystem.MinMaxGradient g, System.Globalization.CultureInfo ic)\n{\n    var s = "{\\"mode\\":" + (int)g.mode + ...\n    var gr = g.gradient;\n    if (gr != null) s += ",\\"grad\\":{\\"c\\":" + Keys(gr.colorKeys, ic) + ",\\"a\\":" + AKeys(gr.alphaKeys, ic) + "}";\n    s += RichGradient(g, ic);\n    return s + "}";' },
            { file: CS, lines: '993-995', snippet: '  + ",\\"gradient\\":" + GradientJson(g.gradient, ic)\n  + ",\\"gradientMin\\":" + GradientJson(g.gradientMin, ic)\n  + ",\\"gradientMax\\":" + GradientJson(g.gradientMax, ic);' },
            { file: CSI, lines: '339-340', snippet: 'case ParticleSystemGradientMode.TwoGradients:\n    sb.Append(", \\"gradientMin\\": ").Append(GRADIENT(g.gradientMin)).Append(", \\"gradientMax\\": ").Append(GRADIENT(g.gradientMax));' }
          ]
        },
        {
          id: 'A5',
          title: '源码残留局限（当前版本仍未修）',
          evidence: [
            { file: CS, lines: '411', snippet: 'sb.Append(",\\"colorOverLife\\":").Append(Grad(main.startColor, ic, true));', note: 'colorOverLife 字段名误用 main.startColor，不是 ColorOverLifetime。' },
            { file: CS, lines: '414,530-532', snippet: 'sb.Append(",\\"rotOL\\":").Append(ModuleCurve(rol.z, ic));\n...\n  .Append(",\\"x\\":").Append(Range(rol.x, ic))\n  .Append(",\\"y\\":").Append(Range(rol.y, ic))\n  .Append(",\\"z\\":").Append(Range(rol.z, ic))', note: 'rotOL 旧轨只 z；x/y 在 rotationOL 单独字段。' },
            { file: CS, lines: '551-552', snippet: 'sb.Append("{\\"t\\":").Append(F(bst.time, ic)).Append(",\\"count\\":").Append(Range(bst.count, ic))\n  .Append(",\\"cycles\\":").Append(bst.cycleCount.ToString(ic)).Append(\'}\');', note: 'burst 仅 t/count/cycles；probability、interval、burst 列表上限未单独序列化。' }
          ]
        },
        {
          id: 'A6',
          title: '模块开关块由当前探针写入；未含该块的旧 dump 审计按开关 unknown 处理，不能判为模块关闭合法剔除',
          evidence: [
            { file: CS, lines: '357-366', snippet: 'sb.Append(",\\"modules\\":{")\n  .Append("\\"emission\\":").Append(em.enabled ? "true" : "false")\n  .Append("\\"shape\\":").Append(sh.enabled ? "true" : "false")\n  .Append("\\"colorOverLifetime\\":").Append(col.enabled ? "true" : "false")\n  .Append("\\"sizeOverLifetime\\":").Append(sol.enabled ? "true" : "false")\n  .Append("\\"rotationOverLifetime\\":").Append(rol.enabled ? "true" : "false")\n  .Append("\\"velocityOverLifetime\\":").Append(vel.enabled ? "true" : "false")\n  .Append("\\"noise\\":").Append(noise.enabled ? "true" : "false")\n  .Append("\\"trails\\":").Append(trails.enabled ? "true" : "false")' }
          ]
        }
      ]
    },
    'convert-drop': {
      title: 'B. 转换丢弃（api 有真值，落 effects / bridge 时丢）',
      items: [
        {
          id: 'B1',
          title: 'sizeOL keys 空数组不写 effects（按 keys 非空门控，不按模块 enabled）',
          evidence: [
            { file: APPLY, lines: '273-279', snippet: 'if (s.sizeOL && Array.isArray(s.sizeOL.keys) && s.sizeOL.keys.length) {\n  o.sizeOL = {\n    mode: Number(s.sizeOL.mode) || 1,\n    mult: Number(s.sizeOL.mult) || 1,\n    keys: s.sizeOL.keys.map((k) => k.map(Number))\n  }\n}' }
          ]
        },
        {
          id: 'B2',
          title: 'rotOL 不经 apply-api；tracks 仅在 keys 非空时写 overLife.rot，空则 null',
          evidence: [
            { file: TRACKS, lines: '80-83', snippet: 'const rot = s.rotOL && (s.rotOL.keys || []).length\n  ? { mode: s.rotOL.mode ?? 0, mult: s.rotOL.mult ?? 1, keys: s.rotOL.keys.map(norm) }\n  : null\no.overLife = { size, color, rot }', note: 'apply-api.mjs 全文无 rotOL 写入分支（grep 仅注释命中 L265）。' }
          ]
        },
        {
          id: 'B3',
          title: 'lifetime/speed/delay 曲线不进 emission，twoVal 只取端值',
          evidence: [
            { file: APPLY, lines: '308-311', snippet: 'const twoVal = (r) => (r && r.mode >= 2 ? [r.min, r.max] : [r ? r.max : 0, r ? r.max : 0])\nconst [lmin, lmax] = twoVal(s.lifetime)\no.emission.lifetimeMin = +(+Math.min(lmin, lmax) || 0).toFixed(4)\no.emission.lifetimeMax = +(+Math.max(lmin, lmax) || 0).toFixed(4)' }
          ]
        },
        {
          id: 'B4',
          title: 'sizeCurve 17 点重采样覆盖派生 LUT；原始 keys 保留在 overLife.size.keys / sizeOL.keys',
          evidence: [
            { file: TRACKS, lines: '35,86-95', snippet: 'const SAMPLES = 17\n...\nif (size && size.mode === 1) {\n  const keysT = size.keys.map((k) => [k[0], k[1], k[2], k[3]])\n  const pts = []\n  for (let i = 0; i < SAMPLES; i++) {\n    const t = i / (SAMPLES - 1)\n    pts.push({ t: Number(t.toFixed(4)), v: Number((hermite(keysT, t) * size.mult).toFixed(5)) })\n  }\n  o.sizeCurve = { points: pts }\n}' },
            { file: CONVERT, lines: '21,69-80', snippet: 'const SAMPLES = 9\n...\nfunction curve(src, fallback, duration = 1) {\n  const pts = pointsOf(src, duration)\n  if (!pts) return { points: fallback.map(([t, v]) => ({ t, v })) }\n  ...\n  for (let i = 0; i < SAMPLES; i++) {\n    const t = i / (SAMPLES - 1)\n    out.push({ t, v: sampleAt(pts, t) })\n  }\n  return { points: out }\n}', note: '旧 YAML 链路 9 点采样只留 points，不留原始 keys。' }
          ]
        },
        {
          id: 'B5',
          title: 'colorLife RGB 键时间 k[3] 在 bridge 被丢弃，按键位均分',
          evidence: [
            { file: BRIDGE, lines: '83-90', snippet: 'const cl = (doc as any).colorLife\nif (cl && Array.isArray(cl.c) && cl.c.length) {\n  const color = cl.c\n    .map((k: any[], i: number) => [\n      new THREE.Vector3(Number(k[0]) || 0, Number(k[1]) || 0, Number(k[2]) || 0),\n      cl.c.length === 1 ? 0 : i / (cl.c.length - 1)' }
          ]
        },
        {
          id: 'B6',
          title: 'rotOL 只接 mode===1；mode 2 次曲线 / mode 0/3 区间不挂自转行为',
          evidence: [
            { file: BRIDGE, lines: '693-701', snippet: 'const rotOL = (doc.overLife?.rot || null) as { mode?: number; mult?: number; keys?: number[][] } | null\nconst rotKeys = Array.isArray(rotOL?.keys) ? rotOL.keys.filter(...) : []\nif (modOn(\'rotOL\') && rotOL && Number(rotOL.mode) === 1 && rotKeys.length) {\n  const mult = Number(rotOL.mult) || 1\n  const pts = rotKeys.map((k) => ({ t: Number(k[0]) || 0, v: Number(k[1]) * mult }))\n  behaviorList.push(new Q.RotationOverLife(new CurveFn(pts)))\n}' }
          ]
        },
        {
          id: 'B7',
          title: 'orbitalOffset 三通道 bridge 未接入速度合成',
          evidence: [
            { file: BRIDGE, lines: '708,733-735', snippet: '// orbitalX/Y/Z + orbitalOffset 真值已导出，但绕轴旋转语义本轮未接，记为缺口，不编系数。\n...\nconst gOx = velGen(velOL.orbitalX)\nconst gOy = velGen(velOL.orbitalY)\nconst gOz = velGen(velOL.orbitalZ)', note: 'orbitalOffsetX/Y/Z 未取 velGen，未进入生成器列表与合成。' }
          ]
        },
        {
          id: 'B8',
          title: 'bursts 只取首个 burst 的常数 count；cycles/interval/probability/多 burst 不进模拟',
          evidence: [
            { file: APPLY, lines: '318-323', snippet: 'const bursts = Array.isArray(s.bursts) ? s.bursts : []\no.emission.burst = bursts.length > 0\nif (bursts.length) {\n  const first = bursts.reduce((a, b) => (a.count.max >= b.count.max ? a : b))\n  o.emission.burstCount = Math.round(first.count.max)' },
            { file: BRIDGE, lines: '823-833', snippet: 'const bursts = emitOn && emit.burst && burstCount >= 1\n  ? [{\n      time: Number(emit.burstTime) || 0,\n      count: new Q.ConstantValue(burstCount),\n      cycle: 1,\n      interval: Number(emit.burstInterval) || 0.1,\n      probability: 1\n    }]\n  : []' }
          ]
        },
        {
          id: 'B9',
          title: 'overLife.color / overLife.size.keys 在 bridge 未被读取（仅面板留痕）',
          evidence: [
            { file: BRIDGE, lines: '676-686', snippet: 'const sizeOL = doc.sizeOL\nconst sizeOLPts = Array.isArray(sizeOL?.keys) && sizeOL.keys.length ? ... : []\nif (modOn(\'sizeOL\') && sizeOLPts.length) {\n  behaviorList.push(new Q.SizeOverLife(new CurveFn(sizeOLPts)))\n} else if (modOn(\'sizeOL\') && doc.sizeCurve?.points?.length) {\n  behaviorList.push(new Q.SizeOverLife(new CurveFn(doc.sizeCurve.points)))\n}', note: 'gradientOf 只读 doc.colorLife，不读 overLife.color；全 src/core grep 无 overLife.color 消费。' }
          ]
        },
        {
          id: 'B10',
          title: 'rich minCurve/maxCurve/gradientMin/gradientMax 未进 apply-api 与 effects，双轨在转换边界被丢弃',
          evidence: [
            { file: APPLY, lines: '273-277', snippet: 'if (s.sizeOL && Array.isArray(s.sizeOL.keys) && s.sizeOL.keys.length) {\n  o.sizeOL = { mode: ..., mult: ..., keys: s.sizeOL.keys.map((k) => k.map(Number)) }\n}', note: '只读 legacy keys 数组；minCurve/maxCurve（RichCurve）未拷贝。' },
            { file: APPLY, lines: '395-397', snippet: 'if (s.colorOL && s.colorOL.grad && s.colorOL.grad.c && s.colorOL.grad.c.length) {\n  o.colorLife = { c: s.colorOL.grad.c, a: s.colorOL.grad.a }\n}', note: '只读 legacy grad.c/a；gradientMin/gradientMax 双轨未拷贝。' }
          ]
        }
      ]
    },
    'render-unused': {
      title: 'C. 渲染未消费（探针/effects 有字段，bridge 与渲染后端未挂行为）',
      items: [
        {
          id: 'C1',
          title: 'ForceOL / LimitVelocityOL / Trails 无对应 behavior（rich api 已带数据，bridge 未挂）',
          evidence: [
            { file: BRIDGE, lines: '635-647', snippet: 'const mod: any = doc.modules || {}\nconst MOD_FIELD: Record<string, string> = {\n  emission: \'emission\', shape: \'shape\',\n  colorOL: \'colorOverLifetime\', sizeOL: \'sizeOverLifetime\',\n  rotOL: \'rotationOverLifetime\', velocityOL: \'velocityOverLifetime\'\n}', note: 'behaviorList 中无 ForceOverLife / LimitVelocity / Trail 行为；src/core 全文 grep 无 forceOL/limitVelocityOL/trails 消费。' }
          ]
        },
        {
          id: 'C2',
          title: 'Noise 行为只读 legacy doc.noise 自有字段，api noise 模块强度/频率曲线未接',
          evidence: [
            { file: BRIDGE, lines: '809-818', snippet: 'if (doc.noise?.enabled) {\n  behaviorList.push(\n    new Q.Noise(\n      new Q.ConstantValue(Number(doc.noise.frequency) || 1),\n      new Q.ConstantValue(Number(doc.noise.strength) || 0.5),\n      new Q.ConstantValue(1),\n      new Q.ConstantValue(0)\n    )\n  )\n}' }
          ]
        },
        {
          id: 'C3',
          title: '贴图翻页只读 doc.render.flipbook；api textureSheetAnimation 未导入 effects',
          evidence: [
            { file: BRIDGE, lines: '835-841', snippet: 'const tiles = doc.render?.flipbook\nconst uTile = tiles?.enabled ? Math.max(1, Math.round(tiles.cols || 1)) : 1\nconst vTile = tiles?.enabled ? Math.max(1, Math.round(tiles.rows || 1)) : 1\nconst tileRand = uTile > 1 || vTile > 1 ? new Q.IntervalValue(0, uTile * vTile - 1) : new Q.ConstantValue(0)' }
          ]
        },
        {
          id: 'C4',
          title: 'legacy particles.ts 后端只采样 sizeCurve/speedCurve/spinCurve/gradient/velOverLife LUT，api 原始 overLife 轨道不参与该后端',
          evidence: [
            { file: 'src/core/particles.ts', lines: '740-754', snippet: 'const key = JSON.stringify([\n  this.doc.sizeCurve, this.doc.speedCurve, this.doc.spinCurve,\n  this.doc.gradient, this.doc.velOverLife\n])\nif (key !== this.lutKey) {\n  this.curveLUT = buildCurveLUT(this.doc.sizeCurve, 64)\n  this.speedLUT = buildCurveLUT(this.doc.speedCurve, 64)\n  this.spinLUT = buildCurveLUT(this.doc.spinCurve, 64)\n  this.colorLUT = buildGradientLUT(this.doc.gradient, 64)' }
          ]
        }
      ]
    },
    'panel-hidden': {
      title: 'D. 面板未显示（只读摘要，无曲线轨道编辑/对照）',
      items: [
        {
          id: 'D1',
          title: 'overLife 区块仅 4 行文本摘要，无曲线编辑器',
          evidence: [
            { file: PANEL, lines: '211-228', snippet: '<Section v-if="p.overLife" title="Unity 轨道（只读）">\n  <div class="row2"><span class="rl">尺寸曲线</span><span class="tb">{{ keysText(p.overLife.size?.keys) }}</span></div>\n  <div class="row2"><span class="rl">颜色键</span><span class="tb">{{ colorText(p.overLife.color?.colorKeys) }}</span></div>\n  <div class="row2"><span class="rl">透明度键</span><span class="tb">{{ alphaText(p.overLife.color?.alphaKeys) }}</span></div>\n  <div class="row2"><span class="rl">自转曲线</span><span class="tb">{{ keysText(p.overLife.rot?.keys) || \'区间随机 \' + rotRange(p.overLife.rot) }}</span></div>' }
          ]
        },
        {
          id: 'D2',
          title: 'sizeOL / colorOL / rotOL 为只读 k 帧表格，不可编辑',
          evidence: [
            { file: PANEL, lines: '486-499', snippet: '<div class="block-label">sizeOL 曲线（只读 · 来自 Unity）</div>\n<table v-if="sizeOLKeys.length" class="curve-table"> ... </table>\n<div v-else class="tb">常值（mult {{ sizeOL?.mult ?? 1 }}）</div>' },
            { file: PANEL, lines: '527-547', snippet: '<div class="block-label">colorOL · c（RGB 轨道，只读）</div>\n<table v-if="colorLife?.c?.length" class="curve-table"> ... </table>\n<div class="block-label">colorOL · a（Alpha 轨道，只读）</div>\n<table v-if="colorLife?.a?.length" class="curve-table"> ... </table>' },
            { file: PANEL, lines: '570-583', snippet: '<div class="block-label">rotOL（rad/s，只读）</div>\n<table v-if="rotOL?.keys?.length" class="curve-table"> ... </table>\n<div v-else class="tb">常值 / 区间随机（mult {{ rotOL?.mult ?? 1 }}）</div>' }
          ]
        },
        {
          id: 'D3',
          title: 'velocityOL 仅单行 curveText 摘要（"曲线 ×N"），无 k 帧表',
          evidence: [
            { file: PANEL, lines: '611-615,915-920', snippet: '<div v-for="row in velRows" :key="row.label" class="row2">\n  <span class="rl">{{ row.label }}</span>\n  <span class="tb">{{ row.text }}</span>\n</div>\n...\nfunction curveText(ch: any): string {\n  if (!ch) return \'—\'\n  if (Array.isArray(ch.keys) && ch.keys.length) return `曲线 ×${ch.keys.length}`\n  if (ch.mode === 2 || ch.mode === 3) return `随机 ${f3(ch.min)} ~ ${f3(ch.max)}`\n  return `常值 ${f3(ch.max)}`\n}' }
          ]
        },
        {
          id: 'D4',
          title: 'rate 曲线面板明示 unsupported；lifetime 曲线无轨道展示',
          evidence: [
            { file: PANEL, lines: '399-401', snippet: '<div class="row2">\n  <span class="rl">rate 曲线</span>\n  <span class="tb">unsupported（探针未落盘 MinMaxCurve）</span>\n</div>' }
          ]
        },
        {
          id: 'D5',
          title: 'Modules 面板只列 5 个开关；noise/trails/forceOL/limitVel/TAS 开关与曲线分区未显示',
          evidence: [
            { file: PANEL, lines: '713-738', snippet: '<Section title="Modules" start-collapsed>\n  ... Emission / ColorOL / SizeOL / RotOL / VelocityOL 五个 disabled checkbox\n</Section>' }
          ]
        }
      ]
    }
  }
}

function emptyStat() {
  return {
    present: 0, absent: 0, presentRich: 0, presentLegacy: 0,
    modeDist: {},
    legacyWithKeys: 0, richMinCurve: 0, richMaxCurve: 0,
    gapEmptyKeys: 0, gapKeysLt2: 0, twoCurveMinDropped: 0, gradGap: 0,
    keysLen: { min: null, median: null, max: null, histogram: {} },
    richLen: { min: null, median: null, max: null, histogram: {} },
    grad: { present: 0, twoEndpoint: 0, twoEndpointOff: 0, lenDist: {}, gradMin: 0, gradMax: 0 },
    moduleOffLegal: 0, moduleOffResidue: 0, moduleFlagUnknown: 0,
    typeDist: {}
  }
}

// ---------------------------------------------------------------------------
const apiFiles = fs.readdirSync(API_DIR).filter((f) => f.endsWith('.json'))
const fields = Object.fromEntries(FIELDS.map((d) => [d.key, { ...d, stats: emptyStat() }]))

const listEmptyKeys = []
const listModuleOff = []
const listModuleOffResidue = []
const listTwoEndpoint = []
const listAbsent = []
const listGradMinMax = []

let systems = 0, richSystems = 0, legacySystems = 0
let richFiles = 0, legacyFiles = 0
const modFiles = new Set()
let parseFail = []

for (const file of apiFiles) {
  let doc
  try {
    doc = JSON.parse(fs.readFileSync(path.join(API_DIR, file), 'utf8'))
  } catch (e) {
    parseFail.push({ file, error: e.message })
    continue
  }
  const prefab = doc.prefab || ''
  const fileRich = (doc.systems || []).some((s) => s.moduleEnabled || s.forceOL !== undefined)
  if (fileRich) richFiles++; else legacyFiles++

  for (const s of doc.systems || []) {
    systems++
    const sysRich = !!(s.moduleEnabled || s.forceOL !== undefined)
    if (sysRich) richSystems++; else legacySystems++
    if (s.modules || s.moduleEnabled) modFiles.add(file)

    const modFlagOf = (modKey) => {
      if (!modKey) return undefined
      if (s.moduleEnabled && modKey in s.moduleEnabled) return s.moduleEnabled[modKey]
      if (s.modules && modKey in s.modules) return s.modules[modKey]
      return undefined
    }

    for (const d of FIELDS) {
      const st = fields[d.key].stats
      const v = resolvePath(s, d.parentApi || d.api)
      const present = v !== undefined && v !== null
      const modKey = MOD_FLAG[d.mod]
      const moduleFlag = modFlagOf(modKey)
      const moduleOff = moduleFlag === false
      const moduleUnknown = !(s.moduleEnabled || s.modules)

      if (!present) { st.absent++; continue }
      st.present++
      if (sysRich) st.presentRich++; else st.presentLegacy++
      st.typeDist[Array.isArray(v) ? 'array' : typeof v] = (st.typeDist[Array.isArray(v) ? 'array' : typeof v] || 0) + 1

      // 渐变字段
      if (d.kind === 'grad-c' || d.kind === 'grad-a' || d.kind === 'minmax-gradient') {
        const g = gradOf(v)
        if (!g) continue
        const cLen = g.c ? g.c.length : 0
        const aLen = g.a ? g.a.length : 0
        if (g.mode !== null) st.modeDist[g.mode] = (st.modeDist[g.mode] || 0) + 1

        if (d.kind === 'grad-c' || d.kind === 'grad-a') {
          const len = d.kind === 'grad-c' ? cLen : aLen
          if (len === 0) continue
          st.grad.present++
          st.grad.lenDist[len] = (st.grad.lenDist[len] || 0) + 1
          if (len === 2) {
            if (moduleOff) {
              st.grad.twoEndpointOff++
              st.moduleOffResidue++
              listModuleOffResidue.push({ file, prefab, system: s.name, field: d.key, api: d.api, endpoints: len, note: '模块关闭仍残留渐变键（两端点）' })
            } else {
              st.grad.twoEndpoint++
              listTwoEndpoint.push({ file, prefab, system: s.name, field: d.key, api: d.api, endpoints: len, schema: sysRich ? 'rich' : 'legacy', moduleFlag: moduleUnknown ? 'unknown' : moduleFlag })
            }
          } else if (moduleOff && len > 0) {
            st.moduleOffResidue++
            listModuleOffResidue.push({ file, prefab, system: s.name, field: d.key, api: d.api, endpoints: len, note: '模块关闭仍残留渐变键' })
          }
          // mode 3 TwoGradients：第二组渐变（gradientMin/gradientMax）缺失；c/a 同属一个父对象，只在 .c 记一次
          if (g.mode === 3 && !g.gradMinNonNull && !g.gradMaxNonNull && d.key.endsWith('.c')) {
            st.gradGap++
            listGradMinMax.push({ file, prefab, system: s.name, field: d.key, api: d.api, mode: g.mode, schema: sysRich ? 'rich' : 'legacy', reason: 'TwoGradients：gradientMin/gradientMax 未导出（第二渐变轨）', moduleFlag: moduleUnknown ? 'unknown' : moduleFlag })
          }
        } else {
          // minmax-gradient
          st.grad.present++
          st.grad.lenDist['c' + cLen] = (st.grad.lenDist['c' + cLen] || 0) + 1
          st.grad.lenDist['a' + aLen] = (st.grad.lenDist['a' + aLen] || 0) + 1
          if (g.gradMinNonNull) st.grad.gradMin++
          if (g.gradMaxNonNull) st.grad.gradMax++
          if (cLen === 2 && aLen === 2) {
            if (moduleOff) {
              st.grad.twoEndpointOff++
              st.moduleOffResidue++
              listModuleOffResidue.push({ file, prefab, system: s.name, field: d.key, api: d.api, endpoints: 2, note: '模块关闭仍残留渐变键（两端点）' })
            } else {
              st.grad.twoEndpoint++
              listTwoEndpoint.push({ file, prefab, system: s.name, field: d.key, api: d.api, endpoints: 2, schema: sysRich ? 'rich' : 'legacy', moduleFlag: moduleUnknown ? 'unknown' : moduleFlag })
            }
          }
          // GradientMode: 0 Color / 1 Gradient / 2 TwoColors(常量双色) / 3 TwoGradients / 4 RandomColor
          const isGradGap = g.mode === 1 ? (!g.c && !g.a) : g.mode === 3 ? (!g.gradMinNonNull && !g.gradMaxNonNull) : false
          if (g.mode !== null && isGradGap) {
            st.gradGap++
            const reason = g.mode === 3 ? 'TwoGradients：gradientMin/gradientMax 未导出' : 'Gradient：grad 未导出'
            listGradMinMax.push({ file, prefab, system: s.name, field: d.key, api: d.api, mode: g.mode, schema: sysRich ? 'rich' : 'legacy', reason, moduleFlag: moduleUnknown ? 'unknown' : moduleFlag })
          }
        }
        if (moduleUnknown) st.moduleFlagUnknown++
        continue
      }

      if (d.kind === 'scalar' || d.kind === 'module-object') continue

      if (d.kind === 'burst') {
        const arr = Array.isArray(v) ? v : []
        for (const b of arr) {
          const cm = b && b.count && Number.isFinite(b.count.mode) ? b.count.mode : 0
          st.modeDist['burstCountMode' + cm] = (st.modeDist['burstCountMode' + cm] || 0) + 1
        }
        if (!arr.length) st.modeDist['empty'] = (st.modeDist['empty'] || 0) + 1
        continue
      }

      // curve / minmax
      const c = curveOf(v)
      if (!c) continue
      if (c.mode !== null) st.modeDist[c.mode] = (st.modeDist[c.mode] || 0) + 1
      if (c.legacyLen !== null) {
        st.keysLen.histogram[c.legacyLen] = (st.keysLen.histogram[c.legacyLen] || 0) + 1
        if (c.legacyLen >= 1) st.legacyWithKeys++
      }
      if (v.minCurve != null) { st.richMinCurve++; if (c.richMinLen !== null) st.richLen.histogram[c.richMinLen] = (st.richLen.histogram[c.richMinLen] || 0) + 1 }
      if (v.maxCurve != null) { st.richMaxCurve++; if (c.richMaxLen !== null) st.richLen.histogram[c.richMaxLen] = (st.richLen.histogram[c.richMaxLen] || 0) + 1 }

      if (c.mode === 2) st.twoCurveMinDropped++

      if (c.mode !== null && CURVE_MODES.has(c.mode)) {
        const empty = c.empty
        const lt2 = c.maxTrackLen < 2
        if (empty || lt2) {
          const mult = Number(v.mult ?? v.curveMultiplier ?? 1)
          const constant = Number(v.constant ?? v.max ?? 0)
          const zeroFlat = empty && (mult === 0 || constant === 0)
          const reason = sysRich
            ? (zeroFlat ? 'degenerate-zero：恒零曲线（mult/constant=0，Unity 侧即空，非导出丢失）'
                : empty ? 'curve-empty：mode 1/2 所有曲线轨为空（疑似探针/转换丢帧）'
                : 'curve-single-key：退化单关键帧曲线（maxTrackLen=1）')
            : 'legacy-dump：旧 build 未导出 RichCurve/minCurve/maxCurve'
          const entry = {
            file, prefab, system: s.name, field: d.key, api: d.api,
            mode: c.mode, keysLen: c.legacyLen ?? 0, maxTrackLen: c.maxTrackLen,
            richMinLen: c.richMinLen, richMaxLen: c.richMaxLen,
            mult, constant, zeroFlat,
            reason, schema: sysRich ? 'rich' : 'legacy',
            moduleFlag: moduleUnknown ? 'unknown' : moduleFlag,
            active: !!(s.active && s.rendererEnabled)
          }
          if (moduleOff) {
            st.moduleOffLegal++
            listModuleOff.push(entry)
          } else {
            if (empty) st.gapEmptyKeys++
            st.gapKeysLt2++
            listEmptyKeys.push(entry)
          }
        }
        if (moduleOff && c.nonEmptyTracks >= 1) {
          st.moduleOffResidue++
          listModuleOffResidue.push({ file, prefab, system: s.name, field: d.key, api: d.api, mode: c.mode, keysLen: c.legacyLen ?? 0, note: '模块关闭仍残留曲线 keys' })
        }
      }
      if (moduleUnknown) st.moduleFlagUnknown++
    }
  }
}

// 直方图汇总 min/median/max
for (const d of FIELDS) {
  const st = fields[d.key].stats
  for (const [key, hist] of [['keysLen', st.keysLen.histogram], ['richLen', st.richLen.histogram]]) {
    const lens = []
    for (const [k, n] of Object.entries(hist)) for (let i = 0; i < n; i++) lens.push(Number(k))
    if (lens.length) {
      st[key].min = Math.min(...lens)
      st[key].max = Math.max(...lens)
      st[key].median = median(lens)
    }
  }
}

const listLegacyMissing = []
for (const d of FIELDS) {
  const st = fields[d.key].stats
  if (st.present === 0) listAbsent.push({ field: d.key, label: d.label, api: d.api, kind: d.kind, systemsAbsent: st.absent })
  else if (st.presentLegacy === 0 && st.presentRich > 0) listLegacyMissing.push({ field: d.key, label: d.label, api: d.api, kind: d.kind, richPresent: st.presentRich, legacySystems })
}

// effects 快照
let fxFiles = 0, fxObjects = 0
const FX_FIELDS = ['sizeOL', 'overLife', 'overLife.size', 'overLife.color', 'overLife.rot', 'colorLife', 'velocityOL', 'modules', 'sizeCurve', 'gradient.stops', 'bursts']
const fxHas = Object.fromEntries(FX_FIELDS.map((k) => [k, 0]))
for (const file of fs.readdirSync(FX_DIR).filter((f) => f.endsWith('.vfx.json'))) {
  let fx
  try { fx = JSON.parse(fs.readFileSync(path.join(FX_DIR, file), 'utf8')) } catch { continue }
  fxFiles++
  for (const o of fx.objects || []) {
    fxObjects++
    if (o.sizeOL) fxHas['sizeOL']++
    if (o.overLife) fxHas['overLife']++
    if (o.overLife?.size) fxHas['overLife.size']++
    if (o.overLife?.color) fxHas['overLife.color']++
    if (o.overLife?.rot) fxHas['overLife.rot']++
    if (o.colorLife) fxHas['colorLife']++
    if (o.velocityOL) fxHas['velocityOL']++
    if (o.modules) fxHas['modules']++
    if (o.sizeCurve) fxHas['sizeCurve']++
    if (o.gradient?.stops?.length) fxHas['gradient.stops']++
    if (Array.isArray(o.bursts) && o.bursts.length) fxHas['bursts']++
  }
}

// ---------------------------------------------------------------------------
const presetsOf = (list) => new Set(list.map((x) => x.file)).size
const top5 = (list) => list.slice(0, 5).map((x) => ({ file: x.file, system: x.system, field: x.field, mode: x.mode, keysLen: x.keysLen, endpoints: x.endpoints, reason: x.reason, schema: x.schema, moduleFlag: x.moduleFlag }))

let totalCurveFieldSlots = 0, totalGapKf = 0, totalTwoCurveMin = 0, totalFlattened = 0, totalFlattenedOff = 0, totalGradMinMaxGap = 0
const flattenedPresets = new Set()
for (const d of FIELDS) {
  const st = fields[d.key].stats
  if (['curve', 'minmax', 'grad-c', 'grad-a', 'minmax-gradient'].includes(d.kind)) totalCurveFieldSlots += st.present
  totalGapKf += st.gapKeysLt2
  totalTwoCurveMin += st.twoCurveMinDropped
  totalGradMinMaxGap += st.gradGap
  if (['grad-c', 'grad-a', 'minmax-gradient'].includes(d.kind)) { totalFlattened += st.grad.twoEndpoint; totalFlattenedOff += st.grad.twoEndpointOff }
}
for (const x of listTwoEndpoint) flattenedPresets.add(x.file)

const summary = {
  apiFiles: apiFiles.length, fxFiles, systems, fxObjects, parseFail,
  richFiles, legacyFiles, richSystems, legacySystems,
  totalCurveFieldSlots, totalGapKf,
  gapByReason: listEmptyKeys.reduce((a, x) => { a[x.reason] = (a[x.reason] || 0) + 1; return a }, {}),
  gapBySchema: listEmptyKeys.reduce((a, x) => { a[x.schema] = (a[x.schema] || 0) + 1; return a }, {}),
  totalTwoCurveMin, totalFlattened, totalFlattenedOff,
  gapDegenerateZero: listEmptyKeys.filter((x) => x.zeroFlat).length,
  gapSuspicious: listEmptyKeys.filter((x) => !x.zeroFlat).length,
  gapPresets: presetsOf(listEmptyKeys),
  flattenedPresets: flattenedPresets.size,
  totalGradMinMaxGap, gradMinMaxPresets: presetsOf(listGradMinMax),
  absentFieldCount: listAbsent.length,
  legacyMissingCount: listLegacyMissing.length,
  modFiles: modFiles.size
}

const report = {
  meta: {
    generatedAt: new Date().toISOString(),
    script: 'tools/unity-curve-audit.mjs',
    command: 'node tools/unity-curve-audit.mjs',
    scope: '只读审计：不写 effects、不改 src、不 git commit',
    apiDir: 'public/unity-presets/unity-api',
    fxDir: 'public/unity-presets/effects',
    schemaNote: `rich ${richFiles} 文件 / ${richSystems} system；legacy ${legacyFiles} 文件 / ${legacySystems} system`,
    traceBaseline: 'tools/qa-trace.mjs（docs/unity-trace-csb.md 现存 952 行）：一致 579 / 派生 100 / 无出处 33 / 差异 0；本轮未重跑、未引入 effects 改动'
  },
  summary,
  codeAudit: CODE_AUDIT,
  fields: Object.fromEntries(FIELDS.map((d) => [d.key, fields[d.key]])),
  lists: {
    emptyKeys: { label: '① mode=1/2 但所有曲线轨为空 / <2（必须修的导出/转换缺口）', total: listEmptyKeys.length, presets: presetsOf(listEmptyKeys), top5: top5(listEmptyKeys), items: listEmptyKeys },
    moduleOffLegal: { label: '模块关闭导致空 keys（合法情况，已从真缺口剔除）', total: listModuleOff.length, presets: presetsOf(listModuleOff), items: listModuleOff },
    moduleOffResidue: { label: '模块关闭但仍残留 keys/grad（探针不按 enabled 抑制导出）', total: listModuleOffResidue.length, presets: presetsOf(listModuleOffResidue), top5: top5(listModuleOffResidue), items: [] },
    twoEndpointGrad: { label: '② grad 只有 2 个端点（疑似被压扁）', total: listTwoEndpoint.length, presets: presetsOf(listTwoEndpoint), top5: top5(listTwoEndpoint), items: [] },
    absentFields: { label: '③ api 层完全没有该字段（探针未导出）', total: listAbsent.length, presets: 0, items: listAbsent },
    legacyMissing: { label: '③b 仅 legacy 旧 build 缺该字段（rich 已导出，需重 dump）', total: listLegacyMissing.length, presets: 0, items: listLegacyMissing },
    gradMinMax: { label: '附：渐变轨缺失（mode 1 无 grad / mode 3 无 gradientMin·Max；mode 2 TwoColors 常量不计）', total: listGradMinMax.length, presets: presetsOf(listGradMinMax), top5: top5(listGradMinMax), items: listGradMinMax }
  },
  effectsSnapshot: { fxFiles, fxObjects, has: fxHas }
}

if (!DRY) {
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true })
  fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2))
  console.log(`[audit] JSON → ${path.relative(ROOT, OUT_JSON)}`)
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------
const PRIMARY_KEYS = new Set([
  'sizeOL', 'colorOL.c', 'colorOL.a', 'rotOL',
  ...VEL.map(([ch]) => `velocityOL.${ch}`),
  'forceOL.x', 'forceOL.y', 'forceOL.z',
  'rateOverTime', 'rateOverDistance', 'rate', 'rateMultiplier',
  'lifetime', 'size', 'sizeX', 'sizeY', 'sizeZ', 'startRotation', 'startColor', 'startSpeed',
  'gravity', 'noise', 'textureSheetAnimation.frameOverTime', 'trails', 'limitVelocityOL.limit', 'bursts'
])

function mdTable(subset) {
  const head = '| 字段 (api 路径) | 类型 | 存在(rich/leg) | mode 分布 | legacy 有keys | rich min/maxCurve | 缺口空/<2 / 渐变轨 | keys len min/中位/max | grad 两端点 | 模块关闭 | 开关未知 |'
  const sep = '|---|---|---:|---|---:|---|---:|---|---:|---:|---:|'
  const rows = subset.map((d) => {
    const st = fields[d.key].stats
    const modeStr = Object.entries(st.modeDist).map(([k, n]) => `${k}:${n}`).join(' ') || '—'
    const kl = st.keysLen.min === null ? '—' : `${st.keysLen.min}/${st.keysLen.median}/${st.keysLen.max}`
    const grad2 = ['grad-c', 'grad-a', 'minmax-gradient'].includes(d.kind) ? st.grad.twoEndpoint : '—'
    const gap = st.gapKeysLt2 + (st.gradGap ? `（渐变 ${st.gradGap}）` : '')
    return `| ${d.label}<br>\`${d.api}\` | ${d.kind} | ${st.present} (${st.presentRich}/${st.presentLegacy}) | ${modeStr} | ${st.legacyWithKeys} | ${st.richMinCurve}/${st.richMaxCurve} | ${gap} | ${kl} | ${grad2} | ${st.moduleOffLegal} | ${st.moduleFlagUnknown} |`
  })
  return [head, sep, ...rows].join('\n')
}

function mdListSection(list) {
  const lines = [`### ${list.label}`, '', `- 全球数量：**${list.total}** 条；受影响 preset：**${list.presets}** 个`]
  if (list.top5 && list.top5.length) {
    lines.push('', 'Top 5 代表样例：', '', '| file | system | field | mode | keys/端点 | schema | 原因 | moduleFlag |', '|---|---|---|---|---:|---|---|---|')
    for (const x of list.top5) {
      lines.push(`| ${x.file} | ${x.system} | ${x.field} | ${x.mode ?? '—'} | ${x.keysLen ?? x.endpoints ?? '—'} | ${x.schema ?? '—'} | ${x.reason ?? '—'} | ${x.moduleFlag ?? '—'} |`)
    }
  }
  return lines.join('\n')
}

function mdEvidence(ev) {
  return ev.map((e) => {
    const head = `- \`${e.file}:${e.lines}\`${e.note ? ` — ${e.note}` : ''}`
    const body = '```\n' + e.snippet.split('\n').map((l) => '  ' + l).join('\n') + '\n```'
    return `${head}\n\n${body}`
  }).join('\n\n')
}

function mdCategory(key) {
  const cat = CODE_AUDIT.categories[key]
  const lines = [`### ${cat.title}`, '']
  for (const it of cat.items) {
    lines.push(`**${it.id} ${it.title}**${it.count ? ` — ${it.count}` : ''}`, '', mdEvidence(it.evidence), '')
  }
  return lines.join('\n')
}

const reasonBreakdown = Object.entries(summary.gapByReason).map(([k, n]) => `${k}: ${n}`).join('；')
const mdQuestions = CODE_AUDIT.questions.map((x, i) => `**Q${i + 1}. ${x.q}**\n\n${x.a}`).join('\n\n')
const schemaBreakdown = Object.entries(summary.gapBySchema).map(([k, n]) => `${k}: ${n}`).join('；')

const md = `# Unity 曲线关键帧轨道 · 全库量化审计

- 脚本：\`tools/unity-curve-audit.mjs\`
- 运行命令：\`node tools/unity-curve-audit.mjs\`（Node ${process.version}，无外部依赖；\`--dry\` 不落盘）
- 数据源：\`public/unity-presets/unity-api/*.json\` ${summary.apiFiles} 个文件 / ${summary.systems} 个 system；effects 快照 ${summary.fxFiles} 个文件 / ${summary.fxObjects} 个对象
- schema 混库：**rich** ${summary.richFiles} 文件 / ${summary.richSystems} system；**legacy** ${summary.legacyFiles} 文件 / ${summary.legacySystems} system
- 审计性质：只读。本轮未改 \`src\`、未改 effects 数值、未 git commit。
- trace 基线：一致 579 / 派生 100 / 无出处 33 / 差异 0（本轮未重跑 qa-trace，未引入 effects 改动）。
- 快照时间：${report.meta.generatedAt}。审计窗口内 api 目录曾被另一路探针重 dump，本报告数字为本次运行时点快照；文件再 dump 后重跑命令即可刷新。

## 规模总结

- 全库曲线/渐变字段槽位：**${summary.totalCurveFieldSlots}** 条（仅统计 api 中存在的槽位）。
- 缺 k 帧（mode=1/2 且所有曲线轨空 / <2，已剔除模块关闭）：**${summary.totalGapKf}** 条，影响 **${summary.gapPresets}** 个 preset；其中恒零退化（mult/constant=0，Unity 侧即空，非导出丢失）**${summary.gapDegenerateZero}** 条，疑似探针/转换丢帧 **${summary.gapSuspicious}** 条；按原因：${reasonBreakdown}；按 schema：${schemaBreakdown}。
- TwoCurves（mode 2）计数：**${summary.totalTwoCurveMin}** 条（rich 轨见 minCurve/maxCurve 列）。
- 渐变被压成 2 端点（colorOL c/a、startColor、colorBySpeed、trails 渐变，已剔除模块关闭）：**${summary.totalFlattened}** 条，影响 **${summary.flattenedPresets}** 个 preset；另有模块关闭残留两端点 **${summary.totalFlattenedOff}** 条（合法，见残留表）。
- startColor/BySpeed 渐变轨缺失：**${summary.totalGradMinMaxGap}** 条，影响 **${summary.gradMinMaxPresets}** 个 preset。
- api 层完全未出现的字段：**${listAbsent.length}** 个（清单③）；仅 legacy 旧 build 缺失、rich 已导出：**${listLegacyMissing.length}** 个字段（清单③b，重 dump 即可补齐）。

## 主表：任务清单字段

${mdTable(FIELDS.filter((d) => PRIMARY_KEYS.has(d.key)))}

## 附表：rich schema 额外轨道

${mdTable(FIELDS.filter((d) => !PRIMARY_KEYS.has(d.key)))}

## 清单① mode=1/2 但曲线轨空 / <2（真缺口）

> 口径说明：rotOL（legacy z 轨）与 rotationOL.z（rich 三轴 z 轨）读的是 Unity 同一条自转 z 曲线，同一 system 在两行各计一次，属同源重复槽位，去重后物理通道数更少。degenerate-zero 为 mult/constant=0 的恒零空曲线，Unity 侧本就无有效轨道，不计为导出丢失；curve-empty / curve-single-key 才是需对照 Unity 工程复核的疑似丢帧。

${mdListSection(report.lists.emptyKeys)}

## 清单② grad 只有 2 个端点（疑似被压扁；含 Unity 原生两端点渐变，需人工对照）

> 口径说明：2 端点既可能是导出时中间 k 帧被压扁，也可能是 Unity 渐变本就只有起止两键；本清单只给候选规模，是否真丢帧需在 Unity 工程内对照 Gradient 面板。模块关闭残留的两端点已剔除，见残留表。

${mdListSection(report.lists.twoEndpointGrad)}

## 清单③ api 层完全没有该字段

- 全球数量：**${listAbsent.length}** 个字段。

| field | 标签 | api 路径 | 类型 | 缺失 system 数 |
|---|---|---|---|---:|
${listAbsent.map((x) => `| ${x.field} | ${x.label} | \`${x.api}\` | ${x.kind} | ${x.systemsAbsent} |`).join('\n')}

## 清单③b 仅 legacy 旧 build 缺失（rich 探针已反射这些字段；这 5 个 legacy 文件未被本次重 dump 覆盖）

- 全球数量：**${listLegacyMissing.length}** 个字段；legacy 共 ${legacySystems} 个 system 未覆盖。源码反射点见 A1；若这些 prefab 确有对应模块，重跑探针 dump 即可补齐。

| field | 标签 | api 路径 | 类型 | rich 存在 |
|---|---|---|---|---:|
${listLegacyMissing.map((x) => `| ${x.field} | ${x.label} | \`${x.api}\` | ${x.kind} | ${x.richPresent} |`).join('\n')}

## 附：MinMaxGradient 渐变轨缺失

${mdListSection(report.lists.gradMinMax)}

## 合法剔除：模块关闭导致空 keys

- 全球数量：**${report.lists.moduleOffLegal.total}** 条；受影响 preset：**${report.lists.moduleOffLegal.presets}** 个。

### 附：模块关闭但仍残留 keys/grad

- 全球数量：**${report.lists.moduleOffResidue.total}** 条；受影响 preset：**${report.lists.moduleOffResidue.presets}** 个（探针不按模块 enabled 抑制导出，关闭模块仍落端值/残留键）。

| file | system | field | keys/端点 | 备注 |
|---|---|---|---:|---|
${report.lists.moduleOffResidue.top5.map((x) => `| ${x.file} | ${x.system} | ${x.field} | ${x.keysLen ?? x.endpoints} | ${x.note ?? '—'} |`).join('\n')}

## 转换侧 / 探针侧代码审计（只读，file:line 证据）

### 三问三答

${mdQuestions}

${mdCategory('probe-miss')}

${mdCategory('convert-drop')}

${mdCategory('render-unused')}

${mdCategory('panel-hidden')}

## effects 侧快照（只读计数）

| 派生字段 | effects 对象数 |
|---|---:|
${FX_FIELDS.map((k) => `| \`${k}\` | ${fxHas[k]} |`).join('\n')}
`

if (!DRY) {
  fs.mkdirSync(path.dirname(OUT_MD), { recursive: true })
  fs.writeFileSync(OUT_MD, md)
  console.log(`[audit] MD    → ${path.relative(ROOT, OUT_MD)}`)
}

console.log(JSON.stringify(summary, null, 2))
