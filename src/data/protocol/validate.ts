import { checkMap } from './sample.ts'
import { urlOK, type Body } from './model.ts'
import { validTemplate, validWells, validScale } from '../designValidation.ts'
import type { Design } from '../design.ts'
export const imageURL = (s: string) => /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(s)
const stringArray = (a: unknown, n: number) =>
  Array.isArray(a) && a.length === n && a.every((s) => typeof s === 'string' && s.length < 500)
export function checkedDesign(d: Design & { schemaVersion?: number }): Design {
  const bad = () => {
    throw Error('设计 JSON 格式不正确。请使用设计库导出的孔板、电泳或流式矩阵文件。')
  }
  if (
    !d ||
    !['plate', 'gel', 'flow'].includes(d.kind) ||
    (d.schemaVersion != null && d.schemaVersion !== 1)
  )
    bad()
  const { rows: r, cols: c, labels, marks } = d
  if (
    ![r, c].every((x) => Number.isInteger(x) && x > 0 && x <= 128) ||
    r * c > 2048 ||
    !stringArray(d.colNames, c) ||
    !stringArray(d.rowNames, r)
  )
    bad()
  if (
    !Array.isArray(labels) ||
    labels.length > 32 ||
    labels.some(
      (l) =>
        typeof l.name !== 'string' ||
        l.name.length > 256 ||
        !/^#[0-9a-f]{6}$/i.test(l.color) ||
        (l.concentration != null && typeof l.concentration !== 'string'),
    )
  )
    bad()
  if (
    !Array.isArray(marks) ||
    marks.length !== r * c ||
    marks.some((x) => !Number.isInteger(x) || x < 0 || x > labels.length) ||
    !validWells(d)
  )
    bad()
  if (d.kind === 'gel') {
    const gel = d.gel
    if (
      !gel ||
      !['nucleic', 'protein'].includes(gel.family) ||
      !Array.isArray(gel.scale) ||
      gel.scale.length !== r ||
      !validScale(gel.scale) ||
      !Array.isArray(gel.guides) ||
      (gel.template && !validTemplate(gel.template)) ||
      !Object.values(gel.references || {}).every(validTemplate)
    )
      bad()
  } else if (d.gel) bad()
  if (typeof d.name !== 'string') bad()
  return structuredClone(d)
}
export function safeBody(x: Body) {
  if (
    !x ||
    ![x.title, x.method, x.domain, x.project, x.art].every((t) => typeof t === 'string') ||
    !Array.isArray(x.sections) ||
    x.sections.length !== 15 ||
    x.sections.some((v) => typeof v !== 'string') ||
    !Array.isArray(x.blocks) ||
    !Array.isArray(x.designs) ||
    !Array.isArray(x.refs)
  )
    throw Error('无效的方案导出文件')
  if (
    !x.title.trim() ||
    x.title.length > 300 ||
    [...x.blocks, ...x.refs, ...x.designs].some((v) => !v || typeof v.id !== 'string')
  )
    throw Error('模板名称或编号无效')
  if (x.cover != null && (typeof x.cover !== 'string' || !imageURL(x.cover))) throw Error('封面数据无效')
  if (x.designRef !== undefined) {
    const { designId, revision, snapshot } = x.designRef
    if (
      typeof designId !== 'string' ||
      !designId.trim() ||
      !Number.isSafeInteger(revision) ||
      revision < 1
    )
      throw Error('设计引用无效')
    if (snapshot) {
      if (
        snapshot.id !== designId ||
        !Number.isFinite(snapshot.updated) ||
        typeof snapshot.name !== 'string'
      )
        throw Error('设计快照与引用不匹配')
      if (snapshot.kind === 'doc') {
        if (typeof snapshot.notes !== 'string') throw Error('设计文档无效')
      } else checkedDesign(snapshot)
    }
  }
  for (const d of x.designs) {
    if ([d.mapping, d.image, d.model].filter(Boolean).length !== 1) throw Error('设计内容无效')
    if (d.mapping) checkMap(d.mapping)
    else if (d.model) checkedDesign(d.model)
    else if (!d.image || !imageURL(d.image)) throw Error('设计图数据无效')
    if (typeof d.label !== 'string' || typeof d.source !== 'string' || !Number.isInteger(d.rev))
      throw Error('设计版本无效')
  }
  for (const b of x.blocks)
    if (
      !Number.isInteger(b.section) ||
      b.section < 0 ||
      b.section > 14 ||
      typeof b.caption !== 'string' ||
      typeof b.data !== 'string' ||
      !['table', 'text', 'image'].includes(b.kind) ||
      (b.kind === 'image' && !imageURL(b.data)) ||
      (b.kind === 'table' &&
        (!Array.isArray(b.table) ||
          !b.table.length ||
          !b.table.every((t) => Array.isArray(t) && t.every((l) => typeof l === 'string'))))
    )
      throw Error('附加内容无效')
  for (const r of x.refs)
    if (
      !r ||
      typeof r.title !== 'string' ||
      Object.values(r).some((v) => v != null && typeof v !== 'string' && typeof v !== 'number') ||
      (r.url && !urlOK(r.url)) ||
      (r.route && !/^(tpl|doc)\/[a-zA-Z0-9/-]+$/.test(r.route))
    )
      throw Error('引用数据无效')
  return x
}
