import { useMemo, useState, type ComponentProps } from 'react'
import { templateTitle } from './gelTemplates.ts'
import { Board } from './Board.tsx'
import { Segments } from './Controls.tsx'
import { countMarks, markerFreeSize, plateFields, gelTitle, unit } from './model.ts'
import { readingSeries, scaleColors } from './readings.ts'
import { CellSummary } from './CellReadings.tsx'
import s from './design.module.css'

const missing = { key: '', label: '', values: new Map<number, number>(), min: 0, max: 0 }

export function DesignBoard(props: ComponentProps<typeof Board> & { selection: number[] }) {
  const { data: d, zh, selection } = props
  const t = (cn: string, en: string) => (zh ? cn : en)
  const series = useMemo(() => readingSeries(d), [d.wells, d.readings])
  const [key, choose] = useState<string>()
  const current = key === undefined ? undefined : (series.find((r) => r.key === key) ?? series[0])
  const plate = d.kind === 'plate'
  const total = markerFreeSize(d)
  const refNames = Object.entries(d.gel?.references ?? {}).map(
    ([col, item]) => 'L' + (Number(col) + 1) + ' · ' + templateTitle(item),
  )
  const fields = d.gel
    ? [
        gelTitle(d.gel.family, zh),
        d.cols + t(' 泳道', ' lanes'),
        unit(d.gel),
        ...refNames.map((name) => (d.gel?.family === 'protein' ? 'Marker ' : 'Ladder ') + name),
        d.gel.template ? templateTitle(d.gel.template) : undefined,
      ].filter(Boolean)
    : plate
      ? plateFields(d, zh)
      : [d.rows + t(' 个样本', ' samples'), d.cols + t(' 个检测项目', ' tests')]
  const sampled = Object.values(d.wells ?? {}).filter((w) => w.sampled).length
  return (
    <>
      <div className={s.designFacts}>
        {fields.map((value, i) => (
          <span key={i}>{value}</span>
        ))}
        <span>
          {countMarks(d)} / {total} {t('已标注', 'marked')}
        </span>
        {plate && (
          <span>
            {sampled} {t('已采样', 'sampled')}
          </span>
        )}
      </div>
      <div className={s.designModes}>
        <Segments
          label={plate ? t('孔板视图', 'Plate view') : t('设计视图', 'Design view')}
          value={key !== undefined ? 'readings' : 'layout'}
          options={[
            { value: 'layout', label: t('布局视图', 'Layout') },
            { value: 'readings', label: t('读数视图', 'Readings') },
          ]}
          onChange={(v) => choose(v === 'layout' ? undefined : (series[0]?.key ?? ''))}
        />
        {current && (
          <select
            aria-label={t('读数指标', 'Reading metric')}
            value={current.key}
            onChange={(e) => choose(e.target.value)}
          >
            {series.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        )}
      </div>
      {key !== undefined && !series.length && (
        <small role="status">
          {t('暂无读数，请在编辑时选中位置添加读数。', 'No readings yet. Add readings in the editor.')}
        </small>
      )}
      {current && (
        <div className={s.readingScale}>
          <span>{current.min}</span>
          {current.min !== current.max && (
            <>
              <i style={{ background: 'linear-gradient(to right,' + scaleColors.join(',') + ')' }} />
              <span>{current.max}</span>
            </>
          )}
          <span>
            {current.values.size}/{total} {t('有读数', 'measured')}
          </span>
          {current.fromNotes && <span>{t('含备注读数', 'Includes readings from notes')}</span>}
          <span>— {t('缺测', 'Missing')}</span>
        </div>
      )}
      <CellSummary d={d} zh={zh} selection={selection} series={current} />
      <Board {...props} series={key === undefined ? undefined : (current ?? missing)} />
      {!props.change && key === undefined && (
        <div className={s.designLegend}>
          {d.labels.map((l, i) => (
            <span key={i}>
              <b style={{ color: l.color }}>●</b> {String.fromCharCode(65 + i)} · {l.name}
            </span>
          ))}
        </div>
      )}
    </>
  )
}
