// UberFXSG.shadergraph 是由多个独立 JSON 文档拼起来的（每个对象一段）。
// 这里把它们逐个解析，重建 节点/边，然后从 _Disolve_Fade_Range 顺流而下，
// 打印整条「抠形」计算链的节点类型与参数 —— 这是不猜数学的唯一办法。
import fs from 'node:fs'

const path = process.argv[2]
const raw = fs.readFileSync(path, 'utf8')

/** 按花括号配平切出所有顶层 JSON 对象 */
function splitDocs(text) {
  const docs = []
  let depth = 0
  let start = -1
  let inStr = false
  let esc = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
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
        try { docs.push(JSON.parse(text.slice(start, i + 1))) } catch (e) { /* 跳过坏段 */ }
        start = -1
      }
    }
  }
  return docs
}

const docs = splitDocs(raw)
const byId = new Map()
for (const d of docs) if (d?.m_ObjectId) byId.set(d.m_ObjectId, d)
console.log('文档段', docs.length, '对象', byId.size)

const graph = docs.find((d) => d?.m_Type === 'UnityEditor.ShaderGraph.GraphData')
console.log('GraphData keys:', Object.keys(graph || {}).join(','))

const typeOf = (id) => byId.get(id)?.m_Type?.split('.').pop() || '?'
const nameOf = (id) => {
  const n = byId.get(id)
  return n?.m_Name || n?.m_DisplayName || n?.m_Title || n?.m_RefNameGeneratedByDisplayName || ''
}

/** 槽位 id → 所属节点 id（边是挂在槽位上的，不挂节点） */
const slotOwner = new Map()
for (const n of byId.values()) {
  for (const key of ['m_InputSlots', 'm_OutputSlots']) {
    const arr = n[key]
    if (!Array.isArray(arr)) continue
    for (const s of arr) {
      const sid = s?.m_Id || s?.m_ObjectId || (typeof s === 'string' ? s : null)
      if (sid) slotOwner.set(sid, n.m_ObjectId)
    }
  }
}
console.log('槽位映射', slotOwner.size)

// 找属性节点：PropertyNode 里有 m_RefNameGeneratedByDisplayName = "_Disolve_Fade_Range"
const targets = [...byId.values()].filter((n) => /_Disolve_Fade_Range|_DetailDisolveChannel/.test(JSON.stringify(n.m_OverrideReferenceName || n.m_DefaultReferenceName || n.m_RefNameGeneratedByDisplayName || '')))
console.log('目标属性节点:', targets.map((t) => `${t.m_ObjectId} ${typeOf(t.m_ObjectId)} ${nameOf(t.m_ObjectId)}`))

// 图的边可能在 GraphData.m_Edges 或 m_SerializedGraph 里
const edges = graph?.m_Edges || graph?.m_SerializedGraph?.m_Edges || []
console.log('边数', edges.length, '样例', JSON.stringify(edges[0]))
const outNode = (e) => slotOwner.get(e.m_OutputSlot?.m_Id) || e.m_OutputSlot?.m_Node?.m_Id
const inNode = (e) => slotOwner.get(e.m_InputSlot?.m_Id) || e.m_InputSlot?.m_Node?.m_Id

const consumersOf = (outId) => edges.filter((e) => outNode(e) === outId).map((e) => inNode(e))
const producerOf = (inSlotId) => edges.filter((e) => inNode(e) === inSlotId).map((e) => outNode(e))

const walk = (id, depth = 0, seen = new Set()) => {
  if (depth > 8 || seen.has(id)) return
  seen.add(id)
  const n = byId.get(id)
  const info = []
  for (const k of ['m_Name', 'm_DisplayName', 'm_FunctionName', 'm_FunctionSource', 'm_SourceType', 'm_Value', 'm_Vector4', 'm_DefaultValue', 'm_Min', 'm_Max']) {
    if (n && n[k] !== undefined) info.push(`${k}=${JSON.stringify(n[k]).slice(0, 80)}`)
  }
  console.log(`${'  '.repeat(depth)}- ${typeOf(id)} ${nameOf(id)} ${info.join(' ')}`)
  for (const c of consumersOf(id)) walk(c, depth + 1, seen)
}

for (const t of targets) {
  console.log(`\n===== 追踪 ${nameOf(t.m_ObjectId)}（属性定义 ${t.m_ObjectId}）=====`)
  // ShaderGraph 的「使用」是独立的 PropertyNode，内部 m_Property.m_Id 指回定义
  const usages = [...byId.values()].filter((n) => n.m_ObjectId !== t.m_ObjectId && JSON.stringify(n).includes(t.m_ObjectId))
  console.log('引用该定义的节点:', usages.map((u) => `${typeOf(u.m_ObjectId)}:${nameOf(u.m_ObjectId) || u.m_ObjectId}`).join(' | ') || '无')
  for (const u of usages) walk(u.m_ObjectId)
}
