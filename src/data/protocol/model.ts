import { type SampleMap } from './sample.ts'
import type { Design } from '../design.ts'
export const sections = [
  '文档信息',
  '实验目的',
  '适用范围',
  '实验原理',
  '安全与防护',
  '试剂与耗材',
  '仪器与设备',
  '实验前准备',
  '实验设计',
  '实验流程',
  '质量控制',
  '数据记录与分析',
  '注意事项与异常处理',
  '参考资料',
  '修订历史',
]
export const domains = ['生物化学', '分子生物学', '细胞生物学', '免疫学']
export const refTypes = ['模板', '试剂盒', '仪器', '耗材', '安全资料', '参考资料', '文件']
export type Source = {
  id: string
  title: string
  vendor?: string
  url?: string
  sku?: string
  code?: string
  ver?: string
  type: string
  route?: string
  chapter?: number
  page?: string
}
export type Method = {
  designId?: string
  id: string
  name: string
  en: string
  art: string
  overview: string
  refs: Source[]
}
export type Project = {
  id: string
  title: string
  domain: string
  axis: string
  methods: Method[]
  note: string
  aliases: string
  category: string
  evidence?: { label: string; date: string; counts: number[]; url: string }
  sample: string
  goal: string
  fields: string
  qc: string
}
export type Block = {
  id: string
  section: number
  kind: 'image' | 'table' | 'text'
  caption: string
  data: string
  table?: string[][]
}
export type Drawing = {
  id: string
  label: string
  rev: number
  source: string
  model?: Design
  mapping?: SampleMap
  image?: string
}
export type Body = {
  code?: string
  title: string
  project: string
  domain: string
  method: string
  art: string
  cover?: string
  sections: string[]
  refs: Source[]
  blocks: Block[]
  /** Embedded examples are retained when a library link is selected or removed. */
  designs: Drawing[]
  designRef?: { designId: string; revision: number; snapshot?: Design }
}
export type Hit = { project: Project; method: Method; source?: Source }
export const normalized = (x: string) => x.toLowerCase().replace(/[\s\-–_·.™®]/g, '')
export const matches = (q: string, ...args: unknown[]) =>
  normalized(args.filter(Boolean).join(' ')).includes(normalized(q))
export const matchesRef = (r: Source, q: string) => matches(q, r.title, r.vendor, r.sku, r.code, r.ver)
export const urlOK = (s: string) => /^https?:\/\/[^/]/i.test(s) && URL.canParse(s)
export const refLabel = (r: Source) =>
  [r.vendor, r.sku, r.code, r.ver, r.page].filter(Boolean).join(' · ')
export const methodLabel = (p: Project) => (p.sample === 'gel' ? 'Western Blot 蛋白质免疫印迹' : p.title)
export function describe(p: Project) {
  return (
    (
      {
        gel: '12 条泳道',
        plate: 'BCA 法示意 · 共 3 种方法',
        nuc: '细胞核荧光标记',
        stain: '蛋白质凝胶电泳',
        dna: '核酸片段分离',
        flow: '细胞群分布示意',
      } as Record<string, string>
    )[p.sample] ||
    (p.methods.length > 1 ? p.axis + ' · ' + p.methods.length + ' 种方法' : p.methods[0]!.en)
  )
}
export function findHits(p: Project, q: string): Hit[] {
  if (normalized(q) === 'qrtpcr' && p.id === 'MB-P01') return [{ project: p, method: p.methods[1]! }]
  const general = !q || matches(q, p.title, p.id, p.domain, p.aliases, p.goal, p.category)
  const hits = p.methods.flatMap((method) => {
    const source = method.refs.find((r) => q && matchesRef(r, q))
    return source || matches(q, method.name, method.en, method.id)
      ? [{ project: p, method, source }]
      : []
  })
  if (!q) return p.methods.map((method) => ({ project: p, method }))
  if (
    !general ||
    (hits.length &&
      (!matches(q, p.title) ||
        p.methods.some((m) => normalized(m.en) === normalized(q) && normalized(q) !== 'qpcr')))
  )
    return hits
  return p.methods.map((method) => ({
    project: p,
    method,
    source: hits.find((h) => h.method === method)?.source,
  }))
}
export function emptyBody(title: string, domain = domains[0]!, art = 'BC-P01'): Body {
  return {
    title,
    domain,
    art,
    method: '自定义',
    project: '',
    sections: Array(15).fill(''),
    blocks: [],
    refs: [],
    designs: [],
  }
}
