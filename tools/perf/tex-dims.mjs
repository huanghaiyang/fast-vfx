// 离线读取 preset 引用贴图的 PNG IHDR 尺寸与磁盘字节，列出最大 topN。
// 用法: node tools/perf/tex-dims.mjs <slug> [topN]
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve('public/unity-presets')
const EFF = path.join(ROOT, 'effects')
const TEX = path.join(ROOT, 'textures')

function pngSize(buf) {
  // PNG: 8 字节签名 → IHDR chunk: length(4) type(4) width(4) height(4)
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
}

const slug = process.argv[2]
const topN = Number(process.argv[3] || 8)
const doc = JSON.parse(fs.readFileSync(path.join(EFF, `${slug}.vfx.json`), 'utf8'))
const urls = [...new Set((doc.textures || []).map((t) => t.dataUrl).filter(Boolean))]
const rows = []
for (const u of urls) {
  const file = decodeURIComponent(u.split('/').pop())
  const p = path.join(TEX, file)
  let bytes = 0, dim = null, missing = false
  try {
    const st = fs.statSync(p)
    bytes = st.size
    dim = pngSize(fs.readFileSync(p))
  } catch { missing = true }
  rows.push({ file, bytes, w: dim?.w ?? 0, h: dim?.h ?? 0, missing })
}
rows.sort((a, b) => b.bytes - a.bytes)
console.log(`# ${slug}  引用贴图 ${rows.length} 张, 合计 ${(rows.reduce((s, r) => s + r.bytes, 0) / 1048576).toFixed(2)} MB`)
for (const r of rows.slice(0, topN)) {
  console.log(`${(r.bytes / 1024).toFixed(1).padStart(9)} KB  ${r.w}x${r.h}  ${r.file}`)
}
const big = rows.filter((r) => r.w >= 2048 || r.h >= 2048)
console.log(`≥2048 边长: ${big.length} 张`)
