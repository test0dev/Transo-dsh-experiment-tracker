import { colors, kinds, cellName, withConcentration, make, defaults, type Design } from '../src/client/design/model.ts'
import { numberDesigns } from '../src/data/designCode.ts'

export function initial(zh: boolean) {
  const designs = kinds.map(kind => make(kind, kind, zh, defaults[kind]))
  designs.splice(2, 0, make('gel', 'DNA', zh, defaults.gel, 'nucleic'))
  return numberDesigns(designs.map(d => {
    d.id = 'fixture-' + (d.gel?.family ?? d.kind)
    d.updated = 0
    d.marks = d.marks.map((_, i) => i % 3)
    return withDemoReadings(d, zh)
  }))
}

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
