import { check } from './mapping.mjs'

export type Group = { id: string; name: string; color: string }
export type Item = {
  id: string
  kind: 0 | 1 | 2
  parent: string
  code: string
  name: string
  group: string
  note: string
}
export type SampleMap = { name: string; groups: Group[]; nodes: Item[] }
export function checkMap(data: unknown): SampleMap {
  return check(data) as SampleMap
}
export function asMapping(d: SampleMap) {
  return JSON.stringify({ kind: 'sampleMapping', schemaVersion: 1, design: d }, null, 2)
}
// Method ids come from the local design coverage table. Stable identifiers
// keep independently opened copies of the same preset comparable.
const names: Record<string, string> = {
  'BC-P03-M01': '提取样本对应',
  'BC-P03-M02': '组分对应',
  'BC-P09-M01': '配方与批次对应',
  'MB-P02-M01': '膜柱样本对应',
  'MB-P02-M02': '磁珠样本对应',
  'MB-P02-M03': '分离样本对应',
  'MB-P03-M01': '来源与产物对应',
  'MB-P04-M01': '膜柱样本对应',
  'MB-P04-M02': '磁珠样本对应',
  'IM-P06-M01': '样本关联',
  'IM-P06-M02': '组分关联',
}
export function preset(method: string): SampleMap | undefined {
  const name = names[method]
  if (!name) return
  const groups = ['#20897f', '#5485cf', '#9872c3', '#df9060'].map((color, i) => ({
    id: 'g' + i,
    name: ['对照组', '实验组 A', '实验组 B', '实验组 C'][i]!,
    color,
  }))
  const nodes: Item[] = []
  function item(kind: Item['kind'], code: string, name: string, parent = '', group = '') {
    nodes.push({ id: code, kind, code, name, parent, group, note: '' })
  }
  for (let j = 0; j < 2; j++) {
    const batch = 'B-0' + (j + 1)
    item(0, batch, 'Batch 0' + (j + 1))
    for (let i = 0; i < 40; i++) {
      const num = String(j * 40 + i + 1).padStart(3, '0'),
        sample = 'S' + num
      item(1, sample, '样本 ' + num, batch, 'g' + ((i >= 20 ? 2 : 0) + (i % 10 >= 5 ? 1 : 0)))
      item(2, 'R-' + num, '记录 ' + num, sample)
    }
  }
  return { name, groups, nodes }
}
