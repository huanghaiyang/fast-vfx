import fs from 'node:fs'

const r = JSON.parse(fs.readFileSync('.vfx/tmp/coverage.json', 'utf8'))
const rows = [
  '| track key | kind | module | api 全库 (rich/legacy) | 示例 preset | 落地 api | 落地 missing |',
  '|---|---|---|---|---|---|---|'
]
for (const x of r) {
  rows.push(`| ${x.key} | ${x.kind} | ${x.mod} | ${x.present} (${x.rich}/${x.legacy}) | ${x.exPresent}/11 | ${x.fxApi} | ${x.fxMissing} |`)
}
fs.writeFileSync('.vfx/tmp/coverage-table.md', rows.join('\n'))

const layers = JSON.parse(fs.readFileSync('.vfx/tmp/example-layers.json', 'utf8'))
const L = ['| # | system | total | api | constant | random | minmax | gradient |', '|---|---|---|---|---|---|---|---|']
layers.forEach((l, i) => {
  L.push(`| ${i + 1} | ${l.name} | ${l.total} | ${l.src.api || 0} | ${l.kind.constant || 0} | ${l.kind.random || 0} | ${l.kind.minmax || 0} | ${l.kind.gradient || 0} |`)
})
fs.writeFileSync('.vfx/tmp/layers-table.md', L.join('\n'))
console.log('coverage rows', rows.length - 2, '; layers', layers.length)
