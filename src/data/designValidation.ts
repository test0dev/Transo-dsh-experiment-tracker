import { localOwner } from './identity.ts'
import { numberDesigns } from './designCode.ts'
import { kinds, type Design, type GelTemplate, type GelFamily, type Gel } from './design.ts'

function validReadings(items: unknown) {
  return (
    Array.isArray(items) &&
    items.every(
      (r) =>
        r &&
        typeof r.metric === 'string' &&
        !!r.metric.trim() &&
        Number.isFinite(r.value) &&
        (r.unit === undefined || typeof r.unit === 'string'),
    )
  )
}

function validResults(d: Design) {
  if (d.readings === undefined) return true
  return (
    (d.kind === 'gel' || d.kind === 'flow') &&
    !!d.readings &&
    typeof d.readings === 'object' &&
    !Array.isArray(d.readings) &&
    Object.entries(d.readings).every(([key, items]) => {
      const i = Number(key)
      return (
        String(i) === key &&
        Number.isInteger(i) &&
        i >= 0 &&
        i < d.marks.length &&
        !d.gel?.references?.[i % d.cols] &&
        validReadings(items)
      )
    })
  )
}

export function validWells(d: Design) {
  if (d.wells === undefined) return true
  return (
    d.kind === 'plate' &&
    !!d.wells &&
    typeof d.wells === 'object' &&
    Object.entries(d.wells).every(([key, w]) => {
      const i = Number(key)
      return (
        String(i) === key &&
        !!w &&
        typeof w === 'object' &&
        !Array.isArray(w) &&
        Number.isInteger(i) &&
        i >= 0 &&
        i < d.marks.length &&
        (!w.color || /^#[0-9a-f]{6}$/i.test(w.color)) &&
        (w.name === undefined || typeof w.name === 'string') &&
        (w.note === undefined || typeof w.note === 'string') &&
        (w.readings === undefined || validReadings(w.readings)) &&
        (w.sampled === undefined || typeof w.sampled === 'boolean') &&
        (!w.extra ||
          (Array.isArray(w.extra) &&
            w.extra.every((n) => Number.isInteger(n) && n > 0 && n <= d.labels.length)))
      )
    })
  )
}

export function validScale(values: number[]) {
  return (
    values.length >= 2 &&
    values.every((x, i) => Number.isFinite(x) && x > 0 && x <= 1e8 && (i === 0 || values[i - 1]! > x))
  )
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

export const colors = ['#20897f', '#5485cf', '#9872c3', '#df9060', '#d55d76', '#749e53', '#ccab48', '#64788e']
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
export function parseDesigns(raw: string) {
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
        validResults(d) &&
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
        [d.rowNames, d.colNames].every(
          (a, i) =>
            Array.isArray(a) && a.length === (i ? d.cols : d.rows) && a.every((n) => typeof n === 'string'),
        ),
    )
  )
    throw Error()
  for (const item of items) {
    item.ownerId ??= localOwner.id
    if (item.kind === 'gel' && !item.gel) item.gel = newGel('protein')
  }
  return numberDesigns(items)
}

export function parseTemplates(raw: string) {
  const items: GelTemplate[] = JSON.parse(raw)
  if (Array.isArray(items) && items.every(validTemplate))
    return items.map((item) => ({ ...item, ownerId: item.ownerId ?? localOwner.id }))
}
