import fs from 'node:fs'
let t = fs.readFileSync('.vfx/tmp/report-template.md', 'utf8')
const cov = fs.readFileSync('.vfx/tmp/coverage-table.md', 'utf8').trim()
const lay = fs.readFileSync('.vfx/tmp/layers-table.md', 'utf8').trim()
t = t.replace('<<<COVERAGE_TABLE>>>', cov).replace('<<<LAYERS_TABLE>>>', lay)
fs.writeFileSync('docs/unity-probe/curve-tracks-fill.md', t)
console.log('report bytes', t.length)
