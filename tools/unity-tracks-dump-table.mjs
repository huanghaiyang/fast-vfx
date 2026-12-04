// 把指定 preset 每个 system 的每条 track 打成 markdown 表（key/mode/kind/source/keys 数）。
// 用法: node tools/unity-tracks-dump-table.mjs <effects.vfx.json> <out.md>
import fs from 'node:fs'

const fxPath = process.argv[2] || 'public/unity-presets/effects/character_speed_buff_loop.vfx.json'
const outPath = process.argv[3] || '.vfx/tmp/tracks-table.md'
const fx = JSON.parse(fs.readFileSync(fxPath, 'utf8'))
const lines = []
fx.objects.forEach((o, i) => {
  lines.push(`## ${i + 1}. ${o.name}`)
  lines.push('')
  lines.push('| key | mode | kind | source | min keys | max keys | colorKeys | alphaKeys | constants |')
  lines.push('|---|---|---|---|---|---|---|---|---|')
  for (const t of o.tracks || []) {
    const c = t.constants
    const cstr = c ? `const=${JSON.stringify(c.constant)} min=${JSON.stringify(c.constantMin)} max=${JSON.stringify(c.constantMax)}` : ''
    lines.push(`| ${t.key} | ${t.mode ?? '-'} | ${t.kind} | ${t.source} | ${t.min?.keys.length ?? '-'} | ${t.max?.keys.length ?? '-'} | ${t.gradient?.colorKeys.length ?? '-'} | ${t.gradient?.alphaKeys.length ?? '-'} | ${cstr} |`)
  }
  lines.push('')
})
fs.writeFileSync(outPath, lines.join('\n'))
console.log('wrote', outPath, 'objects', fx.objects.length)
