#!/usr/bin/env node
/** 合并 unity-yaml-dump.py 的分片输出（--of=N --shard=i）为单个 unity-dump.json */
import fs from 'node:fs'
import path from 'node:path'

const dir = path.resolve(process.argv[2] || '.vfx/dump-yaml')
const out = path.join(dir, 'unity-dump.json')
const files = fs.readdirSync(dir).filter((f) => /^unity-dump\.shard\d+\.json$/.test(f)).sort()
if (!files.length) {
  console.error('没有找到 shard 文件')
  process.exit(1)
}
const merged = { generator: 'fastvfx-unity-yaml-dump', version: 1, name: '', source: '', textures: [], meshes: [], particles: [], animations: [], warnings: [] }
const seenTex = new Set()
for (const f of files) {
  // Unity YAML 里偶尔出现 Infinity/NaN，Python 会原样写进 JSON，Node 不认
  const raw = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\b-?Infinity\b/g, '0').replace(/\bNaN\b/g, '0')
  const d = JSON.parse(raw)
  merged.name = merged.name || d.name
  merged.source = merged.source || d.source
  for (const t of d.textures || []) if (!seenTex.has(t.file)) { seenTex.add(t.file); merged.textures.push(t) }
  merged.particles.push(...(d.particles || []))
  merged.meshes.push(...(d.meshes || []))
  merged.animations.push(...(d.animations || []))
  merged.warnings.push(...(d.warnings || []))
}
fs.writeFileSync(out, JSON.stringify(merged, null, 1))
console.log(`✓ ${out}`)
console.log(`  分片 ${files.length} / 粒子系统 ${merged.particles.length} / 贴图 ${merged.textures.length} / 警告 ${merged.warnings.length}`)
