import { templateTitle } from './gelTemplates.ts'
import { cellReadings, type ReadingSeries } from './readings.ts'
import { useState } from 'react'
import type { Reading } from '../../data/design.ts'
import { Button, Dialog, Input } from './Controls.tsx'
import { cellName, conditions, concentration, readingText, type Design } from './model.ts'
import s from './design.module.css'

export function CellSummary({
  d,
  selection,
  zh,
  series,
}: {
  d: Design
  selection: number[]
  zh: boolean
  series?: ReadingSeries
}) {
  const [inspecting, inspect] = useState(false)
  const i = selection[0]
  const t = (cn: string, en: string) => (zh ? cn : en)
  const plate = d.kind === 'plate'
  const property = plate
    ? t('孔位属性', 'Well properties')
    : d.gel
      ? t('条带属性', 'Band properties')
      : t('检测属性', 'Test properties')
  const single = selection.length === 1 && i !== undefined
  function describe(index: number) {
    const w = d.wells?.[index]
    const col = index % d.cols
    const ref = d.gel?.references?.[col]
    const sampled = plate ? (w?.sampled ? t('已采样', 'Sampled') : t('未采样', 'Not sampled')) : undefined
    const lane =
      d.gel && d.colNames[col] !== 'L' + String(col + 1).padStart(2, '0') ? d.colNames[col] : undefined
    const heading = [cellName(d, index), lane, w?.name, sampled].filter(Boolean).join(' · ')
    const groups = conditions(d, index)
      .map((id) => {
        const l = d.labels[id - 1]!
        return [l.name, concentration(l)].filter(Boolean).join(' ')
      })
      .join(' · ')
    const reference = ref && (ref.family === 'protein' ? 'Marker' : 'Ladder') + ' · ' + templateTitle(ref)
    const readings = cellReadings(d, index)
    const detail = [
      reference,
      ...(series && !ref
        ? [series.label + ' ' + (series.values.get(index) ?? '—')]
        : readings.map(readingText)),
      groups,
      w?.note,
    ]
      .filter(Boolean)
      .join(' · ')
    return { heading, groups, reference, readings, note: w?.note, detail }
  }
  const selected = single ? describe(i) : undefined
  const title =
    selected?.heading ?? (selection.length ? t('已选 ', 'Selected ') + selection.length : property)
  const details = selected
    ? selected.detail || t('暂无标注或读数', 'No annotations or readings')
    : !selection.length
      ? plate
        ? t('选择孔位查看条件与读数', 'Select a well to view conditions and readings')
        : t('选中后查看分组与读数', 'Select to view groups and readings')
      : plate
        ? t('已采样 ', 'Sampled ') +
          selection.filter((n) => d.wells?.[n]?.sampled).length +
          '/' +
          selection.length
        : t('有读数 ', 'Measured ') +
          selection.filter((n) => cellReadings(d, n).length).length +
          '/' +
          selection.length
  return (
    <div className={s.cellSummary}>
      <div aria-live="polite">
        <strong title={title}>{title}</strong>
        <small title={details}>{details}</small>
      </div>
      <Button size="sm" variant="outline" disabled={!selection.length} onClick={() => inspect(true)}>
        {t('查看属性', 'Properties')}
      </Button>
      {inspecting && !!selection.length && (
        <Dialog title={property} zh={zh} close={() => inspect(false)}>
          {selection.map((index) => {
            const item = describe(index)
            return (
              <section key={index} className={s.cellDetails}>
                <strong>{item.heading}</strong>
                {item.reference ? (
                  <div>{item.reference}</div>
                ) : (
                  <>
                    <div>
                      {plate ? t('实验条件', 'Conditions') : t('所属分组', 'Group')}　{item.groups || '—'}
                    </div>
                    {item.readings.length ? (
                      item.readings.map((r, n) => <div key={n}>{readingText(r)}</div>)
                    ) : (
                      <small>{t('暂无读数', 'No readings')}</small>
                    )}
                  </>
                )}
                {item.note && <p>{item.note}</p>}
              </section>
            )
          })}
        </Dialog>
      )}
    </div>
  )
}

export function Readings({
  kind,
  zh,
  position,
  items = [],
  change,
}: {
  zh: boolean
  kind: Design['kind']
  position: string
  items?: Reading[]
  change: (items: Reading[]) => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [index, edit] = useState<number>()
  const current = index === undefined ? undefined : items[index]
  const close = () => edit(undefined)
  const add = t('添加读数', 'Add reading')
  return (
    <div className={s.readings}>
      <div className={s.row}>
        <strong>
          {kind === 'plate'
            ? t('孔位读数', 'Readings')
            : kind === 'gel'
              ? t('条带读数', 'Band readings')
              : t('检测读数', 'Test readings')}
        </strong>
        <Button variant="outline" size="sm" onClick={() => edit(items.length)}>
          {add}
        </Button>
      </div>
      {items.map((r, n) => (
        <div className={s.row} key={n}>
          <span>{readingText(r)}</span>
          <Button
            size="sm"
            aria-label={t('编辑读数', 'Edit reading') + ' ' + r.metric}
            onClick={() => edit(n)}
          >
            {t('编辑', 'Edit')}
          </Button>
        </div>
      ))}
      {index !== undefined && (
        <Dialog
          zh={zh}
          title={position + ' · ' + (current ? t('编辑读数', 'Edit reading') : add)}
          close={close}
        >
          <form
            className={s.readingForm}
            onSubmit={(e) => {
              e.preventDefault()
              const fields = new FormData(e.currentTarget)
              const metric = String(fields.get('metric')).trim()
              const value = Number(fields.get('value'))
              const unit = String(fields.get('unit')).trim()
              if (!metric || !Number.isFinite(value)) return
              const next = items.slice()
              next[index] = { metric, value, ...(unit ? { unit } : {}) }
              change(next)
              close()
            }}
          >
            <label>
              {t('指标', 'Metric')}
              <Input
                name="metric"
                placeholder={
                  kind === 'gel'
                    ? t('如灰度、相对强度、条带大小', 'Intensity, relative intensity, size')
                    : kind === 'flow'
                      ? t('如阳性率、MFI、事件数', 'Positive %, MFI, event count')
                      : undefined
                }
                required
                pattern=".*\S.*"
                defaultValue={current?.metric}
                data-modal-autofocus=""
              />
            </label>
            <label>
              {t('数值', 'Value')}
              <Input name="value" type="number" required step="any" defaultValue={current?.value} />
            </label>
            <label>
              {t('单位（可选）', 'Unit (optional)')}
              <Input name="unit" defaultValue={current?.unit} />
            </label>
            <div className={s.row}>
              {current && (
                <Button
                  type="button"
                  className={s.danger}
                  onClick={() => {
                    change(items.filter((_, n) => n !== index))
                    close()
                  }}
                >
                  {t('删除读数', 'Delete reading')}
                </Button>
              )}
              <div className={s.inline}>
                <Button type="button" onClick={close}>
                  {t('取消', 'Cancel')}
                </Button>
                <Button type="submit" variant="primary">
                  {t('保存', 'Save')}
                </Button>
              </div>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  )
}
