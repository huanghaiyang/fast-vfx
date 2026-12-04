const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '..', '..')
const FRESH = path.join(ROOT, 'docs/unity-probe/solo-dump')
const MAP = {
  embers: 'embers.json',
  deathice_tripleconefrezing: 'deathice_tripleconefrezing.json',
  aoe_spear_sword_blue: '4_aoe_spear_sword_blue.json',
  mini_shock_nova_buff: '10_mini_shock_nova_buff.json',
  curse_debuff: '5_curse_debuff.json',
}
const PICK = {
  embers: ['Embers', 'Flecks_Shiny_Additive'],
  deathice_tripleconefrezing: [
    'Fire_cone_Decal_dark_Alpha', 'Fire_cone_Decal_bright_Add',
    'Lightning_Strike_Shockwave_thin_add_1', 'Flecks_Clipped_Alpha 1', 'Fire_Flames_Green_add_soft',
  ],
  aoe_spear_sword_blue: [
    'Flare_simple_add_soft', 'Simple_StarDust_Noise_Desaturated_Add',
    'Hit_Holy2_Shockwave_add_soft', 'Lightning_big_shockwave_mom2_add', 'Hex_Aura_Lines_add_soft',
    'Flecks_Clipped_Alpha 1', 'Flecks_Shiny_Additive',
  ],
  mini_shock_nova_buff: [
    '10) Mini Shock Nova Buff', 'FuzzAdd_Soft', 'FuzzAlpha',
    'Lightning_sword_Shockwave_add', 'Horizontal_Lightning_Pan_yellow_add_Soft',
  ],
  curse_debuff: [
    'DefaultHDParticleMaterial', 'FuzzAlpha_Soft', 'Smoke_loop_flipbook_thingy_alpha_soft',
    'Mana_rune_curse_symbol_add_soft',
  ],
}
for (const [slug, f] of Object.entries(MAP)) {
  const sys = JSON.parse(fs.readFileSync(path.join(FRESH, f), 'utf8')).systems
  console.log(`\n== ${slug} (${sys.length} systems)`)
  for (const name of PICK[slug]) {
    const hits = sys.filter(s => s.name === name)
    if (!hits.length) { console.log(`  MISS  "${name}"`); continue }
    const h = hits[0]
    const r = h.render || {}
    console.log(`  hit=${hits.length} "${name}" ${r.renderModeName} ls=${r.lengthScale} vs=${r.velocityScale} cv=${r.cameraVelocityScale} life=${h.lifetime?.constantMax ?? h.lifetime?.max} size=${h.size?.max} mesh=${r.mesh || '-'} bounds=${r.meshBounds?.size?.map(x => +x.toFixed(3)).join('x') || '-'}`)
  }
  // 未选但含 trail / SHINY 的名（核对上一轮我方 solo 层名）
  const others = [...new Set(sys.filter(s => /trail|shiny|thingy/i.test(s.name)).map(s => s.name))]
  if (others.length) console.log('  trail/shiny/thingy 名:', others.join(' | '))
}
