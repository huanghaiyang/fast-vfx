// r43-C 只读探针：逐层核对 rpw / holy_trail / silver_shootingstar 的 align/mode/localRot/size/mesh
// 真值，并统计两条候选修复在全库的命中面。不写盘、不联网、不启浏览器。
// 用法：node tools/qa-r43-c-layers.mjs
import fs from 'node:fs'
import path from 'node:path'

const DIR = 'public/unity-presets/unity-api'
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'))
const num = (v) => (v && typeof v === 'object' ? (v.max ?? v.constant ?? 0) : Number(v) || 0)
const cst = (v) => (v && typeof v === 'object' ? (v.constant ?? v.max ?? 0) : Number(v) || 0)
const name = (s) => s.name || '(unnamed)'
const kwOf = (s) => String((s.mats || [])[0]?.kw || '')

const TARGET = ['rock_pulsing_wall', 'holy_trail', 'silver_shootingstar']
for (const slug of TARGET) {
  const j = JSON.parse(fs.readFileSync(path.join(DIR, `${slug}.json`), 'utf8'))
  console.log(`\n===== ${slug} : ${j.systems.length} 层 =====`)
  j.systems.forEach((s, i) => {
    const r = s.render || {}
    console.log(
      `idx${String(i).padStart(2)} ${name(s)} | mode=${r.mode}(${r.renderModeName}) align=${r.align}(${r.alignmentName})` +
      ` ls=${r.lengthScale} pivot=${JSON.stringify(r.pivot)} mesh=${r.mesh || '-'}` +
      ` localRot=${JSON.stringify(s.localRot)} size3D=${!!s.size3D}` +
      ` size=${num(s.size)} sX/Y/Z=${[s.sizeX, s.sizeY, s.sizeZ].map(num).join('/')}` +
      ` maxPS=${r.maxPS} soft=${kwOf(s).includes('_USESOFTALPHA') ? 'Y' : 'N'} sf=${(s.mats || [])[0]?.f_SoftFadeFactor}`
    )
  })
}

// ---- 全库命中面统计 ----
const stats = {
  files: 0, systems: 0,
  meshVelocity: { layers: 0, presets: new Set(), samples: [] },   // 缺口 25: mode=4 && align=4
  horizDecal: { layers: 0, presets: new Set() },                    // r42 现判据: mode=0 && align∈{1,2} && 无网格
  horizDecalWithMesh: { layers: 0, presets: new Set() },            // 候选扩展: 去掉 !hasRenderMesh
  alignViewFacingBillboard: { layers: 0, presets: new Set() },      // 若扩到 View/Facing 的灾难面
  softKeyword: { layers: 0, presets: new Set() },
  stretch3D: { layers: 0, presets: new Set(), top: {} },  // 缺口22 修复B: unityMode=1 && size3D
  sizeMaxNeConstant: { layers: 0, presets: new Set(), samples: [] }
}
const REG9 = ['embers', 'simple_flames', 'deathice_tripleconefrezing', 'mini_shock_nova_buff',
  'aoe_spear_sword_blue', 'curse_debuff', 'holy_buff_crystals_aoe', 'vortex',
  '1_character_speed_buff_loop']
const regHits = { meshVelocity: {}, horizDecalNew: {} }
for (const f of files) {
  let j
  try { j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) } catch { continue }
  if (!Array.isArray(j.systems)) continue
  const slug = f.replace(/\.json$/, '')
  stats.files++
  for (const s of j.systems) {
    stats.systems++
    const r = s.render || {}
    const mode = Number(r.mode), align = Number(r.align)
    const hasMesh = !!(r.mesh || r.meshGuid)
    if (mode === 4 && align === 4) {
      stats.meshVelocity.layers++; stats.meshVelocity.presets.add(slug)
      if (stats.meshVelocity.samples.length < 12) stats.meshVelocity.samples.push(`${slug} idx?:${name(s)} mesh=${r.mesh || '-'}`)
    }
    if (mode === 0 && (align === 1 || align === 2) && !hasMesh) { stats.horizDecal.layers++; stats.horizDecal.presets.add(slug) }
    if (mode === 0 && (align === 1 || align === 2)) { stats.horizDecalWithMesh.layers++; stats.horizDecalWithMesh.presets.add(slug) }
    if (mode === 0 && (align === 0 || align === 3) && !hasMesh) { stats.alignViewFacingBillboard.layers++; stats.alignViewFacingBillboard.presets.add(slug) }
    if (kwOf(s).includes('_USESOFTALPHA')) { stats.softKeyword.layers++; stats.softKeyword.presets.add(slug) }
    if (mode === 1 && !!s.size3D) {
      stats.stretch3D.layers++; stats.stretch3D.presets.add(slug)
      stats.stretch3D.top[slug] = (stats.stretch3D.top[slug] || 0) + 1
    }
    if (Math.abs(num(s.size) - cst(s.size)) > 1e-6) {
      stats.sizeMaxNeConstant.layers++; stats.sizeMaxNeConstant.presets.add(slug)
      if (stats.sizeMaxNeConstant.samples.length < 8) stats.sizeMaxNeConstant.samples.push(`${slug}:${name(s)} max=${num(s.size)} const=${cst(s.size)}`)
    }
    const base = REG9.find((p) => slug === p)
    if (base) {
      if (mode === 4 && align === 4) regHits.meshVelocity[slug] = (regHits.meshVelocity[slug] || 0) + 1
      if (mode === 0 && (align === 1 || align === 2) && hasMesh) regHits.horizDecalNew[slug] = (regHits.horizDecalNew[slug] || 0) + 1
    }
  }
}

console.log('\n===== 全库统计 =====')
console.log(`api dump 文件 ${stats.files} / 系统 ${stats.systems}`)
console.log(`缺口25 命中 [mode=4 Mesh && align=4 Velocity]: ${stats.meshVelocity.layers} 层 / ${stats.meshVelocity.presets.size} preset`)
console.log('  样例:', stats.meshVelocity.samples.slice(0, 8).join(' | '))
console.log(`r42 horizontalDecal 现判据 [mode=0 && align∈{1,2} && 无网格]: ${stats.horizDecal.layers} 层 / ${stats.horizDecal.presets.size} preset`)
console.log(`候选扩展(去掉无网格门) [mode=0 && align∈{1,2}]: ${stats.horizDecalWithMesh.layers} 层 / ${stats.horizDecalWithMesh.presets.size} preset`)
console.log(`若扩到 View/Facing [mode=0 && align∈{0,3} && 无网格]: ${stats.alignViewFacingBillboard.layers} 层 / ${stats.alignViewFacingBillboard.presets.size} preset  <-- 灾难面`)
console.log(`_USESOFTALPHA 层: ${stats.softKeyword.layers} 层 / ${stats.softKeyword.presets.size} preset`)
console.log(`缺口22 修复B 命中 [unityMode=1 Stretch && size3D]: ${stats.stretch3D.layers} 层 / ${stats.stretch3D.presets.size} preset`)
console.log('  命中最多 12 个 preset:', Object.entries(stats.stretch3D.top).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k}:${v}`).join(', '))
console.log(`size.max != size.constant: ${stats.sizeMaxNeConstant.layers} 层 / ${stats.sizeMaxNeConstant.presets.size} preset`)
console.log('  样例:', stats.sizeMaxNeConstant.samples.join(' | '))
console.log('\n9 个回归 preset 命中面:')
console.log('  meshVelocity(mode4+align4):', JSON.stringify(regHits.meshVelocity))
console.log('  Local/World 带网格(若扩展 horizontalDecal):', JSON.stringify(regHits.horizDecalNew))
console.log('\n目标 preset 的 horizontalDecal 命中:')
for (const slug of TARGET.concat(REG9)) {
  const fp = path.join(DIR, `${slug}.json`)
  if (!fs.existsSync(fp)) { console.log(`  ${slug}: (无 dump，跳过)`); continue }
  const j = JSON.parse(fs.readFileSync(fp, 'utf8'))
  const n = j.systems.filter((s) => Number(s.render?.mode) === 0 &&
    [1, 2].includes(Number(s.render?.align)) && !(s.render?.mesh || s.render?.meshGuid)).length
  const nv = j.systems.filter((s) => Number(s.render?.mode) === 4 && Number(s.render?.align) === 4).length
  console.log(`  ${slug}: 无网格Local/World贴花=${n}  Mesh+Velocity=${nv}`)
}
