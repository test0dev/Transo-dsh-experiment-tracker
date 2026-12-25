import { ConditionNote } from './ConditionNote.tsx'
import { ConditionColor } from './ConditionColor.tsx'
import { useState } from 'react'
import { Button, Input } from './Controls.tsx'
import { UnitPicker } from './UnitPicker.tsx'
import { colors, type Label, type Design, labelUnit } from './model.ts'
import s from './design.module.css'

function numberField(value: number | undefined, write: (next: number | undefined) => void) {
  return {
    defaultValue: value,
    onChange: ({ currentTarget: field }: React.ChangeEvent<HTMLInputElement>) => {
      if (field.validity.valid) write(field.value === '' ? undefined : field.valueAsNumber)
    },
    onBlur: ({ currentTarget: field }: React.FocusEvent<HTMLInputElement>) => {
      if (!field.validity.valid) field.value = String(value ?? '')
    },
  }
}

export function PlateSettings({
  d,
  zh,
  failed,
  save,
}: {
  d: Design
  zh: boolean
  failed: boolean
  save: (patch: Partial<Design>) => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const rows = d.labels
  const [initialCount] = useState(rows.length)
  function patch(i: number, update: Partial<Label>) {
    const original = rows[i]!
    if (Object.keys(update).every((k) => original[k as keyof Label] === update[k as keyof Label])) return
    save({ labels: rows.map((l, j) => (j === i ? { ...l, ...update } : l)) })
  }
  function add() {
    const color = colors.find((c) => rows.every((l) => l.color !== c))
    if (!color) return
    save({
      labels: [...rows, { name: t('条件 ', 'Condition ') + String.fromCharCode(65 + rows.length), color }],
    })
  }
  const p = d.plate
  function plateField(update: Partial<Design['plate']>) {
    save({ plate: { ...p, ...update } })
  }
  const target = t('目标浓度', 'Target')
  const stock = t('母液浓度', 'Stock')
  const addition = t('添加量 (μL)', 'Add (μL)')
  const unit = t('单位', 'Unit')
  return (
    <div className={s.plateSettings}>
      <div className={s.plateFields}>
        <strong>{t('基础信息', 'Basic information')}</strong>
        <label>
          {t('孔板编号', 'Plate ID')}
          <Input
            name="code"
            maxLength={48}
            value={p?.code ?? ''}
            onChange={(e) => plateField({ code: e.target.value })}
          />
        </label>
        <label>
          {t('负责人', 'Owner')}
          <Input
            name="owner"
            maxLength={48}
            value={p?.owner ?? ''}
            onChange={(e) => plateField({ owner: e.target.value })}
          />
        </label>
        <label>
          {t('日期', 'Date')}
          <Input
            type="date"
            name="date"
            value={p?.date ?? ''}
            onChange={(e) => plateField({ date: e.target.value })}
          />
        </label>
        <strong>{t('实验参数', 'Experimental parameters')}</strong>
        <label>
          {t('每孔终体积 (μL)', 'Final / well (μL)')}
          <Input
            type="number"
            min="0"
            step="any"
            name="finalUL"
            {...numberField(p?.finalUL, (v) => plateField({ finalUL: v }))}
          />
        </label>
        <label>
          {t('余量 (%)', 'Extra (%)')}
          <Input
            type="number"
            min="0"
            step="any"
            name="extraPercent"
            {...numberField(p?.extraPercent, (v) => plateField({ extraPercent: v }))}
          />
        </label>
      </div>
      <div className={s.mixRow}>
        <div className={s.row}>
          <strong>{t('实验条件', 'Conditions')}</strong>
        </div>
        {[target, unit, stock, unit, addition, t('条件备注', 'Condition notes')].map((v, i) => (
          <small key={i}>{v}</small>
        ))}
      </div>
      {rows.map((l, i) => {
        const letter = String.fromCharCode(65 + i)
        const name = l.name || letter
        const details = letter + t(' 条件颜色', ' color')
        const fresh = i >= initialCount
        return (
          <div key={i} className={s.mixRow}>
            <div className={s.conditionName}>
              <ConditionColor
                value={l.color}
                zh={zh}
                letter={letter}
                label={details}
                onChange={(color) => patch(i, { color })}
              />
              <Input
                required
                pattern=".*\S.*"
                aria-label={letter + t(' 条件名称', ' condition name')}
                placeholder={t('条件名称', 'Name')}
                autoFocus={fresh}
                maxLength={32}
                defaultValue={l.name}
                onFocus={(e) => {
                  if (fresh) e.currentTarget.select()
                }}
                onChange={(e) => {
                  const name = e.target.value.trim()
                  if (name) patch(i, { name })
                }}
                onBlur={(e) => {
                  e.currentTarget.value = l.name
                }}
              />
              {fresh && i === rows.length - 1 && (
                <Button
                  size="sm"
                  aria-label={t('撤销新增条件', 'Discard new condition')}
                  onClick={() => {
                    save({ labels: rows.slice(0, -1) })
                  }}
                >
                  ×
                </Button>
              )}
            </div>
            <small className={s.fieldCaption}>{target}</small>
            <Input
              aria-label={name + ' ' + target}
              name={'target' + i}
              maxLength={32}
              defaultValue={l.concentration}
              onChange={(e) => patch(i, { concentration: e.target.value.trim() })}
            />
            <UnitPicker
              name={name + ' ' + target + ' ' + unit}
              zh={zh}
              value={labelUnit(l)}
              onChange={(v) => {
                const [numeratorUnit, ...rest] = v.split('/')
                patch(i, { numeratorUnit, denominatorUnit: rest.join('/') })
              }}
            />
            <small className={s.fieldCaption}>{stock}</small>
            <Input
              aria-label={name + ' ' + stock}
              name={'stock' + i}
              type="number"
              min="0"
              step="any"
              {...numberField(l.stock, (v) => patch(i, { stock: v }))}
            />
            <UnitPicker
              name={name + ' ' + stock + ' ' + unit}
              zh={zh}
              value={l.stockUnit ?? labelUnit(l)}
              onChange={(stockUnit) => patch(i, { stockUnit })}
            />
            <small className={s.fieldCaption}>{addition}</small>
            <Input
              aria-label={name + ' ' + addition}
              name={'addition' + i}
              type="number"
              min="0"
              step="any"
              {...numberField(l.additionUL, (v) => patch(i, { additionUL: v }))}
            />
            <small className={s.fieldCaption}>{t('条件备注', 'Condition notes')}</small>
            <ConditionNote
              label={letter + t(' 条件备注', ' condition notes')}
              value={l.note ?? ''}
              placeholder={t('添加备注', 'Add note')}
              onChange={(note) => patch(i, { note })}
            />
          </div>
        )
      })}
      <Button
        className={s.addCondition}
        variant="outline"
        disabled={rows.length >= colors.length}
        onClick={add}
        aria-label={t('添加实验条件', 'Add condition')}
      >
        {rows.length >= colors.length
          ? t('已达 8 个条件上限', '8 conditions maximum')
          : t('＋ 添加实验条件', '＋ Add condition')}
      </Button>
      <label>
        <strong>{t('整板备注', 'Notes')}</strong>
        <textarea
          name="notes"
          rows={8}
          className={s.plateNotes}
          value={d.notes}
          onChange={(e) => save({ notes: e.target.value })}
        />
      </label>
      <small role="status" className={failed ? s.danger : undefined}>
        {failed
          ? t('本机保存失败，修改仅在本页保留', 'Storage unavailable. Changes are temporary.')
          : t('更改自动保存到本机', 'Changes save automatically on this device')}
      </small>
    </div>
  )
}
