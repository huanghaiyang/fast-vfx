// 对账：fresh solo-dump vs 本地 public/unity-presets/unity-api 提取产物。
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '..', '..')
const MAP = {
  embers: 'embers.json',
  deathice_tripleconefrezing: 'deathice_tripleconefrezing.json',
  aoe_spear_sword_blue: '4_aoe_spear_sword_blue.json',
  mini_shock_nova_buff: '10_mini_shock_nova_buff.json',
  curse_debuff: '5_curse_debuff.json',
}
const FRESH = path.join(ROOT, 'docs/unity-probe/solo-dump')
const LOCAL = path.join(ROOT, 'public/unity-presets/unity-api')

function sig(s) {
  const r = s.render || {}
  return [s.name, r.renderModeName, r.lengthScale, r.velocityScale,
    +(s.size?.max ?? 0).toFixed(4), s.lifetime?.constantMax ?? s.lifetime?.max ?? 0].join('|')
}
for (const [slug, f] of Object.entries(MAP)) {
  const a = JSON.parse(fs.readFileSync(path.join(FRESH, f), 'utf8')).systems
  const b = JSON.parse(fs.readFileSync(path.join(LOCAL, f), 'utf8')).systems
  console.log(`\n== ${slug} fresh=${a.length} local=${b.length}`)
  if (a.length !== b.length) { console.log('  COUNT MISMATCH') }
  const sa = a.map(sig), sb = b.map(sig)
  let diff = 0
  for (let i = 0; i < Math.max(sa.length, sb.length); i++) {
    if (sa[i] !== sb[i]) { diff++; if (diff <= 5) console.log(`  [${i}] fresh=${sa[i]}\n       local=${sb[i]}`) }
  }
  console.log(`  sig diffs=${diff}`)
  // 模式 / ls 分布（fresh）
  const modes = {}, ls = {}
  for (const s of a) { const m = s.render?.renderModeName; modes[m] = (modes[m] || 0) + 1; if (m === 'Stretch') ls[s.render.lengthScale] = (ls[s.render.lengthScale] || 0) + 1 }
  console.log('  modes', JSON.stringify(modes), ' Stretch ls dist', JSON.stringify(ls))
}
