import { ConditionPalette } from './ConditionColor.tsx'
import { useState } from 'react'
import { UnitPicker } from './UnitPicker.tsx'
import { colors, colorInk, labelUnit, withConcentration } from './model.ts'
import { Button, Input, Segments } from './Controls.tsx'
import { assign, conditions, concentration, patchWells, type Label, type Design, type Well } from './model.ts'
import s from './design.module.css'

export function PlateControls({
  d,
  selection,
  zh,
  change,
  select,
  edit,
}: {
  select: (ids: number[]) => void
  edit: (index: number) => void
  d: Design
  selection: number[]
  zh: boolean
  change: (p: Partial<Design>) => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const first = selection[0]!,
    well = d.wells?.[first]
  const multi = selection.length > 1
  const patch = (p: Partial<Well>) => change(patchWells(d, selection, p))
  const marked = selection.filter((i) => d.wells?.[i]?.sampled).length
  const uniform = selection.every((i) => d.wells?.[i]?.color === well?.color)
  return (
    <>
      <Segments
        className={s.viewModes}
        label={t('孔板显示', 'Plate display')}
        value={d.wellLabelMode ? 'well' : 'conditions'}
        options={[
          { value: 'conditions', label: t('条件视图', 'Conditions') },
          { value: 'well', label: t('单孔标记', 'Well labels') },
        ]}
        onChange={(v) => change({ wellLabelMode: v === 'well' })}
      />
      {!d.wellLabelMode && (
        <>
          <div className={s.row}>
            <strong>{t('实验条件', 'Conditions')}</strong>
            <Button
              size="sm"
              disabled={d.labels.length >= colors.length}
              onClick={() => edit(d.labels.length)}
            >
              {t('＋ 添加', '＋ Add')}
            </Button>
          </div>
          <small>
            {selection.length
              ? t('勾选或取消，可选多个条件', 'Check or uncheck any conditions')
              : t('点击条件查看对应孔位', 'Click a condition to locate its wells')}
          </small>
          <div className={s.conditions}>
            {d.labels.map((l, j) => {
              const id = j + 1
              const wells = d.marks.flatMap((_, i) => (conditions(d, i).includes(id) ? [i] : []))
              const n = selection.filter((i) => conditions(d, i).includes(id)).length
              const value = concentration(l)
              const details = (
                <>
                  <b style={{ background: l.color, color: colorInk(l.color) }}>
                    {String.fromCharCode(65 + j)}
                  </b>
                  <span title={l.name}>{l.name}</span>
                  {value && <small title={value}>{value}</small>}
                </>
              )
              return (
                <div key={j} className={s.conditionRow}>
                  {selection.length ? (
                    <label>
                      <Input
                        type="checkbox"
                        checked={n === selection.length}
                        aria-checked={n && n < selection.length ? 'mixed' : n > 0}
                        onChange={(e) =>
                          change(assign(d, selection, id, e.target.checked ? 'add' : 'remove'))
                        }
                      />
                      {details}
                    </label>
                  ) : (
                    <Button size="sm" onClick={() => select(wells)}>
                      <small title={wells.length + t(' 孔', ' wells')}>{wells.length}</small>
                      {details}
                    </Button>
                  )}
                  <Button size="sm" aria-label={t('编辑', 'Edit') + ' ' + l.name} onClick={() => edit(j)}>
                    •••
                  </Button>
                </div>
              )
            })}
          </div>
        </>
      )}
      {!selection.length ? (
        d.wellLabelMode && (
          <small>{t('选择孔位后编辑，拖动可多选', 'Select a well, or drag to select several.')}</small>
        )
      ) : (
        <>
          {d.wellLabelMode && (
            <div>
              {!multi && (
                <label>
                  {t('孔名称', 'Well name')}
                  <Input
                    value={well?.name ?? ''}
                    maxLength={48}
                    placeholder={t('未命名', 'Untitled')}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </label>
              )}
              <div className={s.row}>
                <label className={s.colorField}>
                  {t('标记颜色', 'Label color')}
                  <Input
                    type="color"
                    value={(uniform && well?.color) || '#20897f'}
                    onChange={(e) => patch({ color: e.target.value })}
                  />
                  <small>{!uniform ? t('多色', 'Mixed') : well?.color || t('默认', 'Default')}</small>
                </label>
                <Button onClick={() => patch({ color: undefined })}>{t('重置', 'Reset')}</Button>
              </div>
              {!multi ? (
                <label>
                  {t('单孔备注', 'Well note')}
                  <textarea
                    data-design-text=""
                    rows={2}
                    value={well?.note ?? ''}
                    maxLength={500}
                    onChange={(e) => patch({ note: e.target.value })}
                  />
                </label>
              ) : (
                <small>
                  {t(
                    '批量仅更改颜色与采样状态，保留各孔名称和备注。',
                    'Batch edits preserve each name and note.',
                  )}
                </small>
              )}
            </div>
          )}
          <label className={s.lineToggle}>
            <Input
              type="checkbox"
              checked={marked === selection.length}
              aria-checked={marked && marked < selection.length ? 'mixed' : marked > 0}
              onChange={(e) => patch({ sampled: e.target.checked })}
            />
            {t('已采样', 'Sampled')}
            {multi ? ' ' + marked + '/' + selection.length : ''}
          </label>
        </>
      )}
    </>
  )
}

export function ConditionEditor({
  initial,
  zh,
  save,
  cancel,
  remove,
}: {
  initial: Label
  zh: boolean
  save: (label: Label) => void
  cancel: () => void
  remove?: () => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [color, setColor] = useState(initial.color)
  const [unit, setUnit] = useState(labelUnit(initial))
  const [stockUnit, setStockUnit] = useState(initial.stockUnit ?? labelUnit(initial))
  const target = t('目标浓度', 'Target concentration')
  const stock = t('母液浓度', 'Stock concentration')
  const suffix = t('单位', ' unit')
  return (
    <form
      className={s.conditionForm}
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const read = (key: string) => String(data.get(key) ?? '').trim()
        const number = (key: string) => (read(key) === '' ? undefined : Number(read(key)))
        save({
          ...withConcentration(initial, read('target'), unit),
          name: read('name'),
          color,
          stock: number('stock'),
          stockUnit,
          additionUL: number('addition'),
          note: read('note'),
        })
      }}
    >
      <label>
        {t('条件名称', 'Condition name')}
        <Input
          data-modal-autofocus=""
          required
          pattern=".*\S.*"
          name="name"
          maxLength={32}
          defaultValue={initial.name}
        />
      </label>
      <div role="group" aria-label={t('条件颜色', 'Condition color')}>
        {t('条件颜色', 'Condition color')}
        <ConditionPalette value={color} zh={zh} onChange={setColor} />
      </div>
      <div className={s.units}>
        <label>
          {target}
          <Input name="target" maxLength={32} defaultValue={initial.concentration} />
        </label>
        <UnitPicker name={target + suffix} zh={zh} value={unit} onChange={setUnit} />
        <label>
          {stock}
          <Input type="number" min="0" step="any" name="stock" defaultValue={initial.stock} />
        </label>
        <UnitPicker name={stock + suffix} zh={zh} value={stockUnit} onChange={setStockUnit} />
      </div>
      <label>
        {t('添加量 (μL)', 'Addition (μL)')}
        <Input name="addition" type="number" min="0" step="any" defaultValue={initial.additionUL} />
      </label>
      <label>
        {t('条件备注', 'Condition notes')}
        <textarea name="note" rows={2} maxLength={1000} defaultValue={initial.note} />
      </label>
      <div className={s.parameterActions}>
        {remove && (
          <Button className={s.danger} onClick={remove}>
            {t('移除条件及标注', 'Remove condition')}
          </Button>
        )}
        <Button onClick={cancel}>{t('取消', 'Cancel')}</Button>
        <Button variant="primary" type="submit">
          {t('保存', 'Save')}
        </Button>
      </div>
    </form>
  )
}
