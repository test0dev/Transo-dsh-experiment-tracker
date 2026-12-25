import { initial, type Design } from '../design/model.ts'
import { referenceDesign } from './designLink.ts'
import { preset } from '../../data/protocol/sample.ts'
import type { Body, Project, Hit } from '../../data/protocol/model.ts'
import {
  emptyBody,
  findHits,
  matches,
  refLabel,
  methodLabel,
  describe,
} from '../../data/protocol/model.ts'

export type Personal = { id: string; revision: number; updated: number; archived: boolean; body: Body }
export type Library = { retired?: string[]; catalog: Project[]; docs: Personal[]; favorites: string[] }
export type Entry = {
  id: string
  title: string
  code: string
  subtitle: string
  art: string
  cover?: string
  doc?: Personal
  hits?: Hit[]
}
export type Filters = { query: string; domain: string; origin: string; starred: boolean }

export function entries(library: Library, filters: Filters, zh: boolean) {
  const { query, domain, origin, starred } = filters
  const rows: Entry[] = []
  const accept = (id: string, category: string) =>
    (!domain || category === domain) && (!starred || library.favorites.includes(id))
  if (origin !== 'builtin')
    for (const doc of library.docs) {
      const b = doc.body
      if (
        doc.archived !== (origin === 'archive') ||
        !accept(doc.id, b.domain) ||
        !matches(
          query,
          b.title,
          b.code,
          b.method,
          b.domain,
          ...b.refs.map((r) => r.title + ' ' + refLabel(r)),
        )
      )
        continue
      rows.push({
        id: doc.id,
        title: b.title,
        code: b.code ?? '',
        art: b.art,
        cover: b.cover,
        subtitle: (zh ? '个人模板' : 'Personal') + ' · ' + b.method,
        doc,
      })
    }
  if (!origin || origin === 'builtin')
    for (const p of library.catalog) {
      if (!accept(p.id, p.domain)) continue
      const hits = findHits(p, query)
      const first = hits[0]
      if (!first) continue
      const exact = hits.length === 1 && !!query
      rows.push({
        id: p.id,
        title: methodLabel(p),
        code: p.id,
        art: exact ? first.method.art : p.id,
        subtitle: exact
          ? [first.method.name, first.source?.sku].filter(Boolean).join(' · ')
          : zh
            ? describe(p)
            : p.methods.length > 1
              ? p.methods.length + ' methods'
              : first.method.en,
        hits,
      })
    }
  return rows
}

export const endpoint = '/api/transo-experiment-tracker/protocols'
export const artUrl = (key: string) => endpoint + '?art=' + encodeURIComponent(key || 'neutral')
export async function request<T>(payload?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(endpoint, {
    signal,
    ...(payload
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      : {}),
  })
  if (!response.ok) throw new Error(String(response.status))
  return response.json()
}

export function template({ project: p, method: m, source }: Hit, designs: Design[] = []): Body {
  const examples = initial(true)
  const plate = examples.find((d) => d.kind === 'plate')
  const gel = examples.find((d) => d.gel?.family === 'protein')
  const dna = examples.find((d) => d.gel?.family === 'nucleic')
  const flow = examples.find((d) => d.kind === 'flow')
  const drawing = (
    { plate: m.id.endsWith('03') ? undefined : plate, gel, dna, flow } as Record<
      string,
      Design | undefined
    >
  )[p.sample]
  const refs = source
    ? [source, ...m.refs.filter((r) => r.id !== source.id && r.type !== source.type)]
    : m.refs
  const b = emptyBody(p.title, p.domain, m.art)
  b.code = p.id
  if (m.designId) b.designRef = referenceDesign(m.designId, designs)
  const method = m.name
  const columns = p.fields.split('、')
  b.blocks.push({
    id: 'records-' + m.id,
    section: 11,
    kind: 'table',
    caption: '数据记录 · ' + method,
    data: '',
    table: [columns, columns.map(() => ''), columns.map(() => '')],
  })
  b.method = method
  b.refs = refs
  const tag = source ? ' · ' + [source.vendor, source.sku].filter(Boolean).join(' ') : ''
  const mapping = preset(m.id)
  const notes = mapping
    ? ''
    : drawing
      ? drawing.kind === 'plate'
        ? '孔位坐标与分组名称在设计图中对应。颜色只用于区分分组。'
        : drawing.kind === 'flow'
          ? '分组矩阵记录行列标签。封面散点图仅用于识别项目。'
          : '泳道索引、标注和刻度保存在设计图中。条带为布局示意，不代表实测结果。'
      : '记录样本编号、分组依据与文件之间的对应关系，可附设计图。'
  if (drawing) {
    drawing.id = 'sample-' + m.id
    drawing.updated = 0
    b.designs = [
      { id: drawing.id, rev: 1, model: drawing, label: drawing.name, source: '实验管理 · 设计库示例' },
    ]
  }
  if (mapping)
    b.designs = [{ id: 'sample-' + m.id, rev: 1, label: mapping.name, mapping, source: '设计库示例' }]
  b.sections = [
    [p.id, m.id, p.domain, method, m.en].join(' · ') +
      tag +
      '\n文档性质　实验记录模板，需结合所选产品及本单位审核文件补全。',
    '记录' + p.goal + '，保留从原始记录到报告结论的对应关系。',
    p.title + ' / ' + method + '。' + p.note,
    m.overview,
    '记录经核对的安全资料版本、适用范围和审核人。未关联资料时请标记待核实。',
    '产品名称、货号、批次及耗材规格可在右侧关联。' +
      (refs.some((r) => r.type === '试剂盒') ? '具体产品见试剂盒来源。' : ''),
    '记录设备编号、型号、采集软件及校准记录索引。',
    '文档核对　填写项目、负责人、日期和批准的 SOP 编号，确认原始记录存放位置。',
    notes,
    '待补充　请在个人副本中引用本单位已核对的操作文件，记录实际执行情况与偏差。',
    '核对' + p.qc + '。请记录本次判定依据和复核人。',
    '请保留原始记录和分析版本，注明更改原因。',
    '记录异常对应的样本或文件、影响范围、处理决定及复核状态。',
    '右侧列出当前方法的参考资料。引用产品文件时，请核对产品货号、修订版和页码。',
    '基础记录模板 v1.0。',
  ]
  return b
}
