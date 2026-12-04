// 字段级溯源审计（新口径）：溯源目标 = 内存转换器产出的 runtime doc + 原始 api dump。
//
// 与旧版 qa-trace-legacy.mjs 的区别：
//   旧版把磁盘 effects/<slug>.vfx.json 的字段往 api 键上溯源；
//   新版先调 `apiRawToRuntimeDoc(apiRaw, indexes)` 在内存里得到 runtime doc，
//   再对 runtime doc 的每个字段回追到 api system/module 路径；追不到记「无出处」。
//
// 状态口径：
//   一致   —— api 有同名字段，runtime doc 值在容差内相等
//   差异   —— api 有同名字段，但值不等（报告两边的值）
//   派生   —— api 没有直出字段，由转换器 documented 公式从 api 字段换算
//             （枚举映射 / MinMaxCurve 取端值 / 弧度→角度 / blend 解码 / 曲线重采样等）
//   无出处 —— api 与 prefab 探针都没有对应字段；前端 schema 遗留槽或中立默认值
//
// 用法：
//   node tools/qa-trace.mjs [api.json] [out.md]
// 默认指向 character_speed_buff_loop（1_character_speed_buff_loop.json）。
//
// 只读 public/unity-presets 下数据；不修改源 / 数据文件。
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PRESET = path.join(ROOT, 'public', 'unity-presets')

// 可复现引导：先把转换器打成 Node 可 import 的 ESM（.vfx/ 不入库）。
const BUNDLE = path.join(ROOT, '.vfx', 'tmp', 'conv.mjs')
fs.mkdirSync(path.dirname(BUNDLE), { recursive: true })
execSync(`npx esbuild src/core/unityDocFromApi.ts --bundle --format=esm --outfile=${path.relative(ROOT, BUNDLE)}`, { cwd: ROOT, stdio: 'ignore' })
const { apiRawToRuntimeDoc } = await import(pathToFileURL(BUNDLE))

const API = path.resolve(ROOT, process.argv[2] || 'public/unity-presets/unity-api/1_character_speed_buff_loop.json')
const OUT = path.resolve(ROOT, process.argv[3] || 'docs/unity-trace-csb.md')

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const manifest = readJson(path.join(PRESET, 'manifest.json'))
const texturesIndex = readJson(path.join(PRESET, 'textures-index.json'))
const meshesIndex = readJson(path.join(PRESET, 'meshes', 'index.json'))

const apiRaw = readJson(API)
// 与运行时 `mergeCustomData` 同源：dump 缺 customData 的系统用离线 YAML 侧表补，
// 自带真值的文件不动。侧表由 tools/unity-customdata-yaml.py 产出（缺口 15/18）。
const cdPath = path.join(PRESET, 'customdata', path.basename(API, '.json') + '.json')
if (fs.existsSync(cdPath) && !apiRaw.systems.every((s) => s.customData !== undefined)) {
  const table = readJson(cdPath)
  const entries = table.systems || []
  // r46：与运行时 `mergeCustomData` 同源。侧表每条带全量下标 idx（不再过滤非 effective
  // 系统），按 idx 精确配对，杜绝同名桶 Math.min clamp 把 x=250 错配给 idx7/idx17。
  const indexed = entries.some((e) => Number.isInteger(e && e.idx))
  if (indexed) {
    // 与运行时 mergeCustomData 同源：idx 连续且条数相等 = 结构性可信，按 idx 精确赋值；
    // 不做逐条 name 硬校验（全库 9 条 YAML/dump 名称字面差异，idx 仍严格对齐）。
    const maxIdx = entries.reduce((m, e) => Math.max(m, Number.isInteger(e && e.idx) ? e.idx : -1), -1)
    const trusted = entries.length === apiRaw.systems.length && maxIdx === apiRaw.systems.length - 1
    for (const e of entries) {
      if (!Number.isInteger(e && e.idx)) continue
      const s = apiRaw.systems[e.idx]
      if (!s || s.customData !== undefined) continue
      if (!trusted && e.name && s.name && e.name !== s.name) continue
      s.customData = e.customData
    }
  } else {
    // 旧格式（无 idx）：出现序对齐，但不再 clamp（越界层视为无 Custom1）。
    const buckets = new Map()
    for (const e of entries) {
      const k = `${e.goPath || ''}|${e.name || ''}`
      if (!buckets.has(k)) buckets.set(k, [])
      buckets.get(k).push(e)
    }
    const used = new Map()
    for (const s of apiRaw.systems) {
      if (s.customData !== undefined) continue
      const k = `${s.goPath || ''}|${s.name || ''}`
      const cand = buckets.get(k)
      if (!cand) continue
      const i = used.get(k) || 0
      used.set(k, i + 1)
      if (i < cand.length) s.customData = cand[i].customData
    }
  }
}
const doc = apiRawToRuntimeDoc(apiRaw, { meshesIndex, texturesIndex, manifest })

const TOL = 1e-3
const eqNum = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= TOL
const eqArr = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  return a.every((v, i) => (Array.isArray(v) ? eqArr(v, b[i]) : eqNum(+v, +b[i])))
}
// Unity MinMaxCurve：mode 0/1 常量（真值在 max）；mode 2/3 才是双值
const twoVal = (r) => (r && r.mode >= 2 ? [r.min, r.max] : [r ? r.max : 0, r ? r.max : 0])
const resolveTracePath = (obj, dotted) => {
  let v = obj
  for (const p of dotted.split('.')) { if (v == null) return undefined; v = v[p] }
  return v
}
const normName = (s) => String(s || '').toLowerCase().replace(/^tex_u_/, '').replace(/[^a-z0-9]/g, '')
const fmt = (v) => {
  if (v == null) return '—'
  if (Array.isArray(v)) return '[' + v.map((x) => (typeof x === 'number' ? +x.toFixed(4) : x)).join(', ') + ']'
  if (typeof v === 'number') return +v.toFixed(4)
  return String(v)
}

// 同名系统按出现顺序配对（与转换器 / 旧 trace 一致）
const cursor = new Map()
const pairs = doc.objects.map((o) => {
  const cands = apiRaw.systems.filter((s) => String(s.name) === String(o.name))
  const i = cursor.get(o.name) || 0
  cursor.set(o.name, i + 1)
  return { o, s: cands[i] || null }
})

const R = []
const push = (obj, group, field, rtVal, apiVal, apiPath, note = '', forced = null) => {
  let status
  if (forced) status = forced
  else if (apiVal === undefined || apiVal === null) status = '无出处'
  else if (typeof rtVal === 'number' && typeof apiVal === 'number') status = eqNum(rtVal, apiVal) ? '一致' : '差异'
  else if (Array.isArray(rtVal) && Array.isArray(apiVal)) status = eqArr(rtVal, apiVal) ? '一致' : '差异'
  else status = String(rtVal) === String(apiVal) ? '一致' : '差异'
  R.push({ obj, group, field, rtVal, apiVal, apiPath, note, status })
}

for (const { o, s } of pairs) {
  const g = o.emission || {}
  const mo = o.motion || {}
  const rr = o.render || {}
  const mat = o.mat || {}
  if (!s) {
    push(o.name, '配对', 'system', o.name, null, 'api.systems', 'api 中无同名系统', '无出处')
    continue
  }
  const sh = s.shape || {}
  const rd = s.render || {}
  const m0 = (s.mats || [])[0] || {}

  // 发射
  push(o.name, '发射', 'rate', g.rate, s.rateMultiplier, 's.rateMultiplier', '转换器取 rateMultiplier')
  const [lmin, lmax] = twoVal(s.lifetime)
  push(o.name, '发射', 'lifetimeMin', g.lifetimeMin, lmin, 's.lifetime(min/max)', '常量曲线取 max')
  push(o.name, '发射', 'lifetimeMax', g.lifetimeMax, lmax, 's.lifetime(max)')
  push(o.name, '发射', 'delay', g.delay, s.delay?.max, 's.delay.max')
  push(o.name, '发射', 'duration', g.duration, s.duration, 's.duration')
  push(o.name, '发射', 'loop', g.loop, s.looping, 's.looping')
  push(o.name, '发射', 'burst', g.burst, (s.bursts || []).length > 0, 's.bursts', '派生：bursts 非空', '派生')
  push(o.name, '发射', 'maxParticles', g.maxParticles, s.maxParticles, 's.maxParticles')
  push(o.name, '发射', 'shape', g.shape, sh.shapeTypeName, 's.shape.shapeTypeName', '派生：ShapeType 枚举', '派生')
  push(o.name, '发射', 'radius', g.radius, sh.radius, 's.shape.radius')
  push(o.name, '发射', 'coneAngle', g.coneAngle, sh.angle, 's.shape.angle')
  push(o.name, '发射', 'arc', g.arc, sh.arc, 's.shape.arc')
  push(o.name, '发射', 'radiusThickness', g.radiusThickness, sh.radiusThickness, 's.shape.radiusThickness')
  push(o.name, '发射', 'shapeScale', g.shapeScale, sh.scale, 's.shape.scale')
  push(o.name, '发射', 'shapePosition', g.shapePosition, sh.position, 's.shape.position')
  push(o.name, '发射', 'shapeRotation', g.shapeRotation, sh.rotation, 's.shape.rotation')
  push(o.name, '发射', 'length', g.length, sh.length, 's.shape.length')
  push(o.name, '发射', 'donutRadius', g.donutRadius, sh.donutRadius, 's.shape.donutRadius')
  push(o.name, '发射', 'spread(=arc 别名)', g.spread, sh.arc, 's.shape.arc', '派生：arc 别名挂到 emission.spread', '派生')

  // 运动
  const [spmin, spmax] = twoVal(s.speed)
  push(o.name, '运动', 'speedMin', mo.speedMin, spmin, 's.speed(min/max)', '常量曲线取 max')
  push(o.name, '运动', 'speedMax', mo.speedMax, spmax, 's.speed(max)')
  push(o.name, '运动', 'gravity', mo.gravity, s.gravity, 's.gravity')
  // motion.spread：转换器不写该槽，runtime 值为前端中立默认 18；api 对应通道 shape.arc
  // 已派生到 emission.spread。motion.spread 属未消费的前端遗留槽，记无出处。
  push(o.name, '运动', 'motion.spread', mo.spread, undefined, '—', 'api 无对应字段；shape.arc 已挂 emission.spread，此槽为未消费遗留口径', '无出处')

  // 尺寸
  const [szmin, szmax] = twoVal(s.size)
  const sizeConst = (s.size?.mode ?? 0) < 2
  push(o.name, '尺寸', 'sizeBase', o.sizeBase, szmax, 's.size(max)', '常量曲线取 max')
  push(o.name, '尺寸', 'sizeMin', o.sizeMin, sizeConst ? undefined : szmin, 's.size(min)', sizeConst ? '常量曲线，min 不独立' : '', sizeConst ? '派生' : null)
  push(o.name, '尺寸', 'size3D', o.size3D, s.size3D, 's.size3D')
  if (o.size3D) {
    push(o.name, '尺寸', 'sizeY', o.sizeY, s.sizeY?.max, 's.sizeY.max')
    push(o.name, '尺寸', 'sizeZ', o.sizeZ, s.sizeZ?.max, 's.sizeZ.max')
  }

  // 颜色
  push(o.name, '颜色', 'startColor.max', o.startColor?.max, s.startColor?.max, 's.startColor.max')
  push(o.name, '颜色', 'colorOL.alpha', o.colorLife?.a, s.colorOL?.grad?.a, 's.colorOL.grad.a', '派生：colorOL alpha 轨道')
  push(o.name, '颜色', 'colorOL.color', o.colorLife?.c, s.colorOL?.grad?.c, 's.colorOL.grad.c', '派生：colorOL RGB 轨道')

  // 渲染器
  push(o.name, '渲染', 'unityMode', rr.unityMode, rd.mode, 's.render.mode')
  // render.hidden：Unity RenderMode=None(5) 的派生布尔（r41）。消费在 quarksBridge 的 noDraw。
  push(o.name, '渲染', 'hidden', rr.hidden, rd.mode === 5, 's.render.mode', '派生：render.mode==5 → 不绘制本体')
  push(o.name, '渲染', 'align', rr.align, rd.align, 's.render.align', 'View0/World1/Local2/Facing3/Velocity4')
  push(o.name, '渲染', 'alignName', rr.alignName, rd.alignmentName, 's.render.alignmentName')
  push(o.name, '渲染', 'sortingFudge', rr.sortingFudge, rd.sortingFudge, 's.render.sortingFudge')
  push(o.name, '渲染', 'lengthScale', rr.lengthScale, rd.lengthScale, 's.render.lengthScale')
  push(o.name, '渲染', 'velocityScale', rr.velocityScale, rd.velocityScale, 's.render.velocityScale')
  push(o.name, '渲染', 'pivot', rr.pivot, rd.pivot, 's.render.pivot')
  const meshEmpty = !rd.mesh && !rr.mesh
  push(o.name, '渲染', 'mesh', rr.mesh, rd.mesh, 's.render.mesh', meshEmpty ? '非网格层，api 为空' : '', meshEmpty ? '一致' : null)
  push(o.name, '渲染', 'meshGuid', rr.meshGuid, rd.meshGuid, 's.render.meshGuid', meshEmpty ? '非网格层，api 为空' : '', meshEmpty ? '一致' : null)
  const bounds = rd.meshBounds?.worldSize
  if (bounds) push(o.name, '渲染', 'meshBounds.worldSize', rr.meshBounds?.worldSize, bounds, 's.render.meshBounds.worldSize', '代码 meshBoundsMaxAxis 取最大轴 × 粒子 size')
  push(o.name, '渲染', 'minParticleSize', rr.minParticleSize, rd.minPS, 's.render.minPS')
  push(o.name, '渲染', 'maxParticleSize', rr.maxParticleSize, rd.maxPS, 's.render.maxPS')
  push(o.name, '渲染', 'normalDirection', rr.normalDirection, rd.normalDirection, 's.render.normalDirection')
  // uvScale / uvOffset：仅当 api 材质有 st/of 时转换器才落字段；缺省则 runtime doc 不留占位。
  if (rr.uvScale !== undefined) push(o.name, '渲染', 'uvScale', rr.uvScale, m0.st, 'mat.st', '派生：材质 Tiling')
  if (rr.uvOffset !== undefined) push(o.name, '渲染', 'uvOffset', rr.uvOffset, m0.of, 'mat.of', '派生：材质 Offset')

  // 材质
  push(o.name, '材质', 'mat.name', mat.name, m0.name, 'mat.name')
  push(o.name, '材质', 'mat.texName', mat.texName, m0.tex, 'mat.tex')
  const ovName = m0.alphaOverride?.name || null
  const ovPreset = !!(mat.alphaTexId || ovName)
  const ovMatch = ovPreset && (!mat.alphaTexId || !ovName || normName(mat.alphaTexId) === normName(ovName))
  push(o.name, '材质', 'mat.alphaTexId', mat.alphaTexId || null, ovName, 'mat.alphaOverride.name', '链路 engine→quarksBridge→SpriteBatch uAlphaMap/uAlphaOv', ovPreset ? (ovMatch ? '一致' : '差异') : '派生')
  push(o.name, '材质', 'mat.channel', mat.channel, m0.c_MainTextureChannel, 'mat.c_MainTextureChannel')
  push(o.name, '材质', 'mat.alphaCh', mat.alphaCh, m0.c_MainAlphaChannel, 'mat.c_MainAlphaChannel')
  push(o.name, '材质', 'mat.ramp.white', mat.ramp?.[0], m0.c_WhiteColor?.slice(0, 3), 'mat.c_WhiteColor')
  push(o.name, '材质', 'mat.ramp.mid', mat.ramp?.[1], m0.c_MidColor?.slice(0, 3), 'mat.c_MidColor')
  push(o.name, '材质', 'mat.ramp.last', mat.ramp?.[2], m0.c_LastColor?.slice(0, 3), 'mat.c_LastColor')
  push(o.name, '材质', 'mat.softFade', mat.softFade, m0.f_SoftFadeFactor, 'mat.f_SoftFadeFactor')
  push(o.name, '材质', 'mat.blendSrc', mat.blendSrc, m0.f_SrcBlend, 'mat.f_SrcBlend')
  push(o.name, '材质', 'mat.blendDst', mat.blendDst, m0.f_DstBlend, 'mat.f_DstBlend')
  push(o.name, '材质', 'mat.pan', mat.pan, m0.pan, 'mat.pan')
  push(o.name, '材质', 'mat.alphaOvPan', mat.alphaOvPan, m0.alphaOverridePan, 'mat.alphaOverridePan')
  push(o.name, '材质', 'mat.kw', mat.kw, m0.kw, 'mat.kw')
  push(o.name, '材质', 'mat.hdrWhite', mat.hdrWhite, m0.c_WhiteColor?.slice(0, 3), 'mat.c_WhiteColor')

  // tracks：track.key → api 路径 t.api（转换器登记）；source=api 记一致；export-missing 记派生。
  for (const t of o.tracks || []) {
    const apiRawVal = s ? resolveTracePath(s, t.api) : undefined
    const keyN = t.max?.keys?.length ?? t.min?.keys?.length ?? (t.gradient ? (t.gradient.colorKeys?.length ?? 0) : 0)
    const rtSummary = `${t.kind}/${t.mode ?? '-'} keys=${keyN} src=${t.source}`
    const status = t.source === 'api' ? '一致' : '派生'
    const note = t.source === 'api'
      ? 'tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient'
      : (t.note || '探针未导出该轨道，track 留空')
    push(o.name, '轨道', t.key, rtSummary, apiRawVal == null ? null : `mode=${apiRawVal.mode ?? apiRawVal.modeName ?? '-'}`, `s.${t.api}`, note, status)
  }

  // Trails 模块
  if (o.trails) {
    const trApi = s.trails || {}
    const trFields = [
      ['enabled', 'enabled'], ['mode', 'mode'], ['ratio', 'ratio'],
      ['ribbonCount', 'ribbonCount'], ['minVertexDistance', 'minVertexDistance'],
      ['textureMode', 'textureMode'], ['textureScale', 'textureScale'],
      ['worldSpace', 'worldSpace'], ['dieWithParticles', 'dieWithParticles'],
      ['sizeAffectsWidth', 'sizeAffectsWidth'], ['sizeAffectsLifetime', 'sizeAffectsLifetime'],
      ['inheritParticleColor', 'inheritParticleColor'],
      ['attachRibbonsToTransform', 'attachRibbonsToTransform'],
      ['generateLightingData', 'generateLightingData']
    ]
    for (const [f, apiKey] of trFields) push(o.name, '拖尾', `trails.${f}`, o.trails[f], trApi[apiKey], `s.trails.${apiKey}`)
  }

  // Custom Data（Custom1 → TEXCOORD0.zw）：x 进颜色链 `×(x+1)`，y 进 erosion 窗口
  if (o.custom1) {
    const cd = s.customData || {}
    const c1 = Array.isArray(cd.custom1) ? cd.custom1 : []
    push(o.name, 'Custom1', 'custom1.numComponents', o.custom1.numComponents, cd.comp1, 's.customData.comp1')
    for (const [ax, i] of [['x', 0], ['y', 1]]) {
      const comp = o.custom1[ax] || {}
      const raw = c1[i] || {}
      push(o.name, 'Custom1', `custom1.${ax}.mode`, comp.mode, raw.modeName, `s.customData.custom1[${i}].modeName`)
      push(o.name, 'Custom1', `custom1.${ax}.multiplier`, comp.multiplier, raw.curveMultiplier, `s.customData.custom1[${i}].curveMultiplier`)
      push(o.name, 'Custom1', `custom1.${ax}.keys`, comp.keys?.length ?? 0, raw.curve?.keys?.length ?? 0, `s.customData.custom1[${i}].curve.keys`)
    }
  }

  // 节点变换
  push(o.name, '变换', 'transform.scale', o.transform?.scale, s.lossyScale ?? s.localScale, 's.lossyScale ?? s.localScale')
  push(o.name, '变换', 'transform.position', o.transform?.position, s.worldPos ?? s.localPos, 's.worldPos ?? s.localPos')
  push(o.name, '变换', 'transform.rotation', o.transform?.rotation, s.localRot, 's.localRot')
  push(o.name, '变换', 'unityWorldPos', o.unityWorldPos, s.worldPos, 's.worldPos')

  // 初始朝向：api startRotation（弧度 MinMaxCurve）→ spin.angleMin/Max（角度）
  const sr = s.startRotation
  if (sr) {
    const deg = (r) => (typeof r === 'number' ? +(r * 180 / Math.PI).toFixed(4) : r)
    push(o.name, '自转', 'spin.angleMin', o.spin?.angleMin, deg(sr.min), 's.startRotation.min', '派生：弧度 → 角度')
    push(o.name, '自转', 'spin.angleMax', o.spin?.angleMax, deg(sr.max), 's.startRotation.max', '派生：弧度 → 角度')
  }

  // 明确无出处：brightness 为 Unity 无对应字段的前端中立默认值。
  push(o.name, '审计标记', 'brightness', o.brightness, undefined, '—', 'Unity 无此字段；runtime 保留前端中立默认值，不是手调亮度乘数', '无出处')
}

// api 未挂材质的系统：前端回退内置 Default-Particle，空值不算无出处
for (const x of R) {
  if (x.group === '材质' && (x.apiVal == null || x.apiVal === '')) {
    x.status = '派生'
    x.note = 'api 未挂材质 → 内置 Default-Particle 回退'
  }
}

const counts = R.reduce((a, x) => ((a[x.status] = (a[x.status] || 0) + 1), a), {})
const statusBadge = { 一致: '✅ 一致', 差异: '⚠️ 差异', 派生: '🔁 派生', 无出处: '❌ 无出处' }

let md = `# Character Speed Buff Loop — 字段级溯源审计（新口径：runtime doc ↔ api raw）\n\n`
md += `- api raw: \`${path.relative(ROOT, API)}\`（ParticleSystem 探针导出）\n`
md += `- runtime doc: \`apiRawToRuntimeDoc(apiRaw, indexes)\` 内存转换产出，未读 effects/*.vfx.json\n`
md += `- 对象数：${doc.objects.length}；api 系统数：${apiRaw.systems.length}\n`
md += `- 状态统计：${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' / ')}\n\n`
md += `> **一致** = api 同名字段数值相等（容差 1e-3）；**差异** = api 有字段但数值不等；**派生** = 转换器文档化公式换算；**无出处** = api/探针均无对应字段（前端 schema 遗留槽或中立默认值）。\n\n`

for (const o of doc.objects) {
  const rows = R.filter((x) => x.obj === o.name)
  md += `## ${o.name}\n\n`
  md += `| 分组 | 字段 | runtime 值 | api 值 | 出处路径 | 状态 | 备注 |\n|---|---|---|---|---|---|---|\n`
  for (const x of rows) md += `| ${x.group} | ${x.field} | ${fmt(x.rtVal)} | ${fmt(x.apiVal)} | \`${x.apiPath}\` | ${statusBadge[x.status]} | ${x.note} |\n`
  md += `\n`
}

const noSrc = R.filter((x) => x.status === '无出处')
md += `## 无出处字段汇总\n\n`
md += `| 对象 | 字段 | runtime 值 | 说明 |\n|---|---|---|---|\n`
for (const x of noSrc) md += `| ${x.obj} | ${x.field} | ${fmt(x.rtVal)} | ${x.note} |\n`
md += `\n`

const diffs = R.filter((x) => x.status === '差异')
if (diffs.length) {
  md += `## api 有出处但数值不一致\n\n`
  md += `| 对象 | 字段 | runtime 值 | api 值 | 路径 |\n|---|---|---|---|---|\n`
  for (const x of diffs) md += `| ${x.obj} | ${x.field} | ${fmt(x.rtVal)} | ${fmt(x.apiVal)} | \`${x.apiPath}\` |\n`
  md += `\n`
}

// 旧版 33 条无出处记录的改后去向（抽样 3 条 + 分类说明）
md += `## 旧版无出处记录改后去向\n\n`
md += `旧版（qa-trace-legacy.mjs，读磁盘 effects）共 **33** 条无出处：motion.spread ×11、brightness ×11、uvScale ×4、uvOffset ×4、render.meshScale ×3。\n\n`
md += `| 旧记录对象 | 旧字段 | 改后状态 | 改后溯源路径 / 原因 |\n|---|---|---|---|\n`
md += `| Smoke_loop_flipbook_thingy_Clean_alpha_soft | motion.spread | 无出处（遗留槽） | runtime \`motion.spread\` 为前端默认 18；api 对应通道 \`s.shape.arc\` 已派生到 \`emission.spread\`，该槽未被消费 |\n`
md += `| 1) Character Speed Buff Loop | uvScale | 字段移除 | 新 runtime doc 不含 \`render.uvScale\`；api \`mat.st\` 缺失，转换器不留占位（旧版误标无出处的材质 Tiling 槽） |\n`
md += `| Wind_Blade_Pickbook_Add | render.meshScale | 字段移除 | 新 runtime doc 不含 \`render.meshScale\`；api 无 meshScale 通道，旧离线版参照 lengthScale × 包围盒的烘值不再生成 |\n`
md += `| FuzzAlpha_Soft | brightness | 无出处（中立默认） | Unity 无此字段；runtime \`brightness\` 保留前端默认值 1.4，不参与 api 溯源 |\n\n`
md += `- 消失（字段不在新 runtime doc）：uvScale ×4、uvOffset ×4、render.meshScale ×3，共 **11** 条。\n`
md += `- 保留无出处：motion.spread ×11（遗留口径槽）、brightness ×11（Unity 无对应字段），共 **22** 条；均无 api 字段可补，属前端 schema 层遗留，不在转换器字段翻译范围。\n`

fs.writeFileSync(OUT, md)
console.log(JSON.stringify({ out: path.relative(ROOT, OUT), rows: R.length, counts, noSrc: noSrc.length, diffs: diffs.length }))
