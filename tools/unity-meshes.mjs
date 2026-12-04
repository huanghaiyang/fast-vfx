// 从 .vfx/pkg 提取 Unity 包里的 FBX 网格，转成前端可直接加载的紧凑二进制。
//
// 用法：node tools/unity-meshes.mjs .vfx/pkg public/unity-presets
//
// 产物：
//   meshes/<slug>.bin   positions(f32×3) + normals(f32×3) + uv(f32×2) + indices(u32)
//   meshes/index.json   { meshes: { <unityMeshName>: { file, verts, tris, bbox } } }
//
// 说明：包里 prefab 的 Renderer.m_Mesh 指向 FBX 的子网格；Unity 侧网格名与 FBX 节点名一致，
// 因此按「节点名」建索引。同名网格出现在多个 FBX 时取顶点数最多的那份。
import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'

// FBXLoader 解析材质贴图时会 new Image()/document.createElementNS(...)，在 Node 里没有 DOM。
// 我们只要几何，给个足够用的桩即可；否则 ImageLoader 会在 addEventListener 上抛错，整包解析失败。
const makeEl = () => ({
  style: {},
  setAttribute() {},
  getAttribute() {
    return null
  },
  getContext: () => null,
  addEventListener() {},
  removeEventListener() {},
  src: '',
  width: 0,
  height: 0,
  crossOrigin: null
})
globalThis.document = {
  createElement: makeEl,
  createElementNS: makeEl
}
globalThis.self = globalThis
// ImageLoader 用 new Image()；这个桩只为让贴图加载流程不抛异常，几何不受影响
class StubImage {
  addEventListener() {}
  removeEventListener() {}
  set src(_v) {}
  get src() {
    return ''
  }
}
globalThis.Image = StubImage
globalThis.URL = globalThis.URL || {}
globalThis.URL.createObjectURL = () => 'blob:stub'
globalThis.URL.revokeObjectURL = () => {}

const pkgDir = path.resolve(process.argv[2] || '.vfx/pkg')
const outDir = path.resolve(process.argv[3] || 'public/unity-presets')
const meshOut = path.join(outDir, 'meshes')
fs.mkdirSync(meshOut, { recursive: true })

const dumpPath = path.join(path.dirname(pkgDir), 'dump-yaml', 'unity-dump.json')
const wanted = new Set()
if (fs.existsSync(dumpPath)) {
  const dump = JSON.parse(fs.readFileSync(dumpPath, 'utf8'))
  for (const p of dump.particles || []) if (p.meshName) wanted.add(p.meshName)
}

const slugify = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'mesh'

/** 收集 FBX 里的网格（只保留有位置/索引的） */
function meshesOf(fbx) {
  const list = []
  fbx.updateMatrixWorld(true)
  fbx.traverse((c) => {
    if (!c.isMesh || !c.geometry) return
    const g = c.geometry
    const pos = g.getAttribute('position')
    if (!pos || pos.count < 3) return
    list.push({ name: c.name || 'mesh', geo: g, node: c })
  })
  return list
}

const index = {}
const byGuid = {}
const written = new Set()
let files = 0
let parsed = 0
let failed = 0

const dirs = fs.readdirSync(pkgDir)
for (const guid of dirs) {
  const pnPath = path.join(pkgDir, guid, 'pathname')
  if (!fs.existsSync(pnPath)) continue
  const pn = fs.readFileSync(pnPath, 'utf8').split('\n')[0].trim()
  if (!pn.toLowerCase().endsWith('.fbx')) continue
  const assetPath = path.join(pkgDir, guid, 'asset')
  if (!fs.existsSync(assetPath)) continue
  const buf = fs.readFileSync(assetPath)
  let fbx
  try {
    fbx = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
  } catch {
    failed++
    continue
  }
  parsed++
  const guidMeshes = []
  for (const m of meshesOf(fbx)) {
    const key = m.name
    const g = m.geo
    // 顶点数过多（>20 万）直接跳过：特效里用不着，前端也会卡
    if (g.getAttribute('position').count > 200000) continue
    // 文件名带 guid 短码：不同 FBX 里同名网格不能互相覆盖
    const slug = `${slugify(key)}_${guid.slice(0, 6)}`
    if (written.has(slug)) continue

    // 世界矩阵烘进顶点（FBX 节点可能带缩放/旋转）
    const baked = g.clone()
    baked.applyMatrix4(m.node.matrixWorld)
    if (!baked.getAttribute('normal') && baked.getIndex()) baked.computeVertexNormals()
    const pos = baked.getAttribute('position')
    const nor = baked.getAttribute('normal')
    const uv = baked.getAttribute('uv')
    let idx = baked.getIndex()
    if (!idx) {
      const seq = new Uint32Array(pos.count)
      for (let i = 0; i < seq.length; i++) seq[i] = i
      idx = new THREE.BufferAttribute(seq, 1)
    }

    const verts = pos.count
    const tris = idx.count / 3
    const header = 12
    const posBytes = verts * 12
    const norBytes = verts * 12
    const uvBytes = verts * 8
    const idxBytes = idx.count * 4
    const total = header + posBytes + norBytes + uvBytes + idxBytes
    const out = new ArrayBuffer(total)
    const dv = new DataView(out)
    dv.setUint32(0, verts, true)
    dv.setUint32(4, idx.count, true)
    let off = header
    for (let i = 0; i < verts; i++) {
      dv.setFloat32(off + i * 12, pos.getX(i), true)
      dv.setFloat32(off + i * 12 + 4, pos.getY(i), true)
      dv.setFloat32(off + i * 12 + 8, pos.getZ(i), true)
    }
    off += posBytes
    if (nor) {
      for (let i = 0; i < verts; i++) {
        dv.setFloat32(off + i * 12, nor.getX(i), true)
        dv.setFloat32(off + i * 12 + 4, nor.getY(i), true)
        dv.setFloat32(off + i * 12 + 8, nor.getZ(i), true)
      }
    }
    off += norBytes
    if (uv) {
      for (let i = 0; i < verts; i++) {
        dv.setFloat32(off + i * 8, uv.getX(i), true)
        dv.setFloat32(off + i * 8 + 4, uv.getY(i), true)
      }
    } else {
      for (let i = 0; i < verts; i++) {
        dv.setFloat32(off + i * 8, i % 2, true)
        dv.setFloat32(off + i * 8 + 4, 0.5, true)
      }
    }
    off += uvBytes
    for (let i = 0; i < idx.count; i++) dv.setUint32(off + i * 4, idx.getX(i), true)

    const file = `${slug}.bin`
    fs.writeFileSync(path.join(meshOut, file), Buffer.from(out))
    written.add(slug)

    baked.computeBoundingBox()
    const bb = baked.boundingBox
    const meta = {
      file,
      verts,
      tris,
      bbox: {
        min: bb.min.toArray().map((v) => Math.round(v * 1000) / 1000),
        max: bb.max.toArray().map((v) => Math.round(v * 1000) / 1000)
      },
      source: pn
    }
    index[key] ??= meta
    guidMeshes.push({ name: key, ...meta })
    files++
  }
  if (guidMeshes.length) byGuid[guid] = guidMeshes
  if (parsed % 25 === 0) console.log(`  …已解析 ${parsed} 个 FBX，收录 ${files} 个网格`)
}

fs.writeFileSync(path.join(meshOut, 'index.json'), JSON.stringify({ count: files, meshes: index, byGuid: byGuid }))
console.log(`✓ ${path.join(meshOut, 'index.json')}`)
console.log(`  网格 ${files} / FBX 成功 ${parsed} / 失败 ${failed} / 需要 ${wanted.size}`)


