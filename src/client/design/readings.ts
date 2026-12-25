import type { Design, Well, Reading } from '../../data/design.ts'

// Old plates stored explicitly labelled readings alongside sample IDs and volumes.
// An explicit array (even empty) always wins over the original note.
export function wellReadings(well?: Well): Reading[] {
  if (well?.readings !== undefined) return well.readings
  if (!well?.note) return []
  const result: Reading[] = []
  for (const part of well.note.split(/[·;；\r\n]/)) {
    const match =
      /^(模拟读数|读数|mock reading|reading)(?:\s*[:：=]\s*|\s+)([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(?:\s*([a-zA-Zµμ%][\w.%µμ/-]*))?$/i.exec(
        part.trim(),
      )
    if (match && Number.isFinite(Number(match[2]))) {
      result.push({ metric: match[1]!, value: Number(match[2]), ...(match[3] ? { unit: match[3] } : {}) })
    }
  }
  return result
}

export function cellReadings(d: Design, i: number): Reading[] {
  return d.kind === 'plate' ? wellReadings(d.wells?.[i]) : (d.readings?.[i] ?? [])
}

export type ReadingSeries = {
  fromNotes?: boolean
  key: string
  label: string
  values: Map<number, number>
  min: number
  max: number
}

// Compare like units and the same occurrence, without silently averaging repeats.
export function readingSeries(d: Design) {
  const series = new Map<string, ReadingSeries>()
  for (const index of Object.keys(d.wells ?? d.readings ?? {})) {
    const i = Number(index)
    const occurrences = new Map<string, number>()
    for (const reading of cellReadings(d, i)) {
      const metric = reading.metric.trim()
      const unit = reading.unit?.trim() ?? ''
      const pair = JSON.stringify([metric, unit])
      const n = (occurrences.get(pair) ?? 0) + 1
      occurrences.set(pair, n)
      const key = pair + n
      let row = series.get(key)
      if (!row) {
        const label = metric + (unit ? ' (' + unit + ')' : '')
        if (n === 2) series.get(pair + 1)!.label += ' #1'
        row = {
          key,
          label: label + (n > 1 ? ' #' + n : ''),
          values: new Map(),
          min: Infinity,
          max: -Infinity,
        }
        series.set(key, row)
      }
      if (d.kind === 'plate' && d.wells?.[i]?.readings === undefined) row.fromNotes = true
      row.values.set(i, reading.value)
      row.min = Math.min(row.min, reading.value)
      row.max = Math.max(row.max, reading.value)
    }
  }
  return [...series.values()]
}

export const scaleColors = ['#e0f2fe', '#bae6fd', '#7dd3fc', '#4dcaff', '#0174ac', '#0369a1', '#075985']

export function readingColor(series: ReadingSeries, value: number) {
  const { min, max } = series
  const span = max - min
  const ratio =
    min === max
      ? 0.5
      : Number.isFinite(span)
        ? (value - min) / span
        : (value / 2 - min / 2) / (max / 2 - min / 2)
  return scaleColors[Math.round(ratio * (scaleColors.length - 1))]!
}

// Only shorten the painted label. Selection, source data and exports keep full precision.
export function cellReading(value: number, width: number) {
  const raw = String(value)
  const budget = Math.max(5, Math.floor((width - 5) / 8))
  if (raw.length <= budget) return raw
  const rounded = Number(value.toPrecision(Math.max(3, budget - 2)))
  if (Number.isFinite(rounded) && String(rounded).length <= budget + 1) return String(rounded)
  return value.toExponential(Math.max(1, budget - 5)).replace('e+', 'e')
}
