import { nextCode } from './designCode.ts'
import { colors, sizes, newGel } from './designValidation.ts'
import { localOwner } from './identity.ts'
import type { Kind, GelFamily, Design } from './design.ts'

export const defaults = { plate: 4, gel: 2, flow: 1, doc: 0 }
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
    code: nextCode(kind, []),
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
          ? '影像归档 · 模拟交接\n\n已复核 22 / 24 张图像。\n\n□ 核对 IMG-07 编号\n□ 补充 IMG-19 原图路径\n\n交接标准\n两项补齐后逐一复核，确认 24 张图像编号唯一、原图可定位。'
          : 'Mock handover\n\n22 / 24 images reviewed.\n\n□ Review IMG-07\n□ Locate IMG-19\n\nAcceptance\nRecheck both items and confirm all 24 images have unique IDs and accessible originals.'
        : '',
  }
}

// Only enrich examples. Blank designs and the native tool's layout template stay free of synthetic results.
export function withDemoReadings(d: Design, zh: boolean): Design {
  if (d.kind === 'doc') return d
  const t = (cn: string, en: string) => (zh ? cn : en)
  const flow = d.kind === 'flow'
  const plate = d.kind === 'plate'
  const signal = flow ? 'MFI' : plate ? t('亮度', 'Brightness') : t('条带强度', 'Band intensity')
  const second = flow ? t('阳性比例', 'Positive fraction') : t('背景', 'Background')
  const wells = { ...d.wells }
  const readings = { ...d.readings }
  d.marks.forEach((group, i) => {
    if (!group || d.gel?.references?.[i % d.cols] || readings[i] || wells[i]?.readings) return
    const values = [
      { metric: signal, value: group * 105 + ((i * 17) % 83), unit: 'AU' },
      {
        metric: second,
        value: flow ? (group * 210 + ((i * 31) % 160)) / 10 : (i * 7) % 19,
        unit: flow ? '%' : 'AU',
      },
    ]
    if (plate) wells[i] = { name: 'S' + String(i + 1).padStart(2, '0'), ...wells[i], readings: values }
    else readings[i] = values
  })
  const info = t(
    '模拟数据 · 切换读数指标对比' + signal + '与' + second + '。仅标注位置有读数，横线表示缺测，0 表示零值。',
    'Simulated data · Compare ' +
      signal +
      ' and ' +
      second +
      ' on marked cells. A dash means missing. Zero is a value.',
  )
  return { ...d, ...(plate ? { wells } : { readings }), notes: [d.notes, info].filter(Boolean).join('\n\n') }
}
