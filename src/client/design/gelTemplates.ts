import { parseTemplates } from '../../data/designValidation.ts'
import { stores } from '../../data/storage.ts'
export { templateKey } from '../../data/keys.ts'
import { hasMark, validTemplate, type Design, type GelFamily, type GelTemplate } from './model.ts'

export function readTemplates() {
  try {
    return parseTemplates(stores.templates.raw() ?? '[]')
  } catch {
    return null
  }
}

export function defaultBand(family: GelFamily, value: number, i: number) {
  return {
    value,
    color:
      family === 'nucleic'
        ? '#468cc1'
        : ['#3684bf', '#3684bf', '#3389bd', '#da7767', '#3684bf', '#3684bf', '#3684bf', '#219281'][i % 8]!,
    highlight: family === 'nucleic' && i % 3 === 1,
  }
}

export { builtins } from './gelCatalog.ts'

export function templateTitle(item: GelTemplate) {
  return [item.brand, item.name, item.version].filter(Boolean).join(' · ')
}

export function occupiedLane(d: Design, col: number) {
  return d.marks.some((_, i) => hasMark(d, i) && i % d.cols === col)
}

export function preferredLane(d: Design, selection: number[]) {
  const col = selection.length ? selection[0]! % d.cols : -1
  if (col >= 0 && selection.every((i) => i % d.cols === col)) return col
  const free = d.colNames.findIndex((_, i) => !occupiedLane(d, i) && !d.gel?.references?.[i])
  return free < 0 ? d.cols : free
}

export function removeReference(d: Design, col: number): Partial<Design> {
  const references = { ...d.gel!.references }
  delete references[col]
  return { gel: { ...d.gel!, references } }
}

// Insert before occupied lanes. Remap rows by value and columns by index in one history step.
export function applyTemplate(d: Design, item: GelTemplate, col?: number): Partial<Design> {
  const g = d.gel
  if (!g || g.family !== item.family || !validTemplate(item)) throw Error('Invalid gel template')
  if (col !== undefined && (!Number.isInteger(col) || col < 0 || col > d.cols)) throw Error('Invalid lane')
  const insertAt = col !== undefined && (col === d.cols || occupiedLane(d, col)) ? col : undefined
  const cols = d.cols + Number(insertAt !== undefined)
  const shift = (i: number) => (insertAt !== undefined && i >= insertAt ? i + 1 : i)
  const laneName = (i: number) => 'L' + String(i + 1).padStart(2, '0')
  const colNames = d.colNames.map((name, i) => (name === laneName(i) ? laneName(shift(i)) : name))
  if (insertAt !== undefined) colNames.splice(insertAt, 0, laneName(insertAt))
  const references: Record<number, GelTemplate> = {}
  for (const [i, ref] of Object.entries(g.references ?? {})) references[shift(Number(i))] = ref
  if (col !== undefined) references[col] = structuredClone(item)
  const keep = new Set(item.bands.map((b) => b.value))
  for (const ref of Object.values(references)) for (const b of ref.bands) keep.add(b.value)
  d.marks.forEach((_, i) => {
    if (hasMark(d, i)) keep.add(g.scale[Math.floor(i / d.cols)]!)
  })
  for (const r of g.guides) {
    keep.add(g.scale[r]!)
    keep.add(g.scale[r + 1]!)
  }
  const scale = Array.from(keep).sort((a, b) => b - a)
  const indices = new Map(scale.map((v, i) => [v, i]))
  const marks = Array<number>(scale.length * cols).fill(0)
  const readings: NonNullable<Design['readings']> = {}
  d.marks.forEach((m, i) => {
    if (!hasMark(d, i)) return
    const next = indices.get(g.scale[Math.floor(i / d.cols)]!)! * cols + shift(i % d.cols)
    marks[next] = m
    if (d.readings?.[i]?.length) readings[next] = d.readings[i]
  })
  return {
    ...(d.readings ? { readings } : {}),
    marks,
    cols,
    colNames,
    rows: scale.length,
    rowNames: scale.map((_, i) => 'S' + String(i + 1).padStart(2, '0')),
    gel: {
      ...g,
      template: col === undefined ? structuredClone(item) : undefined,
      references,
      scale,
      guides: g.guides.map((r) => indices.get(g.scale[r]!)!),
    },
  }
}
