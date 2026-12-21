import {localOwner,type Owned} from '../members.ts'
export const kinds = ['plate', 'gel', 'flow', 'doc'] as const
export type Kind = (typeof kinds)[number]
export const colors = ['#20897f', '#5485cf', '#9872c3', '#df9060', '#d55d76', '#749e53', '#ccab48', '#64788e']
export function colorInk(color: string) {
  const light =
    /^#[a-f0-9]{6}$/i.test(color) &&
    [0.299, 0.587, 0.114].reduce(
      (sum, k, j) => sum + k * parseInt(color.slice(j * 2 + 1, j * 2 + 3), 16),
      0,
    ) > 161
  return light ? '#192733' : 'white'
}
export const sizes = {
  plate: [
    [2, 3],
    [3, 4],
    [4, 6],
    [6, 8],
    [8, 12],
    [16, 24],
  ],
  gel: [
    [12, 8],
    [12, 10],
    [12, 12],
    [12, 15],
  ],
  flow: [
    [6, 4],
    [8, 6],
    [12, 6],
    [16, 8],
  ],
  doc: [[0, 0]],
} as const
export const defaults = { plate: 4, gel: 2, flow: 1, doc: 0 }
export type Label = {
  name: string
  color: string
  stock?: number
  stockUnit?: string
  additionUL?: number
  concentration?: string
  numeratorUnit?: string
  denominatorUnit?: string
  note?: string
  // Preserve legacy color metadata when saving existing designs.
  colorGroupName?: string
  colorGroupHex?: string
}
export type Well = { name?: string; color?: string; note?: string; sampled?: boolean; extra?: number[] }
export function conditions(d: Design, i: number) {
  return [d.marks[i]!, ...(d.wells?.[i]?.extra ?? [])].filter(Boolean)
}
export function hasMark(d: Design, i: number) {
  return !!(d.marks[i] || d.wells?.[i])
}
export function countMarks(d: Design) {
  return d.marks.filter((_, i) => hasMark(d, i)).length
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
function storeWell(wells: Record<number, Well>, i: number, value: Well) {
  if (value.name || value.note || value.color || value.sampled || value.extra?.length) wells[i] = value
  else delete wells[i]
}
export function patchWells(d: Design, ids: number[], patch: Partial<Well>) {
  const wells = { ...d.wells }
  for (const i of ids) storeWell(wells, i, { ...wells[i], ...patch })
  return { wells }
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
    delete wells[i]
  }
  return d.kind === 'plate' ? { marks, wells } : { marks }
}
function validWells(d: Design) {
  if (d.wells === undefined) return true
  return (
    d.kind === 'plate' &&
    Object.entries(d.wells).every(([key, w]) => {
      const i = Number(key)
      return (
        Number.isInteger(i) &&
        i >= 0 &&
        i < d.marks.length &&
        (!w.color || /^#[0-9a-f]{6}$/i.test(w.color)) &&
        (w.name === undefined || typeof w.name === 'string') &&
        (w.note === undefined || typeof w.note === 'string') &&
        (w.sampled === undefined || typeof w.sampled === 'boolean') &&
        (!w.extra ||
          (Array.isArray(w.extra) &&
            w.extra.every((n) => Number.isInteger(n) && n > 0 && n <= d.labels.length)))
      )
    })
  )
}
export type GelFamily = 'protein' | 'nucleic'
export type GelTemplate = {
  ownerId?:string
  id: string
  family: GelFamily
  name: string
  brand: string
  version: string
  bands: { value: number; color: string; highlight: boolean }[]
}
export type Gel = {
  template?: GelTemplate // Legacy, scale-only imports
  references?: Record<number, GelTemplate>
  family: GelFamily
  scale: number[]
  guides: number[]
  kb: boolean
  dark: boolean
  annotations: boolean
}
export function newGel(family: GelFamily): Gel {
  return {
    family,
    scale:
      family === 'protein'
        ? [250, 180, 130, 100, 85, 70, 55, 45, 35, 25, 15, 10]
        : [5000, 4000, 3000, 2500, 2000, 1500, 1200, 1000, 800, 600, 400, 200],
    guides: [],
    kb: false,
    dark: false,
    annotations: true,
  }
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

export function validScale(values: number[]) {
  return (
    values.length >= 2 &&
    values.every((x, i) => Number.isFinite(x) && x > 0 && x <= 1e8 && (i === 0 || values[i - 1]! > x))
  )
}
export type Design = Owned & {
  plate?: { code?: string; owner?: string; date?: string; finalUL?: number; extraPercent?: number }
  wells?: Record<number, Well>
  wellLabelMode?: boolean
  gel?: Gel
  id: string
  kind: Kind
  name: string
  updated: number
  pinned: boolean
  rows: number
  cols: number
  marks: number[]
  labels: Label[]
  rowNames: string[]
  colNames: string[]
  notes: string
}
export const key = 'transo.experiment-tracker.design.v1'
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
export function make(
  kind: Kind,
  name: string,
  zh: boolean,
  size: number,
  sample = false,
  family: GelFamily = 'protein',
): Design {
  const [rows, cols] = sizes[kind][size]!
  const prefix = kind === 'plate' ? (zh ? '条件 ' : 'Condition ') : zh ? '分组 ' : 'Group '
  const labels = colors
    .slice(0, kind === 'plate' ? 4 : 3)
    .map((color, i) => ({ color, name: prefix + String.fromCharCode(65 + i) }))
  const marks = Array.from({ length: rows * cols }, (_, i) => {
    if (!sample) return 0
    const r = Math.floor(i / cols),
      c = i % cols
    if (kind === 'plate') return (r + c) % 11 === 0 ? 0 : 1 + ((Math.floor(c / 3) + Math.floor(r / 4)) % 4)
    if (kind === 'gel' && family === 'nucleic')
      return r === 3 && c % 3 === 0 ? 1 : r === 7 && c % 2 === 1 ? 2 : r === 10 && c % 3 !== 0 ? 3 : 0
    if (kind === 'gel')
      return r === 2 && c % 4 !== 1 ? 1 : r === 5 && c % 3 !== 0 ? 2 : r === 8 + (c % 3 === 0 ? 1 : 0) ? 3 : 0
    return (c + r) % 4 === 0 ? 0 : 1 + (c % 3)
  })
  const names = (n: number, prefix: string) =>
    Array.from({ length: n }, (_, i) => prefix + String(i + 1).padStart(2, '0'))
  if (kind === 'gel')
    labels.forEach((label, i) => {
      const prefix = family === 'protein' ? (zh ? '蛋白 ' : 'Protein ') : zh ? '片段 ' : 'Fragment '
      label.name = prefix + String.fromCharCode(65 + i)
    })
  return {
    ...(kind === 'gel' ? { gel: newGel(family) } : {}),
    ownerId: localOwner.id,
    id: crypto.randomUUID(),
    kind,
    name,
    rows,
    cols,
    labels,
    marks,
    updated: Date.now(),
    pinned: false,
    rowNames: names(rows, 'S'),
    colNames: names(cols, kind === 'gel' ? 'L' : 'C'),
    notes:
      sample && kind === 'doc'
        ? zh
          ? '影像归档 · 周五交接\n\n已复核 22 / 24 张图像。\n\n□ 核对 IMG-07 编号\n□ 补充 IMG-19 原图路径'
          : 'Friday handover\n\n22 / 24 images reviewed.\n\n□ Review IMG-07\n□ Locate IMG-19'
        : '',
  }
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
  return items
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
export function load(zh: boolean): { items: Design[]; error: boolean } {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return { items: initial(zh), error: false }
    const items: Design[] = JSON.parse(raw)
    if (
      !Array.isArray(items) ||
      !items.every(
        (d) =>
          kinds.includes(d.kind) &&
          (d.kind === 'gel' && d.gel
            ? d.rows === d.gel.scale.length &&
              Number.isInteger(d.cols) &&
              d.cols > 0 &&
              d.colNames.length === d.cols
            : sizes[d.kind].some(([r, c]) => r === d.rows && c === d.cols)) &&
          (d.kind === 'gel'
            ? !d.gel ||
              (['protein', 'nucleic'].includes(d.gel.family) &&
                validScale(d.gel.scale) &&
                (!d.gel.template ||
                  (validTemplate(d.gel.template) && d.gel.template.family === d.gel.family)) &&
                (!d.gel.references ||
                  Object.entries(d.gel.references).every(([key, item]) => {
                    const col = Number(key)
                    return (
                      Number.isInteger(col) &&
                      col >= 0 &&
                      col < d.cols &&
                      validTemplate(item) &&
                      item.family === d.gel!.family &&
                      item.bands.every((b) => d.gel!.scale.includes(b.value)) &&
                      !d.marks.some((m, i) => m && i % d.cols === col)
                    )
                  })) &&
                Array.isArray(d.gel.guides) &&
                d.gel.guides.every((i) => Number.isInteger(i) && i >= 0 && i < d.rows - 1) &&
                ['kb', 'dark', 'annotations'].every((k) => typeof d.gel![k as keyof Gel] === 'boolean'))
            : !d.gel) &&
          typeof d.name === 'string' &&
          typeof d.notes === 'string' &&
          typeof d.id === 'string' &&
          validWells(d) &&
          Array.isArray(d.labels) &&
          d.labels.every(
            (l) =>
              typeof l.name === 'string' &&
              (d.kind === 'plate' || d.kind === 'gel'
                ? typeof l.color === 'string' && /^#[0-9a-f]{6}$/i.test(l.color)
                : colors.includes(l.color)),
          ) &&
          d.marks.length === d.rows * d.cols &&
          d.marks.every((m) => Number.isInteger(m) && m >= 0 && m <= d.labels.length) &&
          [d.rowNames, d.colNames].every((a) => Array.isArray(a) && a.every((n) => typeof n === 'string')),
      )
    )
      throw Error()
    for (const item of items) {
      item.ownerId ??= localOwner.id
      if (item.kind === 'gel' && !item.gel) item.gel = newGel('protein')
    }
    return { items, error: false }
  } catch {
    return { items: initial(zh), error: true }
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
  for (const i of sources) {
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
        wells[j],
    )
  )
    return
  targets.forEach((j, n) => {
    marks[j] = d.marks[sources[n]!]!
    const well = d.wells?.[sources[n]!]
    if (well) wells[j] = well
  })
  return { marks, targets, ...(d.wells ? { wells } : {}) }
}

export const home = { scale: 1, x: 0, y: 0 }
export function zoomAt(v: typeof home, next: number, x: number, y: number) {
  const scale = Math.min(6, Math.max(0.4, next))
  return { scale, x: x - ((x - v.x) * scale) / v.scale, y: y - ((y - v.y) * scale) / v.scale }
}

// Rendering and marquee selection use the same well centers, including the space for coordinates.
export function plateGrid(d: Design, width: number, height: number) {
  const left = 36,
    top = 32,
    dx = (width - left) / d.cols,
    dy = (height - top) / d.rows
  const coordSize = Math.min(12, Math.min(dx, dy) * 0.235)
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
  const p = d.plate
  return [
    p?.code,
    p?.owner,
    p?.date,
    p?.finalUL != null && (zh ? '每孔 ' : 'Per well ') + p.finalUL + ' μL',
    p?.extraPercent != null && (zh ? '余量 ' : 'Extra ') + p.extraPercent + '%',
  ]
    .filter(Boolean)
    .join('  ·  ')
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
  return d
}

export function validTemplate(item: GelTemplate) {
  return (
    !!item &&
    ['protein', 'nucleic'].includes(item.family) &&
    [item.id, item.name, item.brand, item.version].every((v) => typeof v === 'string') &&
    !!item.name.trim() &&
    !!item.id &&
    Array.isArray(item.bands) &&
    item.bands.every(
      (b) =>
        b &&
        /^#[0-9a-f]{6}$/i.test(b.color) &&
        typeof b.highlight === 'boolean' &&
        (item.family === 'protein' || Number.isInteger(b.value)),
    ) &&
    validScale(item.bands.map((b) => b.value))
  )
}
