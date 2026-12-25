import { wellReadings } from './readings.ts'
import { numberDesigns } from '../../data/designCode.ts'
import { colors, validScale, parseDesigns } from '../../data/designValidation.ts'
export { colors, sizes, newGel, validScale, validTemplate } from '../../data/designValidation.ts'
import { stores } from '../../data/storage.ts'
export { designKey as key } from '../../data/keys.ts'
import type { Kind, Label, Well, Reading, GelFamily, Gel, Design } from '../../data/design.ts'
export type { Kind, Label, Well, GelFamily, GelTemplate, Gel, Design } from '../../data/design.ts'
import { kinds } from '../../data/design.ts'
export { kinds } from '../../data/design.ts'
import { make, defaults, withDemoReadings } from '../../data/designFactory.ts'
export function colorInk(color: string) {
  const light =
    /^#[a-f0-9]{6}$/i.test(color) &&
    [0.299, 0.587, 0.114].reduce(
      (sum, k, j) => sum + k * parseInt(color.slice(j * 2 + 1, j * 2 + 3), 16),
      0,
    ) > 161
  return light ? '#192733' : 'white'
}
export { make, defaults } from '../../data/designFactory.ts'
export function conditions(d: Design, i: number) {
  return [d.marks[i]!, ...(d.wells?.[i]?.extra ?? [])].filter(Boolean)
}
export function hasMark(d: Design, i: number) {
  return !!(d.marks[i] || d.wells?.[i] || d.readings?.[i]?.length)
}
export function markerFreeSize(d: Design) {
  return d.rows * (d.cols - Object.keys(d.gel?.references ?? {}).length)
}
export function countMarks(d: Design) {
  return d.marks.filter((m, i) => m || d.wells?.[i]).length
}
export function labelUnit(l: Label) {
  return [l.numeratorUnit, l.denominatorUnit].filter(Boolean).join('/')
}
export function withConcentration(l: Label, value: string, unit: string): Label {
  const concentration = value.trim()
  const [numerator, ...rest] = unit.trim().split('/')
  return {
    ...l,
    concentration,
    numeratorUnit: concentration ? numerator?.trim() : '',
    denominatorUnit: concentration ? rest.join('/').trim() : '',
  }
}
export function concentration(l: Label) {
  if (!l.concentration?.trim()) return ''
  return [l.concentration, labelUnit(l)].filter(Boolean).join(' ')
}
export const readingText = (r: Reading) => [r.metric, r.value, r.unit].join(' ').trim()
function storeWell(wells: Record<number, Well>, i: number, value: Well) {
  if (
    value.name ||
    value.note ||
    value.color ||
    value.sampled ||
    value.readings?.length ||
    value.extra?.length
  )
    wells[i] = value
  else delete wells[i]
}
export function patchWells(d: Design, ids: number[], patch: Partial<Well>) {
  const wells = { ...d.wells }
  for (const i of ids) storeWell(wells, i, { ...wells[i], ...patch })
  return { wells }
}
export function patchReadings(d: Design, i: number, items: Reading[]): Partial<Design> {
  if (d.kind === 'plate') return patchWells(d, [i], { readings: items })
  if (d.gel?.references?.[i % d.cols]) return {}
  const readings = { ...d.readings }
  if (items.length) readings[i] = items
  else delete readings[i]
  return { readings }
}
export function assign(d: Design, ids: number[], m: number, mode: 'set' | 'add' | 'remove' = 'set') {
  const marks = d.marks.slice(),
    wells = { ...d.wells }
  for (const i of ids) {
    if (d.gel?.references?.[i % d.cols]) continue
    const old = conditions(d, i).filter((n) => n !== m)
    const groups = mode === 'set' ? (m ? [m] : []) : mode === 'add' ? [...old, m] : old
    marks[i] = groups[0] ?? 0
    if (d.kind === 'plate') storeWell(wells, i, { ...wells[i], extra: groups.slice(1) })
  }
  return d.kind === 'plate' ? { marks, wells } : { marks }
}
export function erase(d: Design, ids: number[]) {
  const marks = d.marks.slice(),
    wells = { ...d.wells }
  for (const i of ids) {
    marks[i] = 0
    // Clearing annotations must not delete measurements.
    storeWell(wells, i, { readings: wellReadings(wells[i]) })
  }
  return d.kind === 'plate' ? { marks, wells } : { marks }
}
export function gelTitle(family: GelFamily, zh: boolean) {
  return family === 'protein' ? (zh ? '蛋白电泳' : 'Protein gel') : zh ? '核酸电泳' : 'Nucleic acid gel'
}
export function unit(gel: Gel) {
  return gel.family === 'protein' ? 'kDa' : gel.kb ? 'kb' : 'bp'
}
export function tick(gel: Gel, row: number) {
  const n = gel.scale[row]!
  return String(gel.kb ? n / 1000 : n)
}
export function parseGelScale(g: Gel, text: string) {
  const values = text
    .trim()
    .split(/[,，\s]+/)
    .map((v) => (g.kb ? Number((Number(v) * 1000).toFixed(8)) : Number(v)))
  return values.length === g.scale.length &&
    validScale(values) &&
    (g.family !== 'nucleic' || values.every(Number.isInteger))
    ? values
    : null
}

export function sizeLabel(kind: Kind, r: number, c: number, zh: boolean) {
  return kind === 'plate'
    ? r * c + (zh ? ' 孔' : ' wells')
    : kind === 'gel'
      ? c + (zh ? ' 泳道' : ' lanes')
      : kind === 'flow'
        ? r + ' × ' + c
        : zh
          ? '文档'
          : 'Document'
}
export function initial(zh: boolean) {
  const names = zh
    ? ['四色分区示例', '条带标注示例', '分组矩阵示例', '影像交接示例']
    : ['Color regions', 'Band annotations', 'Group matrix', 'Image handover']
  const items = kinds.map((kind, i) => make(kind, names[i]!, zh, defaults[kind], true))
  items.splice(
    2,
    0,
    make('gel', zh ? '核酸片段示例' : 'Fragment annotations', zh, defaults.gel, true, 'nucleic'),
  )
  // Stable IDs let repeated example imports preserve edits and references.
  return numberDesigns(
    items.map((item) => ({
      ...withDemoReadings(item, zh),
      id: 'builtin-' + (item.gel?.family ?? item.kind),
      updated: 0,
    })),
  )
}
export function rectangle(d: Design, a: number, b: number) {
  const out: number[] = []
  for (let r = Math.floor(Math.min(a, b) / d.cols); r <= Math.floor(Math.max(a, b) / d.cols); r++)
    for (let c = Math.min(a % d.cols, b % d.cols); c <= Math.max(a % d.cols, b % d.cols); c++)
      out.push(r * d.cols + c)
  return out
}
export function removeLabel(d: Design, i: number) {
  const remap = (m: number) => (m === i + 1 ? 0 : m > i + 1 ? m - 1 : m)
  const wells: Record<number, Well> = {}
  const marks = d.marks.map((_, j) => {
    const ids = conditions(d, j).map(remap).filter(Boolean)
    if (d.wells?.[j]) storeWell(wells, j, { ...d.wells[j], extra: ids.slice(1) })
    return ids[0] ?? 0
  })
  return {
    ...d,
    ...(d.wells ? { wells } : {}),
    labels: d.labels.filter((_, j) => i !== j),
    marks,
  }
}
export function load(zh: boolean, input?: string): { items: Design[]; error: boolean } {
  try {
    const raw = input ?? stores.designs.raw()
    return { items: raw === null ? [] : parseDesigns(raw), error: false }
  } catch {
    return { items: [], error: true }
  }
}

export function cellName(d: Design, i: number) {
  const r = Math.floor(i / d.cols),
    c = i % d.cols
  if (d.gel) return 'L' + (c + 1) + ' · ' + tick(d.gel, r) + ' ' + unit(d.gel)
  if (d.kind === 'plate') return String.fromCharCode(65 + r) + (c + 1)
  return d.rowNames[r] + ' / ' + d.colNames[c]
}

// Translate a selection atomically, including overlapping moves. Never overwrite unrelated marks.
export function moveMarks(d: Design, selection: number[], from: number, to: number) {
  const sources = selection.filter((i) => hasMark(d, i))
  if (!sources.length || !sources.includes(from) || to < 0 || to >= d.marks.length) return
  const dx = (to % d.cols) - (from % d.cols)
  const targets = sources.map((i) => i + to - from)
  const marks = d.marks.slice()
  const wells = { ...d.wells }
  const readings = { ...d.readings }
  for (const i of sources) {
    delete readings[i]
    marks[i] = 0
    delete wells[i]
  }
  if (
    targets.some(
      (j, n) =>
        j < 0 ||
        j >= marks.length ||
        d.gel?.references?.[j % d.cols] ||
        j % d.cols !== (sources[n]! % d.cols) + dx ||
        marks[j] ||
        wells[j] ||
        readings[j]?.length,
    )
  )
    return
  targets.forEach((j, n) => {
    marks[j] = d.marks[sources[n]!]!
    const well = d.wells?.[sources[n]!]
    if (well) wells[j] = well
    const items = d.readings?.[sources[n]!]
    if (items) readings[j] = items
  })
  return { marks, targets, ...(d.readings ? { readings } : {}), ...(d.wells ? { wells } : {}) }
}

export const home = { scale: 1, x: 0, y: 0 }
export function zoomAt(v: typeof home, next: number, x: number, y: number) {
  const scale = Math.min(6, Math.max(0.4, next))
  return { scale, x: x - ((x - v.x) * scale) / v.scale, y: y - ((y - v.y) * scale) / v.scale }
}

// Rendering and marquee selection use the same well centers, including the space for coordinates.
export function plateGrid(d: Design, width: number, height: number, readings = false) {
  const left = 36,
    top = 32,
    dx = (width - left) / d.cols,
    dy = (height - top) / d.rows
  const coordSize = readings ? 0 : Math.min(12, Math.min(dx, dy) * 0.235)
  return { left, top, dx, dy, coordSize, offset: coordSize * 0.55 }
}
export function wellsInBox(
  d: Design,
  grid: Pick<ReturnType<typeof plateGrid>, 'left' | 'top' | 'dx' | 'dy' | 'offset'>,
  view: typeof home,
  box: { left: number; top: number; width: number; height: number },
) {
  const result: number[] = []
  for (let row = 0; row < d.rows; row++) {
    const y = view.y + (grid.top + (row + 0.5) * grid.dy - grid.offset) * view.scale
    if (y < box.top || y > box.top + box.height) continue
    for (let col = 0; col < d.cols; col++) {
      const x = view.x + (grid.left + (col + 0.5) * grid.dx) * view.scale
      if (x >= box.left && x <= box.left + box.width) result.push(row * d.cols + col)
    }
  }
  return result
}

export function plateSummary(d: Design, zh: boolean) {
  return plateFields(d, zh).join('  ·  ')
}
export function plateFields(d: Design, zh: boolean) {
  const p = d.plate
  return [
    p?.code,
    p?.owner,
    p?.date,
    p?.finalUL != null && (zh ? '每孔 ' : 'Per well ') + p.finalUL + ' μL',
    p?.extraPercent != null && (zh ? '余量 ' : 'Extra ') + p.extraPercent + '%',
  ].filter(Boolean)
}

export function plateSample(zh: boolean) {
  const d = make('plate', zh ? '六色分区 · 孔板示例' : 'Six-color plate example', zh, 4)
  d.plate = {
    code: 'DEMO-096',
    owner: zh ? '示例组' : 'Demo team',
    date: '2026-12-18',
    finalUL: 100,
    extraPercent: 10,
  }
  d.notes = zh
    ? '虚构数据，仅供预览。A2 和 B3 展示多条件，切换单孔标记查看独立编号。'
    : 'Mock data only. A2 and B3 have multiple conditions. Switch to well labels for individual IDs.'
  const names = zh
    ? ['雾蓝', '青瓷', '琥珀', '莓紫', '珊瑚', '石墨']
    : ['Mist', 'Jade', 'Amber', 'Berry', 'Coral', 'Graphite']
  d.labels = [1, 0, 3, 2, 4, 7].map((k, i) => {
    const unit = i < 3 ? 'μg/mL' : 'nM'
    return withConcentration(
      {
        name: names[i]!,
        color: colors[k]!,
        note: (zh ? '示例色卡 ' : 'Demo swatch ') + String.fromCharCode(65 + i),
        stock: 100,
        stockUnit: unit,
        additionUL: i + 1,
      },
      String(i + 1),
      unit,
    )
  })
  d.wells = {}
  let seq = 0
  for (let i = 0; i < 96; i++) {
    const r = Math.floor(i / 12),
      c = i % 12
    if ((r + c) % 7 === 0) continue
    const id = (Math.floor(c / 2) + Math.floor(r / 2)) % 6
    d.marks[i] = id + 1
    seq++
    d.wells[i] = {
      name: 'S' + String(seq).padStart(2, '0'),
      color: d.labels[id]!.color,
      note: (zh ? '色卡编号 ' : 'Swatch ') + cellName(d, i),
      sampled: seq % 5 === 0,
      extra: i === 1 || i === 14 ? [6] : [],
    }
  }
  return withDemoReadings(d, zh)
}
