// 把 textures-index.json 里的 Unity 导入设置（sRGB / 法线 / wrap）写进每个预设的 textures 条目。
// 只动贴图条目的元数据，不碰粒子/材质参数，避免覆盖单特效的手工修正。
//
// 用法：node tools/unity-texture-meta.mjs public/unity-presets
import fs from 'node:fs'
import path from 'node:path'

const root = process.argv[2] || 'public/unity-presets'
const idxPath = path.join(root, 'textures-index.json')
if (!fs.existsSync(idxPath)) {
  console.error('缺少 textures-index.json，先跑 python tools/unity-sync-textures.py')
  process.exit(1)
}
const idx = JSON.parse(fs.readFileSync(idxPath, 'utf8')).textures || {}
const effDir = path.join(root, 'effects')
const files = fs.readdirSync(effDir).filter((f) => f.endsWith('.json'))

let touched = 0
let texEntries = 0
let added = 0

const texIdOf = (name) =>
  'tex_u_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')

function entryFor(id) {
  const isMask = id.startsWith('mask_')
  const name = id.replace(/^(mask_)?tex_u_/, '')
  const meta = idx[name]
  if (isMask) {
    return {
      id,
      name: name + '_mask',
      gen: '',
      params: { seed: 1, contrast: 1, softness: 0.5 },
      dataUrl: '/unity-presets/textures/' + encodeURIComponent(id) + '.png',
      srgb: true,
      normal: false,
      clamp: false
    }
  }
  if (!meta) return null
  return {
    id,
    name,
    gen: '',
    params: { seed: 1, contrast: 1, softness: 0.5 },
    dataUrl: '/unity-presets/' + meta.file.split('/').map(encodeURIComponent).join('/'),
    srgb: meta.srgb !== false,
    normal: !!meta.normal,
    clamp: meta.wrap === 'clamp'
  }
}

for (const f of files) {
  const p = path.join(effDir, f)
  const eff = JSON.parse(fs.readFileSync(p, 'utf8'))
  let dirty = false
  eff.textures = eff.textures || []
  for (const t of eff.textures) {
    const meta = idx[t.name]
    if (!meta) continue
    const want = {
      srgb: meta.srgb !== false,
      normal: !!meta.normal,
      clamp: meta.wrap === 'clamp',
      dataUrl: '/unity-presets/' + meta.file.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/')
    }
    for (const [k, v] of Object.entries(want)) {
      if (t[k] !== v) {
        t[k] = v
        dirty = true
      }
    }
    texEntries++
  }

  // 材质里引用了但 textures[] 里没有的贴图（_AlphaOverride / _DetailNoise / 主贴图）补齐条目，
  // 否则前端只能回退到内置近似贴图 —— 用户明确禁止这种回退。
  const wanted = new Set()
  for (const o of eff.objects || []) {
    const m = o.mat
    if (!m) continue
    for (const k of ['textureId', 'alphaTexId', 'distortTexId']) {
      if (m[k]) wanted.add(m[k])
    }
  }
  for (const id of wanted) {
    if (eff.textures.some((t) => t.id === id)) continue
    const entry = entryFor(id)
    if (!entry) continue
    eff.textures.push(entry)
    dirty = true
    added++
  }

  if (dirty) {
    fs.writeFileSync(p, JSON.stringify(eff, null, 2))
    touched++
  }
}
console.log(JSON.stringify({ files: files.length, touched, texEntries, added }))
