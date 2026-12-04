// 从 .vfx/pkg 的 prefab YAML 里补回 ParticleSystemRenderer.m_Mesh（Unity 侧真值）
// unity-api 的 render 之前没有 mesh 字段，导致建库只能靠名字猜；这里按 GameObject 名对齐写回。
// 用法: node tools/unity-mesh-names.mjs [--dry]
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve('.')
const PKG = path.join(ROOT, '.vfx/pkg')
const API = path.join(ROOT, 'public/unity-presets/unity-api')
const DRY = process.argv.includes('--dry')

const base = (p) => path.basename(p).replace(/\.fbx$/i, '')

// pathname -> pkg guid（只建一次，全部 pathname 文件都不大）
const byPath = new Map()
for (const guid of fs.readdirSync(PKG)) {
  const pn = path.join(PKG, guid, 'pathname')
  if (!fs.existsSync(pn)) continue
  const p = fs.readFileSync(pn, 'utf8').trim().split(/\r?\n/)[0].trim()
  byPath.set(p.replace(/\\/g, '/'), guid)
}

function parsePrefab(assetPath) {
  const text = fs.readFileSync(assetPath, 'utf8')
  const chunks = text.split(/\n--- /)
  const names = new Map() // fileID -> m_Name
  for (const c of chunks) {
    if (!/\nGameObject:/.test('\n' + c) && !/^!u!1 /.test(c)) continue
    const fm = c.match(/^!u!1 &(\d+)/)
    if (!fm) continue
    const nm = c.match(/\n  m_Name: (.*)/)
    if (nm) names.set(fm[1], nm[1].trim())
  }
  const out = []
  for (const c of chunks) {
    if (!/ParticleSystemRenderer:/.test(c)) continue
    const gid = (c.match(/m_GameObject: \{fileID: (\d+)\}/) || [])[1]
    const mesh = c.match(/m_Mesh: \{fileID: -?\d+, guid: ([0-9a-f]{32})/)
    out.push({ name: gid ? names.get(gid) : undefined, guid: mesh ? mesh[1] : '' })
  }
  return out
}

let files = 0, sys = 0, hit = 0, missing = 0
for (const f of fs.readdirSync(API)) {
  if (!f.endsWith('.json')) continue
  const p = path.join(API, f)
  let j
  try {
    j = JSON.parse(fs.readFileSync(p, 'utf8'))
  } catch {
    j = JSON.parse(fs.readFileSync(p, 'utf8').replace(/([:\[,]\s*)-?Infinity/g, '$1null'))
  }
  const prefab = (j.prefab || '').replace(/\\/g, '/')
  const guid = byPath.get(prefab)
  if (!guid) { console.log('SKIP(no pkg)', f); missing++; continue }
  const asset = path.join(PKG, guid, 'asset')
  if (!fs.existsSync(asset)) { console.log('SKIP(no asset)', f); missing++; continue }
  const rends = parsePrefab(asset)
  let changed = 0
  for (const s of j.systems || []) {
    if (!s.render) continue
    sys++
    if (s.render.mesh && !/\.fbx$/i.test(s.render.mesh)) continue
    // 同名可能有多个系统（DefaultHDParticleMaterial 这种），按首次未占用的匹配
    const r = rends.find((x) => x.name === s.name && x.guid && !x._used)
    if (!r) continue
    r._used = true
    const pkgPn = path.join(PKG, r.guid, 'pathname')
    const file = fs.existsSync(pkgPn)
      ? base(fs.readFileSync(pkgPn, 'utf8').trim().split(/\r?\n/)[0].trim())
      : ''
    s.render.mesh = file
    s.render.meshGuid = r.guid
    changed++
    hit++
  }
  if (changed) {
    files++
    if (!DRY) fs.writeFileSync(p, JSON.stringify(j, null, 1))
    console.log('OK', f, changed + '/' + (j.systems || []).length)
  }
}
console.log(`\n${DRY ? '[dry] ' : ''}files=${files} systems=${sys} mesh-filled=${hit} skipped=${missing}`)
