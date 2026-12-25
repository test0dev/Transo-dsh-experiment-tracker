import { templateTitle } from './gelTemplates.ts'
import { ConditionColor } from './ConditionColor.tsx'
import { ConditionNote } from './ConditionNote.tsx'
import { Button, Input, Segments } from './Controls.tsx'
import { useState } from 'react'
import {
  tick,
  unit,
  parseGelScale,
  hasMark,
  moveMarks,
  assign,
  colors,
  colorInk,
  removeLabel,
  type Label,
  type Design,
  type Gel,
} from './model.ts'
import s from './design.module.css'

type Props = {
  d: Design
  zh: boolean
  selection: number[]
  select: (a: number[]) => void
  change: (patch: Partial<Design>) => void
}
export function GelControls({
  d,
  zh,
  selection,
  select,
  change,
  edit,
}: Props & { edit: (index?: number) => void }) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const g = d.gel!,
    dna = g.family === 'nucleic'
  const i = selection.length === 1 ? selection[0] : undefined
  const row = i === undefined ? 0 : Math.floor(i / d.cols)
  const col = i === undefined ? 0 : i % d.cols
  const group = i === undefined ? 0 : d.marks[i]!
  const label = d.labels[group - 1]

  const reference = i === undefined ? undefined : g.references?.[col]
  if (reference)
    return (
      <div className={s.inspector}>
        <strong>
          L{col + 1} · {dna ? 'Ladder' : 'Marker'}
        </strong>
        <p>{templateTitle(reference)}</p>
        <small>
          {reference.bands.length}
          {t(' 条', ' bands')} · {unit(g)}
        </small>
      </div>
    )
  const title = dna ? t('核酸片段', 'Fragments') : t('蛋白条带', 'Proteins')
  return (
    <>
      <div className={s.row}>
        <strong>{title}</strong>
        <Button size="sm" onClick={() => edit(d.labels.length)} disabled={d.labels.length >= colors.length}>
          {t('＋ 添加', '＋ Add')}
        </Button>
      </div>
      <small>
        {selection.length
          ? t('点击标注选区，再次点击可清除', 'Click to assign. Click again to clear.')
          : t('点击名称查看条带位置', 'Click a name to locate bands')}
      </small>
      <div className={s.conditions}>
        {d.labels.map((l, j) => {
          const id = j + 1
          const cells = d.marks.flatMap((m, n) => (m === id ? [n] : []))
          const active = selection.length > 0 && selection.every((n) => d.marks[n] === id)
          return (
            <div key={j} className={s.conditionRow}>
              <Button
                size="sm"
                aria-pressed={active}
                onClick={() =>
                  selection.length ? change(assign(d, selection, active ? 0 : id)) : select(cells)
                }
              >
                <small>{cells.length}</small>
                <b style={{ background: l.color, color: colorInk(l.color) }}>{String.fromCharCode(65 + j)}</b>
                <span title={l.name}>{l.name}</span>
                {active && <small>✓</small>}
              </Button>
              <Button size="sm" aria-label={t('编辑 ', 'Edit ') + l.name} onClick={() => edit(j)}>
                •••
              </Button>
            </div>
          )
        })}
      </div>
      {i !== undefined && (
        <div className={s.inspector}>
          <label>
            {t('泳道名称', 'Lane name')}
            <Input
              value={d.colNames[col]}
              maxLength={22}
              onChange={(e) =>
                change({ colNames: d.colNames.map((v, j) => (j === col ? e.target.value : v)) })
              }
            />
          </label>
          {label && (
            <>
              <label>
                {dna ? t('片段长度', 'Length') : t('分子量', 'Mass')} · {unit(g)}
                <select
                  value={row}
                  onChange={(e) => {
                    const pos = Number(e.target.value) * d.cols + col
                    const moved = moveMarks(d, [i], i, pos)
                    if (!moved) return
                    const { targets, ...patch } = moved
                    change(patch)
                    select(targets)
                  }}
                >
                  {g.scale.map((_, r) => (
                    <option key={r} disabled={r !== row && hasMark(d, r * d.cols + col)} value={r}>
                      {tick(g, r)}
                    </option>
                  ))}
                </select>
              </label>
              <small>{t('本行覆盖的泳道', 'Lanes on this row')}</small>
              <div className={s.laneKeys}>
                {d.colNames.map((_, j) => {
                  const pos = row * d.cols + j,
                    v = d.marks[pos]
                  return (
                    <Button
                      key={j}
                      size="sm"
                      variant={group === v ? 'primary' : 'outline'}
                      disabled={!!g.references?.[j] || (!!v && v !== group)}
                      aria-pressed={group === v}
                      onClick={() => {
                        const marks = d.marks.slice()
                        marks[pos] = v ? 0 : group
                        change({ marks })
                        if (pos === i) select([])
                      }}
                    >
                      L{j + 1}
                    </Button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}

export function GelSettings({
  d,
  zh,
  save,
  failed,
  focus,
}: {
  d: Design
  zh: boolean
  save: Props['change']
  failed: boolean
  focus?: number
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const g = d.gel!,
    dna = g.family === 'nucleic'
  const [tab, setTab] = useState(0)
  const [active, setActive] = useState(focus)
  const patch = (part: Partial<Gel>) => save({ gel: { ...g, ...part } })
  const rename = (column: number, name: string) =>
    save({ colNames: d.colNames.map((v, n) => (n === column ? name : v)) })
  function update(i: number, part: Partial<Label>) {
    save({ labels: d.labels.map((l, j) => (i === j ? { ...l, ...part } : l)) })
  }
  const title = dna ? t('片段名称', 'Fragment name') : t('蛋白名称', 'Protein name')
  function add() {
    const color = colors.find((c) => !d.labels.some((l) => l.color === c))
    if (!color) return
    setActive(d.labels.length)
    save({
      labels: [
        ...d.labels,
        {
          name:
            (dna ? t('片段 ', 'Fragment ') : t('蛋白 ', 'Protein ')) +
            String.fromCharCode(65 + d.labels.length),
          color,
        },
      ],
    })
  }
  const names = [
    dna ? t('片段', 'Bands') : t('蛋白', 'Bands'),
    t('泳道', 'Lanes'),
    t('刻度', 'Scale'),
    dna ? t('参考线', 'Guides') : t('裁膜线', 'Cuts'),
  ]
  return (
    <div className={s.gelSettings}>
      <Segments
        className={s.gelTabs}
        label={t('电泳属性', 'Gel properties')}
        value={String(tab)}
        options={names.map((label, i) => ({ value: String(i), label }))}
        onChange={(v) => setTab(Number(v))}
      />

      {tab === 0 && (
        <>
          <div className={s.gelEntry}>
            <strong>{title}</strong>
            <strong>{t('备注', 'Notes')}</strong>
          </div>
          {d.labels.map((l, i) => {
            const letter = String.fromCharCode(65 + i)
            return (
              <div className={s.gelEntry} key={i}>
                <div className={s.conditionName}>
                  <ConditionColor
                    label={letter + t(' 颜色', ' color')}
                    letter={letter}
                    value={l.color}
                    zh={zh}
                    onChange={(color) => update(i, { color })}
                  />
                  <Input
                    aria-label={letter + ' ' + title}
                    data-modal-autofocus={active === i ? '' : undefined}
                    autoFocus={active === i}
                    maxLength={32}
                    value={l.name}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      update(i, { name: e.target.value })
                    }}
                    onBlur={() => {
                      if (!l.name.trim()) update(i, { name: letter })
                    }}
                  />
                </div>
                <ConditionNote
                  label={letter + t(' 备注', ' notes')}
                  value={l.note ?? ''}
                  placeholder={t('添加备注', 'Add note')}
                  onChange={(note) => update(i, { note })}
                />
                <Button
                  size="sm"
                  className={s.danger}
                  title={t('移除此项和对应的所有条带', 'Remove the label and its bands')}
                  disabled={d.labels.length === 1}
                  onClick={() => {
                    setActive(undefined)
                    save(removeLabel(d, i))
                  }}
                >
                  {t('移除', 'Remove')}
                </Button>
              </div>
            )
          })}
          <Button
            variant="outline"
            className={s.addCondition}
            disabled={d.labels.length >= colors.length}
            onClick={add}
          >
            {dna ? t('＋ 添加片段', '＋ Add fragment') : t('＋ 添加蛋白', '＋ Add protein')}
          </Button>
          <label>
            {t('整板备注', 'Gel notes')}
            <textarea
              className={s.designMemo}
              rows={8}
              value={d.notes}
              onChange={(e) => save({ notes: e.target.value })}
            />
          </label>
        </>
      )}
      {tab === 1 && (
        <div className={s.gelSection}>
          <small>{t('编辑名称会同步更新图上方的泳道标签。', 'Names appear above the lanes.')}</small>
          {d.colNames.map((v, j) => (
            <label className={s.lane} key={j}>
              L{j + 1}
              <Input maxLength={22} value={v} onChange={(e) => rename(j, e.target.value)} />
            </label>
          ))}
        </div>
      )}
      {tab === 2 && (
        <div className={s.gelSection}>
          {dna && (
            <Segments
              label={t('单位', 'Unit')}
              value={g.kb ? 'kb' : 'bp'}
              options={['bp', 'kb'].map((value) => ({ value, label: value }))}
              onChange={(v) => patch({ kb: v === 'kb' })}
            />
          )}
          {Object.keys(g.references ?? {}).length ? (
            <small>
              {t(
                '刻度由已导入的泳道决定，移除引用后可手动修改。',
                'Imported lanes define the scale. Remove references to edit it manually.',
              )}
            </small>
          ) : (
            <Scale key={unit(g)} g={g} zh={zh} apply={(scale) => patch({ scale, template: undefined })} />
          )}
        </div>
      )}
      {tab === 3 && (
        <div className={s.gelSection}>
          <small>{t('勾选后在对应行下方显示虚线。', 'Toggle a dashed line below each row.')}</small>
          {g.scale.slice(0, -1).map((_, r) => (
            <label key={r} className={s.lineToggle}>
              <Input
                type="checkbox"
                checked={g.guides.includes(r)}
                onChange={(e) =>
                  patch({ guides: e.target.checked ? [...g.guides, r] : g.guides.filter((v) => v !== r) })
                }
              />
              {tick(g, r)} – {tick(g, r + 1)} {unit(g)}
            </label>
          ))}
        </div>
      )}
      <small role="status" className={failed ? s.danger : undefined}>
        {failed
          ? t('本机保存失败，修改仅在本页保留', 'Storage unavailable')
          : t('有效更改自动保存到本机', 'Valid edits save automatically')}
      </small>
    </div>
  )
}

function Scale({ g, zh, apply }: { g: Gel; zh: boolean; apply: (values: number[]) => void }) {
  const [text, set] = useState(() => g.scale.map((_, r) => tick(g, r)).join(', '))
  const valid = parseGelScale(g, text)
  return (
    <>
      <label>
        {(zh ? '行刻度 · ' : 'Row scale · ') + unit(g)}
        <textarea
          rows={3}
          value={text}
          onChange={(e) => {
            set(e.target.value)
            const values = parseGelScale(g, e.target.value)
            if (values && values.join() !== g.scale.join()) apply(values)
          }}
        />
      </label>
      <small className={valid ? undefined : s.danger}>
        {zh
          ? '输入 ' + g.scale.length + ' 个递减正数，核酸需对应整数 bp。手动修改刻度将取消模板样式。'
          : 'Enter ' +
            g.scale.length +
            ' descending positive values. Use whole bp. Editing resets template styling.'}
      </small>
    </>
  )
}
