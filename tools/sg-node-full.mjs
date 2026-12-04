// 完整打印 UberFXSG 里某个节点对象的字段（不裁剪），用于读 Remap / Smoothstep 的常量与槽位默认值
import fs from 'node:fs'
const path = process.argv[2]
const raw = fs.readFileSync(path, 'utf8')
const docs = []
let depth = 0, start = -1, inStr = false, esc = false
for (let i = 0; i < raw.length; i++) {
  const c = raw[i]
  if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue }
  if (c === '"') { inStr = true; continue }
  if (c === '{') { if (depth === 0) start = i; depth++ }
  else if (c === '}') { depth--; if (depth === 0 && start >= 0) { try { docs.push(JSON.parse(raw.slice(start, i + 1))) } catch {} start = -1 } }
}
const byId = new Map(); docs.forEach((d) => d?.m_ObjectId && byId.set(d.m_ObjectId, d))
const g = docs.find((d) => d.m_Type === 'UnityEditor.ShaderGraph.GraphData')

// 逐个 Remap / Smoothstep 打印，并列出它们的入边（用 GraphData.m_Edges）
for (const n of byId.values()) {
  const t = n.m_Type?.split('.').pop()
  if (t !== 'RemapNode' && t !== 'SmoothstepNode') continue
  console.log(`\n===== ${t} ${n.m_ObjectId} =====`)
  console.log(JSON.stringify(n, null, 1))
  const ins = (g.m_Edges || []).filter((e) => e.m_InputSlot?.m_Node?.m_Id === n.m_ObjectId)
  for (const e of ins) {
    const src = byId.get(e.m_OutputSlot?.m_Node?.m_Id) || {}
    console.log(`  输入槽 ${e.m_InputSlot?.m_SlotId} <- ${src.m_Type?.split('.').pop()} ${src.m_Name || src.m_DisplayName || ''}`)
  }
}
