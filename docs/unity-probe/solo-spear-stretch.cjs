const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '..', '..')
const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/unity-probe/solo-dump/4_aoe_spear_sword_blue.json'), 'utf8'))
const sys = j.systems
const stretch = sys.filter(s => s.render?.renderModeName === 'Stretch')
console.log('Stretch total', stretch.length)
const byName = {}
for (const s of stretch) {
  const k = s.name
  ;(byName[k] ??= []).push(s)
}
for (const [name, arr] of Object.entries(byName).sort((a, b) => b[1].length - a[1].length)) {
  const ls = [...new Set(arr.map(s => s.render.lengthScale))].join(',')
  const vs = [...new Set(arr.map(s => s.render.velocityScale))].join(',')
  const sz = [...new Set(arr.map(s => +(s.size?.max ?? 0).toFixed(3)))].join(',')
  const life = [...new Set(arr.map(s => s.lifetime?.constantMax ?? s.lifetime?.max))].join(',')
  console.log(`  n=${arr.length} ls=[${ls}] vs=[${vs}] size=[${sz}] life=[${life}] "${name}"`)
}
console.log('\n-- thingy / trail 层字段 --')
for (const s of sys.filter(s => /thingy|trail/i.test(s.name))) {
  const r = s.render || {}
  console.log(`  "${s.name}" ${r.renderModeName} ls=${r.lengthScale} vs=${r.velocityScale} life=${s.lifetime?.constantMax ?? s.lifetime?.max} size=${s.size?.max} mesh=${r.mesh || '-'} active=${s.active}/${s.activeInHierarchy}/${s.rendererEnabled}`)
}
