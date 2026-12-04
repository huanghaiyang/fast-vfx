// 全量盘点 unity-api 预设里的 Unity 内置贴图引用。
//
// 口径（只认定内置，不把库内贴图误判为内置）：
//   1. GUID 全 0：/^0{32}$/ —— Unity 空贴图/缺失槽；
//   2. GUID 内置附加资源：/^0{16}f000000000000000$/ —— Default-Particle 等内置 extra 资源；
//   3. 名字命中内置注册表，或以 `Default-` 开头（Default-White/Black/Gray/NormalMap/CubeMap/...）。
//
// 扫描槽位：裸名 m.tex、m.mainTex / alphaOverride / detailNoise / detailMask，以及
// texSlots.*（_MainTex / _AlphaOverride / _DetailNoise / _DetailMask / unity_Lightmaps / ...）。
//
// 用法：node tools/unity-builtin-probe.mjs [presetsRoot]
// 产出：docs/unity-probe/builtin-textures.json（相对 presetsRoot 定位 docs 目录）。
import fs from 'node:fs'
import path from 'node:path'

const root = process.argv[2] || 'public/unity-presets'
const apiDir = path.join(root, 'unity-api')
const docsDir = path.resolve(root, '..', '..', 'docs', 'unity-probe')
const outFile = path.join(docsDir, 'builtin-textures.json')

// Unity 内置贴图名注册表（Resources.GetBuiltinResource / GetBuiltinExtraResource 可取名）。
const BUILTIN_NAMES = new Set([
  'Default-Particle',
  'Default-White',
  'Default-Black',
  'Default-Gray',
  'Default-NormalMap',
  'Default-CubeMap',
  'Default-Diffuse',
  'Default-Bump',
  'Default-Custom'
])

const RE_ZERO_GUID = /^0{32}$/
const RE_BUILTIN_EXTRA_GUID = /^0{16}f000000000000000$/

function guidPattern(guid) {
  if (!guid) return null
  if (RE_ZERO_GUID.test(guid)) return 'allZero'
  if (RE_BUILTIN_EXTRA_GUID.test(guid)) return 'builtinExtra'
  return null
}

function isBuiltinName(name) {
  if (!name) return false
  if (BUILTIN_NAMES.has(name)) return true
  return name.startsWith('Default-')
}

function classify(ref) {
  if (!ref || typeof ref !== 'object') return null
  const guid = ref.guid ? String(ref.guid) : null
  const name = ref.name ? String(ref.name) : null
  const pat = guidPattern(guid)
  if (pat || isBuiltinName(name)) return { name: name || '(unnamed)', guid, pattern: pat }
  return null
}

const files = fs.readdirSync(apiDir).filter((x) => x.endsWith('.json'))

// 按内置名聚合
const grouped = new Map()
// 槽位审计：每个槽键的总引用数 / 其中内置数
const slotAudit = new Map()
// 非内置的特殊名登记（None / White 等库内贴图，避免误判）
const bareSpecial = new Map()

function auditSlot(slot, builtin) {
  const a = slotAudit.get(slot) || { refs: 0, builtinRefs: 0, builtinNames: [] }
  a.refs++
  if (builtin) {
    a.builtinRefs++
    if (builtin && !a.builtinNames.includes(builtin.name)) a.builtinNames.push(builtin.name)
  }
  slotAudit.set(slot, a)
}

for (const f of files) {
  let api
  try {
    api = JSON.parse(fs.readFileSync(path.join(apiDir, f), 'utf8'))
  } catch {
    continue
  }
  const preset = f.replace('.json', '')
  for (const s of api.systems || []) {
    const system = s.name || ''
    for (const m of s.mats || []) {
      if (!m) continue

      // 裸名 m.tex（探针旧格式，只带名字不带 guid）
      if (typeof m.tex === 'string' && m.tex.trim()) {
        const name = m.tex.trim()
        const builtin = isBuiltinName(name) ? { name, guid: null, pattern: null } : null
        auditSlot('tex', builtin)
        if (builtin) pushSlot(builtin, preset, system, 'tex', null)
        else if (['None', 'White', 'Black', 'Gray'].includes(name)) {
          bareSpecial.set(name, (bareSpecial.get(name) || 0) + 1)
        }
      }

      const objectSlots = [
        ['mainTex', m.mainTex],
        ['alphaOverride', m.alphaOverride],
        ['detailNoise', m.detailNoise],
        ['detailMask', m.detailMask]
      ]
      for (const [slot, ref] of objectSlots) {
        if (ref == null) continue
        const builtin = classify(ref)
        auditSlot(slot, builtin)
        if (builtin) pushSlot(builtin, preset, system, slot, ref.guid ?? null)
      }
      for (const [slot, ref] of Object.entries(m.texSlots || {})) {
        if (ref == null) continue
        const builtin = classify(ref)
        auditSlot(slot, builtin)
        if (builtin) pushSlot(builtin, preset, system, slot, ref.guid ?? null)
      }
    }
  }

  function pushSlot(builtin, preset, system, slot, guid) {
    const key = builtin.name
    if (!grouped.has(key)) {
      grouped.set(key, {
        name: key,
        guid: builtin.guid,
        guidPattern: builtin.pattern,
        guids: [],
        slots: [],
        count: 0,
        fileCount: 0,
        _files: new Set()
      })
    }
    const g = grouped.get(key)
    if (guid && !g.guids.includes(guid)) g.guids.push(guid)
    g.slots.push({ preset, system, slot, guid: guid ?? null })
    g.count++
    g._files.add(preset)
    g.fileCount = g._files.size
  }
}

const builtin = [...grouped.values()].map((g) => {
  const { _files, guid, ...rest } = g
  const primaryGuid = g.guids[0] || null
  rest.guid = primaryGuid
  rest.guidPattern = primaryGuid ? guidPattern(primaryGuid) : g.guidPattern
  return rest
})

// 槽位审计补充登记：探针未导出到 api 的槽位（panning 向量等）
const slotAuditOut = Object.fromEntries([...slotAudit.entries()].map(([k, v]) => [k, v]))
slotAuditOut._AlphaOverridePanning = {
  refs: 0,
  builtinRefs: 0,
  note: '_AlphaOverridePanning 是 panning 向量（非贴图槽），探针未导出到 api；本批预设真值 (0,0,0,0)，见 unity-semantics-map.md §8。'
}
slotAuditOut._DetailMask = slotAuditOut._DetailMask || {
  refs: 0,
  builtinRefs: 0,
  note: '全库 detailMask / _DetailMask 槽位均为 null，无内置引用。'
}

const report = {
  meta: {
    generatedAt: new Date().toISOString(),
    apiDir: path.relative(process.cwd(), apiDir).replace(/\\/g, '/'),
    scannedFiles: files.length,
    rules: {
      allZeroGuid: RE_ZERO_GUID.source,
      builtinExtraGuid: RE_BUILTIN_EXTRA_GUID.source,
      builtinNamePrefix: 'Default-',
      builtinNameRegistry: [...BUILTIN_NAMES]
    }
  },
  builtin,
  slotAudit: slotAuditOut,
  nonBuiltinNames: [...bareSpecial.entries()].map(([name, count]) => ({
    name,
    count,
    note: '库内贴图（textures/ 下有同名 PNG），不是 Unity 内置贴图；不进 builtin/ 导出目录。'
  }))
}

fs.mkdirSync(docsDir, { recursive: true })
fs.writeFileSync(outFile, JSON.stringify(report, null, 2))
console.log(JSON.stringify({
  outFile,
  scannedFiles: files.length,
  builtinEntries: builtin.length,
  builtinSlotRefs: builtin.reduce((n, b) => n + b.count, 0),
  names: builtin.map((b) => b.name)
}))
