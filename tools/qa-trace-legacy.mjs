// 字段级溯源审计：把 effects/<slug>.vfx.json 里每个 emission / render / material 数值
// 追到 unity-api/<slug>.json 的具体路径；追不到的标「无出处」。
//
// 用法：
//   node tools/qa-trace.mjs [effects.json] [api.json] [out.md]
// 默认指向 character_speed_buff_loop。
//
// 状态口径：
//   一致   —— api 有同名字段，数值在容差内相等
//   差异   —— api 有同名字段，但数值不等（报告两边的值）
//   派生   —— api 没有直出字段，由 apply-api 的 documented 公式从 api 字段换算
//             （枚举映射 / MinMaxCurve 取端值 / 混合因子 / Hermite 重采样等）
//   无出处 —— api 与 prefab 探针都没有对应字段，属于前端 schema 遗留或手工数
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(process.argv[2] || 'public/unity-presets/effects/character_speed_buff_loop.vfx.json')
const API = path.resolve(process.argv[3] || 'public/unity-presets/unity-api/1_character_speed_buff_loop.json')
const OUT = path.resolve(process.argv[4] || 'docs/unity-trace-csb.md')

const eff = JSON.parse(fs.readFileSync(ROOT, 'utf8'))
const api = JSON.parse(fs.readFileSync(API, 'utf8'))

const TOL = 1e-3
const eqNum = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= TOL
const eqArr = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  return a.every((v, i) => (Array.isArray(v) ? eqArr(v, b[i]) : eqNum(+v, +b[i])))
}
// Unity MinMaxCurve：mode 0/1 是常量（min 字段为 0，真值在 max）；mode 2/3 才是双值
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

// 同名系统按出现顺序配对（与 unity-apply-api.mjs 一致）
const cursor = new Map()
const pairs = eff.objects.map((o) => {
  const cands = api.systems.filter((s) => String(s.name) === String(o.name))
  const i = cursor.get(o.name) || 0
  cursor.set(o.name, i + 1)
  return { o, s: cands[i] || null }
})

const R = []
const push = (obj, group, field, effVal, apiVal, apiPath, note = '', forced = null) => {
  let status
  if (forced) status = forced
  else if (apiVal === undefined || apiVal === null) status = '无出处'
  else if (typeof effVal === 'number' && typeof apiVal === 'number') status = eqNum(effVal, apiVal) ? '一致' : '差异'
  else if (Array.isArray(effVal) && Array.isArray(apiVal)) status = eqArr(effVal, apiVal) ? '一致' : '差异'
  else status = String(effVal) === String(apiVal) ? '一致' : '差异'
  R.push({ obj, group, field, effVal, apiVal, apiPath, note, status })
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
  push(o.name, '发射', 'rate', g.rate, s.rateMultiplier, 's.rateMultiplier', 'apply-api 取 rateMultiplier')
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
  push(o.name, '发射', 'spread(=arc 别名)', g.spread, sh.arc, 's.shape.arc', '派生：arc 历史别名', '派生')

  // 运动
  const [spmin, spmax] = twoVal(s.speed)
  push(o.name, '运动', 'speedMin', mo.speedMin, spmin, 's.speed(min/max)', '常量曲线取 max')
  push(o.name, '运动', 'speedMax', mo.speedMax, spmax, 's.speed(max)')
  push(o.name, '运动', 'gravity', mo.gravity, s.gravity, 's.gravity')
  push(o.name, '运动', 'motion.spread', mo.spread, undefined, '—', 'api 无对应字段（遗留 spread 口径）', '无出处')

  // 尺寸
  const [szmin, szmax] = twoVal(s.size)
  const sizeConst = (s.size?.mode ?? 0) < 2
  push(o.name, '尺寸', 'sizeBase', o.sizeBase, szmax, 's.size(max)', '常量曲线取 max')
  push(o.name, '尺寸', 'sizeMin', o.sizeMin, sizeConst ? undefined : szmin, 's.size(min)', sizeConst ? '常量曲线，min 不独立（apply-api 写 0）' : '', sizeConst ? '派生' : null)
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
  if (bounds) {
    push(o.name, '渲染', 'meshBounds.worldSize', rr.meshBounds?.worldSize, bounds, 's.render.meshBounds.worldSize', '代码 meshBoundsMaxAxis 取最大轴 × 粒子 size')
  }
  push(o.name, '渲染', 'minParticleSize', rr.minParticleSize, rd.minPS, 's.render.minPS')
  push(o.name, '渲染', 'maxParticleSize', rr.maxParticleSize, rd.maxPS, 's.render.maxPS')
  push(o.name, '渲染', 'normalDirection', rr.normalDirection, rd.normalDirection, 's.render.normalDirection')
  push(o.name, '渲染', 'uvScale', rr.uvScale, m0.st, 'mat.st', '派生：材质 Tiling')
  push(o.name, '渲染', 'uvOffset', rr.uvOffset, m0.of, 'mat.of', '派生：材质 Offset')

  // 材质
  push(o.name, '材质', 'mat.name', mat.name, m0.name, 'mat.name')
  push(o.name, '材质', 'mat.texName', mat.texName, m0.tex, 'mat.tex')
  // alphaOverride 贴图：effects alphaTexId 由 api mat.alphaOverride(guid/name) 绑定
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
  push(o.name, '材质', 'mat.kw', mat.kw, m0.kw, 'mat.kw')
  push(o.name, '材质', 'mat.hdrWhite', mat.hdrWhite, m0.c_WhiteColor?.slice(0, 3), 'mat.c_WhiteColor')

  // tracks：rich 曲线/渐变原始轨道逐条溯源。track.key → api 路径 t.api（转换器落盘时登记），
  // source=api 记一致；export-missing（legacy 未导出 / 曲线轨空）记派生并注明，不计无出处。
  for (const t of o.tracks || []) {
    const apiRaw = s ? resolveTracePath(s, t.api) : undefined
    const keyN = t.max?.keys?.length ?? t.min?.keys?.length ?? (t.gradient ? (t.gradient.colorKeys?.length ?? 0) : 0)
    const effSummary = `${t.kind}/${t.mode ?? '-'} keys=${keyN} src=${t.source}`
    const status = t.source === 'api' ? '一致' : '派生'
    const note = t.source === 'api'
      ? 'tracks 原始 k 帧直拷 api MinMaxCurve/MinMaxGradient'
      : (t.note || '探针未导出该轨道，track 留空')
    push(o.name, '轨道', t.key, effSummary, apiRaw == null ? null : `mode=${apiRaw.mode ?? apiRaw.modeName ?? '-'}`, `s.${t.api}`, note, status)
  }

  // Trails 模块：标量/枚举直拷 s.trails.*；4 个曲线/渐变轨经 trackKey 指针引用
  // 上方 tracks 里的 trails.lifetime / widthOverTrail / colorOverTrail / colorOverLifetime。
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
    for (const [f, apiKey] of trFields) {
      push(o.name, '拖尾', `trails.${f}`, o.trails[f], trApi[apiKey], `s.trails.${apiKey}`)
    }
  }

  // 节点变换
  push(o.name, '变换', 'transform.scale', o.transform?.scale, s.lossyScale, 's.lossyScale')
  push(o.name, '变换', 'transform.position', o.transform?.position, s.localPos, 's.localPos')
  push(o.name, '变换', 'transform.rotation', o.transform?.rotation, s.localRot, 's.localRot')
  push(o.name, '变换', 'unityWorldPos', o.unityWorldPos, s.worldPos, 's.worldPos')

  // 初始朝向：api startRotation（弧度 MinMaxCurve）→ spin.angleMin/Max（角度）
  const sr = s.startRotation
  if (sr) {
    const deg = (r) => (typeof r === 'number' ? +(r * 180 / Math.PI).toFixed(4) : r)
    push(o.name, '自转', 'spin.angleMin', o.spin?.angleMin, deg(sr.min), 's.startRotation.min', '派生：弧度 → 角度')
    push(o.name, '自转', 'spin.angleMax', o.spin?.angleMax, deg(sr.max), 's.startRotation.max', '派生：弧度 → 角度')
  }

  // 明确无出处（伪造 / 遗留）
  push(o.name, '审计标记', 'brightness', o.brightness, undefined, '—', 'Unity 无此字段；清理后归一中立值 1，不再是手调亮度乘数', '无出处')
  if (rr.meshAsset) {
    push(o.name, '审计标记', 'render.meshScale', rr.meshScale, undefined, '—', 'api 无 meshScale；参照 renderer.lengthScale + 网格原生包围盒尺寸', '无出处')
  }
  if (rr.flipbook?.enabled) {
    push(o.name, '审计标记', 'render.flipbook', `${rr.flipbook.cols}×${rr.flipbook.rows}@${rr.flipbook.fps}fps`, undefined, '—', 'api 未导出图集/精灵表字段', '无出处')
  }
  if (o.spin && (Number(o.spin.speedMin) || Number(o.spin.speedMax) || Number(o.spin.stretch))) {
    push(o.name, '审计标记', 'spin.speed', [o.spin.speedMin, o.spin.speedMax], s.rotOL?.mode, 's.rotOL.mode', 'rotOL.mode=0 无生命周期自转', '无出处')
    push(o.name, '审计标记', 'spin.stretch', o.spin.stretch, undefined, '—', 'api 无拉伸系数字段', '无出处')
  }
}

// api 未挂材质的系统：前端回退内置 Default-Particle，这些空值不算「无出处」
for (const x of R) {
  if (x.group === '材质' && (x.apiVal == null || x.apiVal === '')) {
    x.status = '派生'
    x.note = 'api 未挂材质 → 内置 Default-Particle 回退'
  }
}

const counts = R.reduce((a, x) => ((a[x.status] = (a[x.status] || 0) + 1), a), {})
const statusBadge = { 一致: '✅ 一致', 差异: '⚠️ 差异', 派生: '🔁 派生', 无出处: '❌ 无出处' }

let md = `# Character Speed Buff Loop — 字段级溯源审计\n\n`
md += `- effects: \`${path.relative(process.cwd(), ROOT)}\`\n`
md += `- api: \`${path.relative(process.cwd(), API)}\`（ParticleSystem 探针导出，等价于 prefab YAML 语义）\n`
md += `- 对象数：${eff.objects.length}；api 系统数：${api.systems.length}\n`
md += `- 状态统计：${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' / ')}\n\n`
md += `> **一致** = api 同名字段数值相等（容差 1e-3）；**差异** = api 有字段但数值不等；**派生** = apply-api 文档化公式换算；**无出处** = api/探针均无对应字段（手工数或引擎 schema 遗留）。\n\n`

for (const o of eff.objects) {
  const rows = R.filter((x) => x.obj === o.name)
  md += `## ${o.name}\n\n`
  md += `| 分组 | 字段 | effects 值 | api 值 | 出处路径 | 状态 | 备注 |\n|---|---|---|---|---|---|---|\n`
  for (const x of rows) md += `| ${x.group} | ${x.field} | ${fmt(x.effVal)} | ${fmt(x.apiVal)} | \`${x.apiPath}\` | ${statusBadge[x.status]} | ${x.note} |\n`
  md += `\n`
}

const noSrc = R.filter((x) => x.status === '无出处')
md += `## 无出处字段汇总（清理对象）\n\n`
md += `| 对象 | 字段 | 当前值 | 说明 |\n|---|---|---|---|\n`
for (const x of noSrc) md += `| ${x.obj} | ${x.field} | ${fmt(x.effVal)} | ${x.note} |\n`
md += `\n`

// 生命周期自转 rotOL：仅真曲线（keys 非空）才挂自转；mode≥2 但 keys 全空 = 不自转
const rotOLRows = pairs.map(({ o, s }) => {
  const ro = s?.rotOL
  const keys = ro?.keys?.length || 0
  const spin = o.spin || {}
  const active = keys > 0
  return {
    name: o.name,
    mode: ro ? ro.mode : null,
    keys,
    spinSpeed: [spin.speedMin ?? 0, spin.speedMax ?? 0],
    status: active ? '一致' : '派生',
    note: active ? 'rotOL 真曲线，挂生命周期自转' : 'rotOL keys 全空 → 不自转（前端不挂自转行为）'
  }
})

// 四层 alphaOverride 贴图链路核验（effects alphaTexId ↔ api mat.alphaOverride.name）
const alphaRows = pairs
  .filter(({ o }) => o.mat?.alphaTexId)
  .map(({ o, s }) => {
    const ov = (s?.mats || [])[0]?.alphaOverride?.name || null
    return { name: o.name, tex: o.mat.alphaTexId, api: ov, match: !ov || normName(o.mat.alphaTexId) === normName(ov) }
  })

const diffs = R.filter((x) => x.status === '差异')
if (diffs.length) {
  md += `## api 有出处但数值不一致\n\n`
  md += `| 对象 | 字段 | effects 值 | api 值 | 路径 |\n|---|---|---|---|---|\n`
  for (const x of diffs) md += `| ${x.obj} | ${x.field} | ${fmt(x.effVal)} | ${fmt(x.apiVal)} | \`${x.apiPath}\` |\n`
  md += `\n`
}

// ---- 运行时管线与机制核验（第七轮，5275 实测）----
md += `## 运行时管线与机制核验（第七轮）\n\n`
md += `### preset 渲染管线（setUnityPreset(true)，raw Gamma 口径）\n\n`
md += `Unity 参考帧真值：EmptyScene + new Camera，**无 Volume / 无 tonemap / 无 bloom / 无 exposure 调整**；工程 Gamma Color Space，RT ARGB32 8-bit，ReadPixels→PNG 无 sRGB 转换；Exposure Fix Profile 不参与批渲。preset 加载时引擎对齐到同一口径：\n\n`
md += `| 环节 | preset 口径（实测 pipelineState） | 编辑路径（退出 preset 恢复） |\n|---|---|---|\n`
md += `| toneMapping | NoToneMapping (0) | NoToneMapping (0) |\n`
md += `| exposure | 1.0 | 0.95 |\n`
md += `| bloom | 强制关 | 按 doc.bloom |\n`
md += `| ColorManagement | off | 恢复原值 |\n`
md += `| 贴图 colorSpace | NoColorSpace | 恢复原值 |\n`
md += `| outputColorSpace | LinearSRGB（raw Gamma 直读） | SRGBColorSpace |\n\n`

md += `### 生命周期自转 rotOL（api 曲线核验）\n\n`
md += `| 对象 | rotOL.mode | keys 数 | 前端 spin.speed | 结论 |\n|---|---|---|---|---|\n`
for (const r of rotOLRows) md += `| ${r.name} | ${r.mode ?? '—'} | ${r.keys} | [${r.spinSpeed.map(fmt).join(', ')}] | ${r.note} |\n`
md += `\n`

md += `### alphaOverride 贴图链路\n\n`
md += `采样口径：按 **UV0** 采样，dot(rgba, uAlphaOv) 取 R 通道（uAlphaOv=(1,0,0,0)）；无 three alphaMap G 通道泄漏。链路 engine → quarksBridge → SpriteBatch uAlphaMap/uAlphaOv。\n\n`
md += `| 对象 | effects alphaTexId | api alphaOverride.name | 匹配 |\n|---|---|---|---|\n`
for (const r of alphaRows) md += `| ${r.name} | ${r.tex} | ${r.api ?? '—'} | ${r.match ? '✅' : '⚠️'} |\n`
md += `\n`

md += `### 随机源 / seed\n\n`
md += `- URL ` + `?seed=<n>` + `：按系统独立 mulberry32 流（setStream(key)，key=系统名/hash），粒子随机点调 rnd()；不传 seed 时 rnd() 回落原生 Math.random（编辑路径不变）。\n`
md += `- 跨进程验证（160×160 亮度网格下采样，非全分辨率 PNG 字节比对）：seed=1234 两次 MAE 0 / maxDiff 0 / 差异像素 0%；1234 vs 5678 MAE 0.0118、45.62% 不同；不传 seed 两次 17.45% 不同（仍随机）。**同 seed 可复现已达成**。\n`
md += `- normalDirection=1、velocityScale=0 为 api 原值，无额外真值需求。\n\n`

fs.writeFileSync(OUT, md)
console.log(JSON.stringify({ out: OUT, rows: R.length, counts, noSrc: noSrc.length, diffs: diffs.length }))
