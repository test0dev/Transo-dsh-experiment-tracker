export function check(d) {
  const bad = (m) => {
    throw Error(m)
  }
  if (
    !d ||
    typeof d.name !== 'string' ||
    !d.name.trim() ||
    !Array.isArray(d.nodes) ||
    !Array.isArray(d.groups)
  )
    bad('缺少设计名称、分组或节点。')
  if (d.name.length > 140) bad('设计名称最多 140 个字')
  if (!d.nodes.some((n) => n?.kind === 0)) bad('请保留一个批次')
  if (d.nodes.length > 20000 || d.groups.length > 50) bad('单个设计最多包含 20000 个节点、50 个分组。')
  const validId = (x) => typeof x === 'string' && /^[a-z0-9_-]{1,90}$/i.test(x)
  const codes = new Set(),
    ids = new Map(),
    groups = new Set(),
    names = new Set()
  for (const g of d.groups) {
    if (
      !g ||
      typeof g.name !== 'string' ||
      g.name.length > 60 ||
      g.name.trim() === '未分组' ||
      !validId(g.id) ||
      ['none', ''].includes(g.id) ||
      groups.has(g.id) ||
      !g.name.trim() ||
      names.has(g.name.trim()) ||
      typeof g.color !== 'string' ||
      !/^#[\da-f]{6}$/i.test(g.color)
    )
      bad('请核对分组名称与颜色，分组名称不能重复。')
    groups.add(g.id)
    names.add(g.name.trim())
  }
  for (const n of d.nodes) {
    if (
      !n ||
      !validId(n.id) ||
      ids.has(n.id) ||
      ![0, 1, 2].includes(n.kind) ||
      ['code', 'name', 'note', 'group', 'parent'].some((k) => typeof n[k] !== 'string')
    )
      bad('节点数据不完整。')
    const code = n.code.trim().toUpperCase()
    if (!code || !n.name.trim()) bad('编号和名称不能为空。')
    if (n.code.length > 70 || n.name.length > 120 || n.note.length > 3000)
      bad('编号、名称或备注超出长度限制。')
    if (codes.has(code)) bad('编号重复：' + n.code + '。请修改编号后再试。')
    if (n.group && n.group !== 'none' && !groups.has(n.group)) bad('无法识别 ' + n.code + ' 的分组。')
    if (
      n.pos &&
      (!Array.isArray(n.pos) ||
        n.pos.length !== 2 ||
        n.pos.some((x) => !Number.isFinite(x) || Math.abs(x) > 100000))
    )
      bad('画布位置数据有误。')
    codes.add(code)
    ids.set(n.id, n)
  }
  for (const n of d.nodes)
    if (n.kind === 0 ? n.parent !== '' : !n.parent || ids.get(n.parent)?.kind !== n.kind - 1)
      bad(n.code + ' 的上级类型不匹配。请按批次、来源样本、关联记录的顺序关联。')
  return d
}
