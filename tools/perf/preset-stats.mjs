// 离线统计 effects/*.vfx.json 规模：对象数、粒子数、唯一贴图 URL 与磁盘字节、
// 网格引用、轨道/关键帧数量。用于挑选大/中/小三个基准 preset。
// 用法: node tools/perf/preset-stats.mjs [slug]   (不带 slug 输出全量排序表)
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve('public/unity-presets')
const EFF = path.join(ROOT, 'effects')
const TEX = path.join(ROOT, 'textures')

function texFileSize(u) {
  if (!u || !u.startsWith('/unity-presets/textures/')) return null
  const p = path.join(TEX, decodeURIComponent(u.split('/').pop()))
  try { return fs.statSync(p).size } catch { return null }
}

function analyze(file) {
  const raw = fs.readFileSync(file, 'utf8')
  let doc
  try { doc = JSON.parse(raw) } catch { return null }
  const objs = doc.objects || []
  const texUrls = new Set()
  let meshRefs = []
  let keys = 0
  for (const o of objs) {
    const rid = o.render?.textureId
    const m = o.material?.textureId
    const push = (tid) => {
      const a = (doc.textures || []).find((t) => t.id === tid)
      if (a?.dataUrl) texUrls.add(a.dataUrl)
    }
    push(rid); push(m)
    if (o.render?.meshAsset || o.render?.meshGuid) meshRefs.push(o.render.meshGuid || o.render.meshAsset)
  }
  for (const t of doc.textures || []) if (t.dataUrl) texUrls.add(t.dataUrl)
  for (const tr of doc.tracks || []) keys += (tr.keys || []).length
  let texBytes = 0, missing = 0
  for (const u of texUrls) { const s = texFileSize(u); if (s == null) missing++; else texBytes += s }
  return {
    slug: path.basename(file, '.vfx.json'),
    jsonBytes: Buffer.byteLength(raw, 'utf8'),
    objects: objs.length,
    particles: objs.filter((o) => o.kind === 'particles').length,
    models: objs.filter((o) => o.kind === 'model').length,
    textures: texUrls.size,
    texBytes,
    texMissing: missing,
    meshes: meshRefs.length,
    tracks: (doc.tracks || []).length,
    keys,
    hidden: objs.filter((o) => o.visible === false).length
  }
}

const target = process.argv[2]
const files = fs.readdirSync(EFF).filter((f) => f.endsWith('.vfx.json'))
const rows = []
for (const f of files) { const r = analyze(path.join(EFF, f)); if (r) rows.push(r) }

if (target) {
  const r = rows.find((x) => x.slug === target)
  console.log(JSON.stringify(r, null, 2))
  process.exit(0)
}

rows.sort((a, b) => b.jsonBytes - a.jsonBytes)
const cols = ['slug', 'jsonBytes', 'objects', 'particles', 'textures', 'texBytes', 'meshes', 'tracks', 'keys', 'hidden']
const fmt = (r) => cols.map((c) => String(r[c])).join('\t')
console.log(cols.join('\t'))
console.log('--- top 8 ---')
rows.slice(0, 8).forEach((r) => console.log(fmt(r)))
console.log('--- bottom 8 ---')
rows.slice(-8).forEach((r) => console.log(fmt(r)))

// 中等档：按 jsonBytes 排序取中位数附近
const mid = rows[Math.floor(rows.length / 2)]
console.log('--- median ---')
console.log(fmt(mid))
