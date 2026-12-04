// 打印指定类型/名字的 ShaderGraph 节点完整字段（Remap/Smoothstep/Multiply 的常量与连线槽位）
import fs from 'node:fs'

const path = process.argv[2]
const raw = fs.readFileSync(path, 'utf8')
const docs = []
let depth = 0
let start = -1
let inStr = false
let esc = false
for (let i = 0; i < raw.length; i++) {
  const c = raw[i]
  if (inStr) {
    if (esc) esc = false
    else if (c === '\\') esc = true
    else if (c === '"') inStr = false
    continue
  }
  if (c === '"') { inStr = true; continue }
  if (c === '{') { if (depth === 0) start = i; depth++ }
  else if (c === '}') {
    depth--
    if (depth === 0 && start >= 0) {
      try { docs.push(JSON.parse(raw.slice(start, i + 1))) } catch {}
      start = -1
    }
  }
}
const byId = new Map()
docs.forEach((d) => d?.m_ObjectId && byId.set(d.m_ObjectId, d))
const g = docs.find((d) => d.m_Type === 'UnityEditor.ShaderGraph.GraphData')
const short = (id) => (byId.get(id) || {}).m_Type?.split('.').pop() || id.slice(0, 6)

// 找图里所有 Remap / Smoothstep / 两个 Multiply，打印连线（谁进哪个槽）
const wanted = ['RemapNode', 'SmoothstepNode', 'MultiplyNode', 'AddNode', 'SplitNode', 'SaturateNode']
for (const n of byId.values()) {
  const t = n.m_Type?.split('.').pop()
  if (!wanted.includes(t)) continue
  // 只打印抠形链附近的（名字或字段里带 Disolve/Erosion）
  const line = `\n[${t}] ${n.m_ObjectId}`
  console.log(line)
  const keep = ['m_InputMin', 'm_InputMax', 'm_OutputMin', 'm_OutputMax', 'm_Value', 'm_Keyword', 'm_Enabled', 'm_DefaultValue']
  for (const k of keep) if (n[k] !== undefined) console.log('   ', k, JSON.stringify(n[k]))
  if (n.m_InputSlots) {
    for (const s of n.m_InputSlots) {
      const sid = s.m_Id || s.m_ObjectId
      const src = (g.m_Edges || []).find((e) => e.m_InputSlot?.m_Node?.m_Id === n.m_ObjectId && e.m_InputSlot?.m_SlotId === s.m_SlotId)
      console.log(`    输入槽${s.m_SlotId} ${s.m_DisplayName || ''} <- ${src ? short(src.m_OutputSlot.m_Node.m_Id) + '@' + src.m_OutputSlot.m_SlotId : '未连线'}  default=${JSON.stringify(s.m_DefaultValue ?? s.m_Value ?? s.m_Labels ?? '')}`)
      void sid
    }
  }
}
