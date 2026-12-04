// 全库 tracks 落地统计：source/kind 分布、export-missing  breakdown、未配对 api、legacy 清单。
import fs from 'node:fs'
import path from 'node:path'

const ROOT = 'public/unity-presets'
const API_DIR = path.join(ROOT, 'unity-api')
const FX_DIR = path.join(ROOT, 'effects')
const LEGACY = ['1_melee_hit', '1_slash', '2_projectile_hit', 'sm_chest_wooden_e_withcoins', 'water_slash']

const norm = (s) => String(s || '').replace(/\.prefab$/i, '').replace(/^\s*\d+\)\s*/, '').replace(/[^a-z0-9]+/gi, '').toLowerCase()
const fxByName = new Map()
for (const f of fs.readdirSync(FX_DIR).filter((x) => x.endsWith('.vfx.json'))) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(FX_DIR, f), 'utf8'))
    if (d.name) fxByName.set(norm(d.name), f)
  } catch {}
}

const unmatched = []
for (const f of fs.readdirSync(API_DIR).filter((x) => x.endsWith('.json'))) {
  const slug = f.replace('.json', '')
  if (fs.existsSync(path.join(FX_DIR, slug + '.vfx.json'))) continue
  const raw = fs.readFileSync(path.join(API_DIR, f), 'utf8')
  const prefab = (raw.match(/"prefab":\s*"([^"]*)"/) || [])[1] || ''
  const hit = fxByName.get(norm(path.basename(prefab.replace(/\\/g, '/'))))
  if (!hit) unmatched.push({ slug, prefab })
}

const src = {}, kind = {}, mod = {}
let files = 0, objs = 0, tracks = 0, missing = 0, gradTracks = 0, curveTracks = 0
const missingNotes = {}
const legacyFiles = []
for (const f of fs.readdirSync(FX_DIR).filter((x) => x.endsWith('.vfx.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(FX_DIR, f), 'utf8'))
  let fileHas = false
  for (const o of d.objects || []) {
    if (!Array.isArray(o.tracks)) continue
    objs++
    fileHas = true
    for (const t of o.tracks) {
      tracks++
      src[t.source] = (src[t.source] || 0) + 1
      kind[t.kind] = (kind[t.kind] || 0) + 1
      if (t.module) mod[t.module] = (mod[t.module] || 0) + 1
      if (t.source === 'export-missing') {
        missing++
        const note = t.note || ''
        missingNotes[note] = (missingNotes[note] || 0) + 1
      }
      if (t.kind === 'gradient') gradTracks++
      if (t.kind === 'minmax') curveTracks++
    }
  }
  if (fileHas) files++
  const slug = f.replace('.vfx.json', '')
  if (LEGACY.includes(slug)) legacyFiles.push(slug)
}

console.log(JSON.stringify({
  effectsFiles: fs.readdirSync(FX_DIR).filter((x) => x.endsWith('.vfx.json')).length,
  filesWithTracks: files, objectsWithTracks: objs, tracks,
  source: src, kind, curveTracks, gradTracks,
  exportMissing: missing, missingNotes,
  unmatchedApi: unmatched, legacyFiles
}, null, 1))
