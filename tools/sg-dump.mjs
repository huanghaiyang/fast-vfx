// 解析 UberFXSG.shadergraph，把「Disolve」相关节点及其上下游连起来，用来还原真实的抠形数学。
// ShaderGraph 的 JSON：m_Nodes 每项有 m_Type / m_Name / m_SerializedData（base64 或内联字段）/ m_Guid
import fs from 'node:fs'

const path = process.argv[2]
const raw = fs.readFileSync(path, 'utf8')
const j = JSON.parse(raw)
const nodes = j.m_Nodes || j.m_SerializedGraph?.m_Nodes || []
console.log('节点数', nodes.length)

const decode = (n) => {
  const out = {}
  const sd = n.m_SerializedData
  if (typeof sd === 'string') {
    try {
      const buf = Buffer.from(sd, 'base64')
      const txt = buf.toString('utf8')
      const obj = JSON.parse(txt)
      return obj
    } catch { return {} }
  }
  return sd || {}
}

const items = nodes.map((n) => {
  const data = decode(n)
  return {
    guid: n.m_Guid || data.m_Guid,
    type: (n.m_Type || data.m_Type || '').split('.').pop(),
    name: n.m_Name || data.m_Name || '',
    data
  }
})

// 找出名字含 Disolve 的属性节点 / 关键字
const interest = items.filter((i) => /disolve|dissolve/i.test(i.name) || /disolve|dissolve/i.test(JSON.stringify(i.data).slice(0, 4000)))
console.log('含 disolve 的节点:', interest.map((i) => `${i.type}:${i.name}`).join(' | '))

// 打印属性节点清单（含名字），便于定位
const props = items.filter((i) => /PropertyNode/.test(i.type))
console.log('属性节点数', props.length)
console.log(props.map((p) => p.name).filter((n) => /disolve|fade|multiply|additive/i.test(n)).join(', '))

// 导出全部节点类型分布
const types = {}
items.forEach((i) => (types[i.type] = (types[i.type] || 0) + 1))
console.log('类型分布', JSON.stringify(types))

// 保存一份带 guid/类型/名字的清单，供手工追踪
fs.writeFileSync('docs/tmp-shadergraph-nodes.json', JSON.stringify(items.map((i) => ({ guid: i.guid, type: i.type, name: i.name })), null, 1))
console.log('清单已写入 docs/tmp-shadergraph-nodes.json')
