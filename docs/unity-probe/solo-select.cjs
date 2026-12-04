// 只读：从本地 unity-api 提取产物按贡献度选层（不触发 Unity、不改资产）。
// 贡献度代理 ≈ (rate*lifeMax + ΣburstCount*lifeMax) * 尺寸代理；输出每 preset 候选清单。
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..', '..')
const API = path.join(ROOT, 'public', 'unity-presets', 'unity-api')
const MAP = {
  embers: 'embers.json',
  deathice_tripleconefrezing: 'deathice_tripleconefrezing.json',
  aoe_spear_sword_blue: '4_aoe_spear_sword_blue.json',
  mini_shock_nova_buff: '10_mini_shock_nova_buff.json',
  curse_debuff: '5_curse_debuff.json',
}

function sizeProxy(s) {
  if (s.size3D) return (s.sizeX?.max || 0) * (s.sizeY?.max || 0)
  return (s.size?.max || 0) ** 2
}
function lifeMax(s) { return s.lifetime?.constantMax ?? s.lifetime?.max ?? 0 }
function burstCount(s) { return (s.bursts || []).reduce((a, b) => a + (b.count?.max ?? b.count?.min ?? 0), 0) }

for (const [slug, file] of Object.entries(MAP)) {
  const j = JSON.parse(fs.readFileSync(path.join(API, file), 'utf8'))
  const rows = j.systems.map((s, i) => {
    const r = s.render || {}
    const lm = lifeMax(s)
    const rate = (s.rate?.max ?? s.rate ?? 0) * (s.rateMultiplier ?? 1)
    const emit = rate * lm + burstCount(s) * lm
    const score = emit * Math.max(0.001, sizeProxy(s))
    return {
      i, name: s.name, active: s.active, hier: s.activeInHierarchy, rend: s.rendererEnabled,
      mode: r.renderModeName, ls: r.lengthScale, vs: r.velocityScale, cv: r.cameraVelocityScale,
 life: lm, rate, bursts: burstCount(s), size: s.size?.max, size3D: [s.sizeX?.max, s.sizeY?.max, s.sizeZ?.max],
      mesh: r.mesh, meshBounds: r.meshBounds?.size, worldPos: s.worldPos, score: +score.toFixed(3),
    }
  })
  const vis = rows.filter(r => r.active && r.hier && r.rend)
  console.log(`\n===== ${slug}  total=${rows.length} visible=${vis.length} =====`)
  const byScore = [...vis].sort((a, b) => b.score - a.score)
  console.log('-- top by score --')
  for (const r of byScore.slice(0, 12)) {
    console.log(`[${r.i}] "${r.name}" ${r.mode} ls=${r.ls} vs=${r.vs} life=${r.life} rate=${r.rate} burst=${r.bursts} size=${r.size} s3D=${r.size3D} mesh=${r.mesh || '-'} score=${r.score}`)
  }
  const stretched = vis.filter(r => r.mode === 'Stretch')
  const mesh = vis.filter(r => r.mode === 'Mesh')
  console.log(`-- Stretch=${stretched.length} Mesh=${mesh.length}`)
  for (const r of [...stretched, ...mesh].sort((a, b) => (b.ls ?? 0) - (a.ls ?? 0)).slice(0, 20)) {
    console.log(`[${r.i}] "${r.name}" ${r.mode} ls=${r.ls} vs=${r.vs} life=${r.life} size=${r.size} mesh=${r.mesh || '-'} bounds=${r.meshBounds?.map(x => +x.toFixed(3)).join('x')} score=${r.score}`)
  }
  fs.writeFileSync(path.join(__dirname, `solo-candidates-${slug}.json`), JSON.stringify(rows, null, 1))
}
