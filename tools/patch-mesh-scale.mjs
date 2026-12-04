// 把 unity-api 的 renderer.lengthScale 写回 effects 的 render.meshScale（mesh 模式）
// Unity: mesh 粒子最终尺度 ≈ size × lengthScale（lengthScale 沿网格长度轴拉伸，这里先做等比近似）
// 用法: node tools/patch-mesh-scale.mjs [--dry]
import fs from 'node:fs'
import path from 'node:path'

const ROOT = '.'
const API = path.join(ROOT, 'public/unity-presets/unity-api')
const FX = path.join(ROOT, 'public/unity-presets/effects')
const DRY = process.argv.includes('--dry')

const norm = (s) =>
  String(s || '')
    .replace(/\.prefab$/i, '')
    .replace(/^\s*\d+\)\s*/, '')
    .replace(/^\s*\d+\s*[_\-.]\s*/, '')
    .replace(/[^a-z0-9]+/gi, '')
    .toLowerCase()

// api 索引：prefab 名 -> systems
const byName = new Map()
for (const f of fs.readdirSync(API)) {
  if (!f.endsWith('.json')) continue
  let j
  try {
    j = JSON.parse(fs.readFileSync(path.join(API, f), 'utf8'))
  } catch {
    continue
  }
  const p = (j.prefab || '').replace(/\\/g, '/')
  const nm = norm(path.basename(p))
  if (!byName.has(nm)) byName.set(nm, j.systems || [])
  byName.set(norm(f.replace(/\.json$/, '')), j.systems || [])
}

let files = 0, objs = 0, changed = 0, missed = 0
for (const f of fs.readdirSync(FX)) {
  if (!f.endsWith('.vfx.json')) continue
  const doc = JSON.parse(fs.readFileSync(path.join(FX, f), 'utf8'))
  const systems = byName.get(norm(doc.name)) || byName.get(norm(f.replace(/\.vfx\.json$/, '')))
  if (!systems) { missed++; continue }
  let c = 0
  for (const o of doc.objects || []) {
    if (!o.render || !o.render.meshAsset) continue
    objs++
    const s =
      systems.find((x) => x.name === o.name) ||
      systems.find((x) => norm(x.name) === norm(o.name))
    const len = s && s.render ? Number(s.render.lengthScale) : 0
    if (!len || len === 1) continue
    if (o.render.meshScale === len) continue
    o.render.meshScale = len
    c++
  }
  if (c) {
    changed += c
    files++
    if (!DRY) fs.writeFileSync(path.join(FX, f), JSON.stringify(doc, null, 2))
  }
}
console.log(`${DRY ? '[dry] ' : ''}files=${files} meshObjs=${objs} scaled=${changed} noApi=${missed}`)
