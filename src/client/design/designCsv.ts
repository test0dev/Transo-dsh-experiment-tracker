import { cellReadings } from './readings.ts'
import { cellName, conditions, tick, unit, type Design } from './model.ts'

function field(value: string | number) {
  if (typeof value === 'number') return String(value)
  const text = /^\s*[=+@-]/.test(value) ? "'" + value : value
  return '"' + text.replaceAll('"', '""') + '"'
}

// One row per reading. Unmeasured wells retain their position and empty value.
export function designCsv(d: Design, zh: boolean) {
  const header = d.gel
    ? zh
      ? ['设计编号', '泳道', '泳道名称', '刻度', '刻度单位', '分组', '指标', '数值', '单位']
      : ['Design code', 'Lane', 'Lane name', 'Scale', 'Scale unit', 'Group', 'Metric', 'Value', 'Unit']
    : d.kind === 'flow'
      ? zh
        ? ['设计编号', '样本', '检测项目', '分组', '指标', '数值', '单位']
        : ['Design code', 'Sample', 'Test', 'Group', 'Metric', 'Value', 'Unit']
      : zh
        ? ['设计编号', '孔位', '孔名称', '实验条件', '已采样', '指标', '数值', '单位', '单孔备注']
        : [
            'Design code',
            'Well',
            'Well name',
            'Conditions',
            'Sampled',
            'Metric',
            'Value',
            'Unit',
            'Well note',
          ]
  const rows = [header.map(field).join(',')]
  d.marks.forEach((_, i) => {
    const w = d.wells?.[i]
    const labels = conditions(d, i)
      .map((n) => d.labels[n - 1]!.name)
      .join(' | ')
    const col = i % d.cols,
      row = Math.floor(i / d.cols)
    if (d.gel?.references?.[col]) return
    const location = d.gel
      ? ['L' + (col + 1), d.colNames[col]!, tick(d.gel, row), unit(d.gel), labels]
      : d.kind === 'flow'
        ? [d.rowNames[row]!, d.colNames[col]!, labels]
        : [cellName(d, i), w?.name ?? '', labels, w?.sampled ? 1 : 0]
    const readings = cellReadings(d, i)
    for (const r of readings.length ? readings : [undefined]) {
      rows.push(
        [
          d.code ?? '',
          ...location,
          r?.metric ?? '',
          r?.value ?? '',
          r?.unit ?? '',
          ...(d.kind === 'plate' ? [w?.note ?? ''] : []),
        ]
          .map(field)
          .join(','),
      )
    }
  })
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}
