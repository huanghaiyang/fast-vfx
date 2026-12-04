// 解析节点槽位：ShaderGraph 的槽是独立对象，这里把 node.m_Slots → slot doc 的默认值打印出来，
// 再配合 m_Edges 还原 Remap / Smoothstep 的真实公式与常量。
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
const short = (id) => (byId.get(id) || {}).m_Type?.split('.').pop() || String(id).slice(0, 6)

const show = (nodeId) => {
  const n = byId.get(nodeId)
  if (!n) { console.log('缺节点', nodeId); return }
  console.log(`\n===== ${short(nodeId)} ${n.m_Name || ''} (${nodeId}) =====`)
  const slots = (n.m_Slots || []).map((s) => byId.get(s.m_Id)).filter(Boolean)
  slots.forEach((s, i) => {
    const d = s.m_DefaultValue ?? s.m_Value ?? null
    console.log(`  槽[${i}] ${short(s.m_ObjectId)} ${s.m_DisplayName || s.m_Name || ''} default=${JSON.stringify(d)}`)
  })
  const ins = (g.m_Edges || []).filter((e) => e.m_InputSlot?.m_Node?.m_Id === nodeId)
  ins.forEach((e) => {
    const src = byId.get(e.m_OutputSlot?.m_Node?.m_Id) || {}
    console.log(`  入边: 槽[${e.m_InputSlot?.m_SlotId}] <- ${short(e.m_OutputSlot?.m_Node?.m_Id)} ${src.m_Name || ''} (它的槽[${e.m_OutputSlot?.m_SlotId}])`)
  })
}

// 抠形链上的关键节点（来自上一轮追踪）
const ids = process.argv.slice(3)
ids.forEach(show)
