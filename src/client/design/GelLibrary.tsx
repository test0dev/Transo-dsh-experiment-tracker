import { stores } from '../../data/storage.ts'
import {localOwner} from '../members.ts'
import page from '../page.module.css'
import { useState } from 'react'
import { Button, Input, Segments, Dialog, usePreviewSize } from './Controls.tsx'
import { ConditionColor } from './ConditionColor.tsx'
import { validTemplate, type GelTemplate, type Design } from './model.ts'
import {
  occupiedLane,
  templateTitle,
  builtins,
  defaultBand,
  readTemplates,
} from './gelTemplates.ts'
import s from './design.module.css'

function Preview({ item }: { item: GelTemplate }) {
  return (
    <span
      className={s.bandPreview}
      style={{ gridTemplateRows: 'repeat(' + Math.ceil(item.bands.length / 2) + ', 1fr)' }}
    >
      {item.bands.map((b) => (
        <span key={b.value} data-bright={b.highlight}>
          <i style={{ background: b.color }} />
          {b.value}
        </span>
      ))}
    </span>
  )
}

type Props = {
  back: () => void
  zh: boolean
  target?: { d: Design; lane: number; setLane: (n: number) => void; remove: () => void }
  apply?: (item: GelTemplate) => void
}
export function GelLibrary({ zh, target, apply, back }: Props) {
  const family = target?.d.gel?.family
  const current = target?.d.gel?.references?.[target.lane]
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [kind, choose] = useState<GelTemplate['family']>(family ?? 'protein')
  const [items, set] = useState(readTemplates)
  const [query, search] = useState('')
  const [draft, edit] = useState<GelTemplate>()
  const [failed, fail] = useState(false)
  const { previewSize, sizePicker } = usePreviewSize(zh, 'templates')
  const unit = kind === 'protein' ? 'kDa' : 'bp'
  const name = kind === 'protein' ? 'Marker' : 'Ladder'
  const catalog = builtins(kind)
  const local = new Map((items ?? []).filter((x) => x.family === kind).map((x) => [x.id, x]))
  const defaults = new Set(catalog.map((x) => x.id))
  const personal = [...local.values()].filter((x) => !defaults.has(x.id))
  const entries = [...personal, ...catalog.map((x) => local.get(x.id) ?? x)].filter((x) =>
    [x.brand, x.name, x.version, ...x.bands.map((b) => b.value)]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  const isNew = draft && !defaults.has(draft.id) && !local.has(draft.id)
  function close() {
    edit(undefined)
    fail(false)
  }
  function save(value?: GelTemplate) {
    if (!items || !draft) return
    const next = items.filter((x) => x.id !== draft.id)
    if (value) next.unshift({...value,ownerId:value.ownerId??localOwner.id})
    try {
      stores.templates.write(next)
      set(next)
      close()
      if (isNew) search('')
    } catch {
      fail(true)
    }
  }
  return (
    <>
      {target ? (
        <div className={s.importControls}>
          <strong>{t('目标泳道', 'Target lane')}</strong>
          <div className={s.inline}>
            {Array.from({ length: target.d.cols + 1 }, (_, i) => {
              const ref = target.d.gel?.references?.[i]
              return (
                <Button
                  key={i}
                  size="sm"
                  variant={target.lane === i ? 'primary' : 'outline'}
                  aria-pressed={target.lane === i}
                  onClick={() => target.setLane(i)}
                  title={ref ? templateTitle(ref) : target.d.colNames[i]}
                >
                  {i === target.d.cols ? '＋ ' : ''}L{i + 1}
                  {ref ? ' •' : ''}
                </Button>
              )
            })}
          </div>
          <div className={s.row}>
            <small>
              {current
                ? t('点击卡片替换 ', 'Click a card to replace ') + templateTitle(current)
                : occupiedLane(target.d, target.lane)
                  ? t(
                      '此泳道已有条带。点击卡片将在此插入新泳道，原泳道及后续泳道右移。',
                      'Occupied lane. Selecting a card inserts a lane here and shifts existing lanes right.',
                    )
                  : t('点击卡片导入至 ', 'Click a card to import into ') + 'L' + (target.lane + 1)}
            </small>
            {current && (
              <Button size="sm" className={s.danger} onClick={target.remove}>
                {t('移除引用', 'Remove reference')}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className={page.trail}>
            <Button size="sm" onClick={back}>
              {'‹　'}
              {t('设计库', 'Designs')}
            </Button>
            <small>{t('本机模板', 'Local templates')}</small>
          </div>
          <div className={page.header}>
            <h1>
              {t('Marker / Ladder 模板库', 'Marker / Ladder library')} <sup>{entries.length}</sup>
            </h1>
            <Button
              variant="primary"
              disabled={!items}
              onClick={() =>
                edit({ id: crypto.randomUUID(), family: kind, name: '', brand: '', version: '', bands: [] })
              }
            >
              {t('＋ 新建模板', '＋ New template')}
            </Button>
          </div>
        </>
      )}
      <div className={target ? s.row : page.toolbar}>
        {!target && (
          <Segments
            label={t('模板类型', 'Template type')}
            value={kind}
            options={[
              { label: 'Marker · kDa', value: 'protein' },
              { label: 'Ladder · bp', value: 'nucleic' },
            ]}
            onChange={(v) => {
              choose(v)
              search('')
            }}
          />
        )}
        <div className={s.inline}>
          <Input
            type="search"
            className={s.search}
            placeholder={t('搜索品牌、型号、版本或数值', 'Brand, model, version or value')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {sizePicker}
        </div>
      </div>
      {!items && (
        <small role="alert">{t('模板库读取失败，请检查本机存储', 'Template storage unavailable')}</small>
      )}
      {!entries.length && <div className={s.empty}>{t('没有匹配的模板', 'No matching templates')}</div>}
      <div className={target ? s.grid + ' ' + s.importGrid : s.grid} data-size={previewSize}>
        {entries.map((item) => {
          const title = [item.name, item.version].filter(Boolean).join(' · ')
          const content = (
            <>
              <Preview item={item} />
              <span className={s.templateInfo}>
                <small title={item.brand}>{item.brand || name}</small>
                <strong title={title}>{title}</strong>
                <small>
                  {item.bands.length}
                  {t(' 条', ' bands')} · {unit}
                  {local.has(item.id) ? t(' · 我的', ' · Mine') : ''}
                </small>
              </span>
            </>
          )
          return (
            <article key={item.id} className={s.templateCard}>
              {apply ? (
                <button
                  type="button"
                  className={s.card}
                  onClick={() => apply(item)}
                  aria-label={t('导入 ', 'Import ') + item.brand + ' ' + title}
                >
                  {content}
                </button>
              ) : (
                <div className={s.card}>{content}</div>
              )}
              {!target && (
                <div className={s.actions}>
                  <Button size="sm" disabled={!items} onClick={() => edit(item)}>
                    {t('编辑', 'Edit')}
                  </Button>
                </div>
              )}
            </article>
          )
        })}
      </div>
      {draft && (
        <Dialog
          zh={zh}
          title={(isNew ? t('新建模板', 'New template') : t('编辑模板', 'Edit template')) + ' · ' + name}
          close={close}
        >
          <div className={s.templateEditor}>
            {failed && (
              <small role="alert">{t('保存失败，请检查本机存储', 'Could not save to local storage')}</small>
            )}
            <TemplateForm
              zh={zh}
              initial={draft}
              cancel={close}
              commit={save}
              builtin={defaults.has(draft.id)}
              reset={local.has(draft.id) ? () => save() : undefined}
            />
          </div>
        </Dialog>
      )}
    </>
  )
}

function TemplateForm({
  zh,
  initial,
  cancel,
  commit,
  reset,
  builtin,
}: {
  zh: boolean
  initial: GelTemplate
  cancel: () => void
  commit: (v: GelTemplate) => void
  reset?: () => void
  builtin: boolean
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [confirm, ask] = useState(false)
  const [draft, set] = useState(initial)
  const [text, input] = useState(initial.bands.map((b) => b.value).join(', '))
  const protein = draft.family === 'protein'
  const unit = protein ? 'kDa' : 'bp'
  const values = text
    .trim()
    .split(/[,，\s]+/)
    .map(Number)
  const bands = values.map(
    (v, i) =>
      draft.bands.find((b) => b.value === v) ?? { ...defaultBand(draft.family, v, i), highlight: false },
  )
  const item = {
    ...draft,
    name: draft.name.trim(),
    brand: draft.brand.trim(),
    version: draft.version.trim(),
    bands,
  }
  const valid = validTemplate({ ...item, name: '_' }) && bands.length <= 24
  return (
    <>
      <div className={s.templateFields}>
        {(['name', 'brand', 'version'] as const).map((key, i) => (
          <label key={key}>
            {[t('名称 / 型号', 'Name / model'), t('品牌', 'Brand'), t('版本', 'Version')][i]}
            <Input
              autoFocus={i === 0}
              value={draft[key]}
              maxLength={60}
              onChange={(e) => set({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <label>
        {t('条带数值', 'Band values')} · {unit}
        <textarea
          rows={2}
          value={text}
          placeholder={protein ? '180, 130, 100, …' : '2000, 1000, 750, …'}
          onChange={(e) => input(e.target.value)}
        />
      </label>
      <small className={text && !valid ? s.danger : undefined}>
        {t(
          '输入 2–24 个递减正数，以逗号或空格分隔。',
          'Enter 2–24 descending positive values separated by commas or spaces. ',
        )}
        {protein
          ? t('点击色块修改颜色。', 'Click a swatch to change color.')
          : t('bp 需为整数，勾选加亮。', 'Use whole bp. Check to highlight.')}
      </small>
      {valid && (
        <div className={s.templateBands}>
          {bands.map((b, i) => {
            const patch = (part: Partial<typeof b>) =>
              set({ ...draft, bands: bands.map((x, j) => (i === j ? { ...x, ...part } : x)) })
            return protein ? (
              <div className={s.inline} key={b.value}>
                <ConditionColor
                  zh={zh}
                  value={b.color}
                  letter=" "
                  label={b.value + ' ' + unit + t(' 颜色', ' color')}
                  onChange={(color) => patch({ color })}
                />
                {b.value}
              </div>
            ) : (
              <label className={s.inline} key={b.value}>
                <Input
                  type="checkbox"
                  checked={b.highlight}
                  onChange={(e) => patch({ highlight: e.target.checked })}
                />
                {b.value}
              </label>
            )
          })}
        </div>
      )}
      <div className={s.row}>
        {confirm ? (
          <>
            <span>
              {builtin
                ? t('恢复内置模板？', 'Reset to original?')
                : t('删除此模板？', 'Delete this template?')}
            </span>
            <div className={s.inline}>
              <Button onClick={() => ask(false)}>{t('取消', 'Cancel')}</Button>
              <Button className={s.danger} onClick={reset}>
                {t('确认', 'Confirm')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div>
              {reset && (
                <Button className={s.danger} onClick={() => ask(true)}>
                  {builtin ? t('恢复默认', 'Reset') : t('删除模板', 'Delete template')}
                </Button>
              )}
            </div>
            <div className={s.inline}>
              <Button onClick={cancel}>{t('取消', 'Cancel')}</Button>
              <Button variant="primary" disabled={!valid || !item.name} onClick={() => commit(item)}>
                {t('保存模板', 'Save template')}
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
