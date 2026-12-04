// 收尾 5 个 legacy api 文件：
//  1) 4 个 slug 冲突 prefab：备份归属侧（canonical）重导为 plain `<slug>.json`，
//     另一侧落地为不冲突的 `<slug>__<guid8>.json`；
//  2) 纯静态道具 chest：写 `nonParticle:true` + reason，systems:[]；
//  3) 扫描 live 目录生成 `unity-api/manifest.json`：slug → canonical/duplicates 映射。
//
// 用法：node tools/unity-ref/deploy-legacy.mjs [--dry]
import { readdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const LIVE = 'D:/sgames/fast-vfx/public/unity-presets/unity-api'
const STAGE = 'D:/sgames/fast-vfx/docs/unity-probe/api-legacy'
const RESOLVE = 'D:/sgames/fast-vfx/docs/unity-probe/legacy-resolve.json'
const DRY = process.argv.includes('--dry')

// slug -> [canonical guid(备份归属侧), 另一侧 guid]
const CANONICAL = {
  water_slash: ['be4f91627e0463840bd5027aba973144', '81dc74d36e9830f43aa668b30324f6f2'],
  '1_melee_hit': ['7e7e10d7363b46649a758fb193da968d', '6bda183dab27be3428cf66386e931bc4'],
  '1_slash': ['30d2286d8179ea94f92f38171eecf5e6', '411a16b0205749d46bd777276f1ee97c'],
  '2_projectile_hit': ['0ff52f29d38582d46bb0855b9b5e2ebc', '16486c4b9e0e56144b9eb1b6f54c1066'],
}
const CHEST = {
  slug: 'sm_chest_wooden_e_withcoins',
  guid: '4ce4b0e75a6979a4887db5957172bdcd',
  prefab: 'Assets/Piloto Studio/TreasurePack_PBR/Prefabs/SM_Chest_Wooden_E_WithCoins.prefab',
  reason: 'prefab 内无 ParticleSystem / ParticleSystemRenderer / VFX VisualEffect 组件（Unity API GetComponentsInChildren 计数均为 0）；仅含 Transform/MeshFilter/MeshRenderer，为静态道具，不是粒子特效。',
}

const parse = (s) => JSON.parse(s.replace(/-?Infinity/g, 'null').replace(/\bNaN\b/g, 'null'))
const resolve = existsSync(RESOLVE) ? parse(readFileSync(RESOLVE, 'utf8')) : { items: [] }
const byGuid = Object.fromEntries(resolve.items.map((x) => [x.guid, x]))

function stageFile(slug, guid) {
  const g8 = guid.slice(0, 8)
  return join(STAGE, `${slug}__${g8}.json`)
}

const deployed = []

for (const [slug, [canon, other]] of Object.entries(CANONICAL)) {
  const canonSrc = stageFile(slug, canon)
  const otherSrc = stageFile(slug, other)
  if (!existsSync(canonSrc)) throw new Error(`暂存缺失: ${canonSrc}`)
  if (!existsSync(otherSrc)) throw new Error(`暂存缺失: ${otherSrc}`)
  if (!DRY) {
    copyFileSync(canonSrc, join(LIVE, `${slug}.json`))
    copyFileSync(otherSrc, join(LIVE, `${slug}__${other.slice(0, 8)}.json`))
  }
  const canonJ = parse(readFileSync(canonSrc, 'utf8'))
  const otherJ = parse(readFileSync(otherSrc, 'utf8'))
  deployed.push({
    slug,
    canonical: { file: `${slug}.json`, guid: canon, prefab: canonJ.prefab, systemCount: canonJ.systems.length },
    duplicate: { file: `${slug}__${other.slice(0, 8)}.json`, guid: other, prefab: otherJ.prefab, systemCount: otherJ.systems.length },
  })
}

// chest 非粒子标记
const chestRes = byGuid[CHEST.guid]
const chestJson = {
  prefab: CHEST.prefab,
  id: CHEST.slug,
  guid: CHEST.guid,
  systems: [],
  nonParticle: true,
  reason: CHEST.reason,
  components: chestRes ? chestRes.componentTypes : ['Transform', 'MeshFilter', 'MeshRenderer'],
}
if (!DRY) writeFileSync(join(LIVE, `${CHEST.slug}.json`), JSON.stringify(chestJson, null, 2))
deployed.push({
  slug: CHEST.slug,
  canonical: { file: `${CHEST.slug}.json`, guid: CHEST.guid, prefab: CHEST.prefab, systemCount: 0, nonParticle: true },
  duplicate: null,
})

// ---- 扫描 live 目录生成 manifest ----
const files = readdirSync(LIVE).filter((f) => f.endsWith('.json') && f !== 'manifest.json')
const entries = {}
for (const f of files) {
  const j = parse(readFileSync(join(LIVE, f), 'utf8'))
  const id = j.id || f.replace(/\.json$/, '')
  const m = f.match(/^(.+)__([0-9a-f]{8})\.json$/)
  const slug = m ? m[1] : id
  const rec = entries[slug] || (entries[slug] = { canonical: null, duplicates: [] })
  const item = {
    file: f,
    guid: j.guid || null,
    prefab: j.prefab || null,
    systemCount: (j.systems || []).length,
    nonParticle: !!j.nonParticle,
  }
  if (m) rec.duplicates.push(item)
  else rec.canonical = item
}

const manifest = {
  generatedAt: new Date().toISOString(),
  note: 'slug 到导出文件的映射；同名 prefab 冲突时 canonical 为旧备份归属侧，duplicates 为另一侧（文件名带 guid 前 8 位）。nonParticle=true 表示资产不含粒子/VFX 组件。',
  count: Object.keys(entries).length,
  entries,
}
if (!DRY) writeFileSync(join(LIVE, 'manifest.json'), JSON.stringify(manifest, null, 2))

console.log(JSON.stringify({ deployed, manifestCount: manifest.count, dry: DRY }, null, 2))
