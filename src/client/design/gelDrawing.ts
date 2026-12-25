import { defaultBand, templateTitle } from './gelTemplates.ts'
import { tick, unit, readingText, type Design } from './model.ts'
import type { svgPainter } from './svg.ts'

export function gelGeometry(d: Design, w: number, h: number, mini: boolean) {
  const compact = !mini && w < 580
  const left = mini ? 9 : compact ? 50 : 74,
    top = mini ? 10 : Object.keys(d.gel?.references ?? {}).length && !compact ? 90 : 55
  const right = mini ? 6 : compact ? 8 : d.gel?.family === 'protein' ? 35 : 14
  return { left, top, dx: (w - left - right) / d.cols, dy: (h - top - (mini ? 4 : 12)) / d.rows }
}

export function drawGel(
  p: ReturnType<typeof svgPainter>,
  d: Design,
  w: number,
  h: number,
  mini: boolean,
  drawReading?: (i: number, description: string, x: number, y: number, dx: number, dy: number) => void,
) {
  const gel = d.gel!,
    dna = gel.family === 'nucleic',
    dark = gel.dark
  const { box, label } = p
  const { left, top, dx, dy } = gelGeometry(d, w, h, mini)
  const refs = gel.references ?? {}
  const active = Object.keys(refs).length > 0
  const accent = dark ? '#97e6dc' : '#156d68'
  const ink = dark ? '#d8ecf9' : '#354654'
  const paper = dark ? '#101927' : dna ? '#f2f6fb' : '#f6f9f9'
  const end = left + dx * d.cols,
    rail = mini ? 3 : left - 17
  box(0, 0, w, h, mini ? 6 : 12, paper)
  if (!mini) {
    label(unit(gel), left / 2 - 6, 22, 50, 12, ink, false, 700)
    box(0, top - 17, w, 1, 0, ink, undefined, 0, 0.18)
    box(left - 3, 0, 1, h, 0, ink, undefined, 0, 0.18)
  }
  d.colNames.forEach((name, i) => {
    const x = left + (i + 0.5) * dx
    const ref = refs[i]
    if (ref)
      box(
        x - dx * 0.47,
        mini ? top : 2,
        dx * 0.94,
        mini ? dy * d.rows : top + dy * d.rows - 2,
        4,
        dark ? '#153536' : '#dcefeb',
      )
    else if (!dna) box(x - 0.46 * dx, top, 0.92 * dx, dy * d.rows, 4, dark ? '#19273a' : '#e9eff2')
    if (!mini) {
      label('L' + (i + 1), x, 14, dx - 4, 12, ref ? accent : ink, false, 700)
      if (ref) {
        const title = dna ? 'Ladder' : 'Marker'
        label(dx < 42 ? title[0]! : title, x, 30, dx - 4, 11, accent, false, 750)
        const short = (value: string) => {
          const limit = Math.max(3, Math.floor((dx - 6) / 6))
          return value.length > limit ? value.slice(0, limit - 1) + '…' : value
        }
        if (top > 60) {
          label(short(ref.brand || ref.name), x, 46, dx - 6, 10, ink, false, 600)
          label(short(ref.brand ? ref.name : ref.version), x, 60, dx - 6, 10, ink)
        }
        p.tooltip('L' + (i + 1) + ' · ' + title + ' · ' + templateTitle(ref), x - dx / 2, 0, dx, top)
      } else if (name !== 'L' + String(i + 1).padStart(2, '0')) {
        const limit = Math.max(3, Math.floor(dx / 10))
        label(name.length > limit ? name.slice(0, limit - 1) + '…' : name, x, 30, dx - 4, 11, ink)
        p.tooltip(name, x - dx / 2, 0, dx, top)
      }
    }
    box(
      x - 0.3 * dx,
      top - (mini ? 6 : 12),
      dx * 0.6,
      mini ? 3 : 5,
      1.5,
      dark ? '#42576c' : dna ? '#97a9bc' : '#67868a',
    )
  })
  for (let r = 0; r < d.rows; r++) {
    const y = top + (r + 0.5) * dy
    const band = active
      ? undefined
      : gel.template
        ? gel.template.bands.find((b) => b.value === gel.scale[r])
        : defaultBand(gel.family, gel.scale[r]!, r)
    if (!mini) label(tick(gel, r), rail / 2, y, rail - 4, 11, ink, false, band?.highlight ? 800 : 600)
    if (band) {
      const tone = dna && dark && !band.highlight ? '#83d6fa' : band.color
      const thick = mini ? (band.highlight ? 2 : 1.3) : band.highlight ? 5 : 2.5
      box(rail, y - thick / 2, mini ? 5 : 12, thick, 1, tone)
      if (!dna && (mini || w >= 580)) box(end + 4, y - thick / 2, mini ? 2 : 13, thick, 1, tone)
    }
    if (!mini && dna) box(left, y, end - left, 1, 0, dark ? '#203147' : '#e2eaf3')
    if (gel.guides.includes(r)) {
      const gap = mini ? 5 : 11
      for (let x = left; x < end; x += gap)
        box(x, y + dy / 2, gap * 0.58, 1.4, 0, dark ? '#ffd098' : '#bc6739')
    }
  }

  d.marks.forEach((m, i) => {
    const x = left + ((i % d.cols) + 0.5) * dx,
      y = top + (Math.floor(i / d.cols) + 0.5) * dy
    const ref = refs[i % d.cols]
    const group = d.labels[m - 1]
    const value = tick(gel, Math.floor(i / d.cols)) + ' ' + unit(gel)
    if (!mini) {
      const desc = [
        'L' + ((i % d.cols) + 1),
        d.colNames[i % d.cols],
        ref ? (dna ? 'Ladder' : 'Marker') + ' · ' + templateTitle(ref) : undefined,
        value,
        group?.name,
        ...(d.readings?.[i] ?? []).map(readingText),
      ]
        .filter(Boolean)
        .join(' · ')
      if (drawReading && !ref) return drawReading(i, desc, x, y, dx, dy)
      p.cell(i, desc, x - dx / 2 + 2, y - dy / 2 + 2, dx - 4, dy - 4)
    }
    if (ref) {
      const band = ref.bands.find((b) => b.value === gel.scale[Math.floor(i / d.cols)])
      if (band) {
        const height = mini ? (band.highlight ? 2 : 1.2) : band.highlight ? 6 : 3
        box(
          x - dx * 0.32,
          y - height / 2,
          dx * 0.64,
          height,
          1,
          dark && dna && !band.highlight ? '#83d6fa' : band.color,
        )
        if (!mini && dx >= 32)
          label(
            tick(gel, Math.floor(i / d.cols)),
            x,
            y + 11,
            dx - 4,
            11,
            ink,
            false,
            band.highlight ? 800 : 500,
          )
      }
      return
    }
    if (group) {
      // Keep the band centered on its marker, even when labels are hidden.
      const beside = !mini && dna && dx >= 90
      const width = dx * (beside ? 0.39 : dna ? 0.77 : 0.66)
      const height = Math.min(dy * 0.22, mini ? 3 : 8)
      const start = beside ? x - dx * 0.45 : x - width / 2
      box(start, y - height / 2, width, height, dna ? 1 : height / 2, group.color, undefined, dark ? 10 : 2)
      if (dark) box(start + 1, y - 1, width - 2, 2, 1, '#e5fcff')
      if (mini) return
      const gap = Math.min(11, dy * 0.29)
      const max = dx - 6
      const size = Math.min(11, dy * 0.29)
      const name = group.name.trim()
      const short =
        !name || Array.from(name).length > Math.floor(max / size) ? String.fromCharCode(64 + m) : name
      if (gel.annotations && !dna && dx >= 110) {
        label(short + ' · ' + value, x, y - gap, max, size, ink, false, 600)
      } else {
        if (gel.annotations) label(short, x, y - gap, max, size - 1, ink)
        if (beside) label(value, x + dx * 0.23, y, dx * 0.46, size, ink, false, 600)
        else if (dx >= 44) label(value, x, y + gap, max, size, ink, false, 600)
      }
    }
  })
}
