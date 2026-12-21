import { GelLibrary } from './GelLibrary.tsx'
import { applyTemplate, preferredLane, removeReference, templateTitle } from './gelTemplates.ts'
import { recordEdit, stepHistory, type DesignHistory } from './history.ts'
import { Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import page from '../page.module.css'
import { PlateSettings } from './PlateSettings.tsx'
import { plateSample, plateSummary } from './model.ts'
import { Button, Input, Segments, Dialog, usePreviewSize } from './Controls.tsx'
import { useEffect, useRef, useState } from 'react'
import { Board } from './Board.tsx'
import {
  colors,
  defaults,
  key,
  kinds,
  load,
  make,
  removeLabel,
  sizeLabel,
  sizes,
  type Design,
  type Kind,
} from './model.ts'
import { DesignActions } from './DesignActions.tsx'
import { PlateControls, ConditionEditor } from './PlateControls.tsx'
import { assign, conditions, countMarks, erase, concentration } from './model.ts'
import { GelControls, GelSettings } from './GelControls.tsx'
import { cellName, gelTitle, type GelFamily } from './model.ts'
import s from './design.module.css'

function strings(zh: boolean) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const types = {
    plate: t('孔板', 'Plate'),
    gel: t('电泳', 'Gel'),
    flow: t('流式', 'Flow'),
    doc: t('文档', 'Document'),
  }
  return { t, types }
}
export function Designs({ zh, exit }: { zh: boolean; exit: () => void }) {
  const library = zh ? '设计库' : 'Designs'
  const { t, types } = strings(zh)
  const [source] = useState(() => load(zh))
  const [items, set] = useState(source.items)
  const [histories, setHistories] = useState<Record<string, DesignHistory>>({})
  const [failed, fail] = useState(source.error)
  const [id, open] = useState('')
  const [templates, showTemplates] = useState(false)
  const [more, showMore] = useState('')
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    root.current?.scrollTo(0, 0)
  }, [id, templates])
  const [filter, choose] = useState<Kind | 'all'>('all')
  const [query, search] = useState('')
  const [list, layout] = useState(false)
  const { previewSize, sizePicker } = usePreviewSize(zh, 'designs')
  const [creating, create] = useState<Kind>()
  const [family, setFamily] = useState<GelFamily>('protein')
  const [size, resize] = useState(0)
  const [name, title] = useState('')
  const [deleting, remove] = useState<Design>()
  const [trash, discard] = useState<Design>()
  const current = items.find((d) => d.id === id)
  const visible = items
    .filter(
      (d) =>
        (filter === 'all' || d.kind === filter) &&
        [
          d.name,
          d.notes,
          ...Object.values(d.gel?.references ?? {}).map(templateTitle),
          d.gel?.template?.name,
          d.gel?.template?.brand,
          d.gel?.template?.version,
          plateSummary(d, zh),
          types[d.kind],
          d.gel ? gelTitle(d.gel.family, zh) : '',
          ...d.labels.flatMap((l) => [l.name, l.note, concentration(l)]),
          ...Object.values(d.wells ?? {}).flatMap((w) => [w.name, w.note]),
        ]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated)
  function save(next: Design[]) {
    set(next)
    if (source.error) return
    try {
      localStorage.setItem(key, JSON.stringify(next))
      fail(false)
    } catch {
      fail(true)
    }
  }
  function update(d: Design) {
    save(items.map((item) => (item.id === d.id ? { ...d, updated: Date.now() } : item)))
  }
  function start(k: Kind) {
    setFamily('protein')
    create(k)
    resize(defaults[k])
    title('')
  }
  function insert(d: Design) {
    save([d, ...items])
    search('')
    choose('all')
    open(d.id)
  }
  function actions(d: Design) {
    const pin = d.pinned ? t('取消置顶', 'Unpin') : t('置顶', 'Pin')
    const moreLabel = t('更多操作', 'More actions')
    const expanded = more === d.id
    return (
      <div className={s.actions}>
        <Button
          size="sm"
          title={pin}
          aria-label={pin + ' · ' + d.name}
          aria-pressed={d.pinned}
          onClick={() => update({ ...d, pinned: !d.pinned })}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            aria-hidden="true"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={d.pinned ? 'currentColor' : 'none'}
          >
            <path d="M7 3h10l-1 2v5l3 3v2H5v-2l3-3V5zM12 15v6" transform="rotate(32 12 12)" />
          </svg>
        </Button>
        <Menu
          compact
          portal
          align="end"
          open={expanded}
          onClose={() => showMore('')}
          items={[
            { id: 'copy', label: t('复制', 'Copy') },
            { id: 'delete', label: t('删除', 'Delete'), danger: true },
          ]}
          onSelect={(action) => {
            showMore('')
            if (action === 'delete') remove(d)
            if (action === 'copy')
              insert({
                ...d,
                id: crypto.randomUUID(),
                updated: Date.now(),
                pinned: false,
                name: d.name + t(' 副本', ' copy'),
              })
          }}
          anchor={
            <Button
              size="sm"
              title={moreLabel}
              aria-label={moreLabel + ' · ' + d.name}
              aria-haspopup="menu"
              aria-expanded={expanded}
              onClick={() => showMore(expanded ? '' : d.id)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                <circle cx="5" cy="12" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="19" cy="12" r="1.8" />
              </svg>
            </Button>
          }
        />
      </div>
    )
  }
  const status = failed
    ? t('本地存储不可用，当前修改仅在本页保留', 'Storage unavailable. Changes are temporary.')
    : t('本机保存', 'Local storage')
  return (
    <section ref={root} className={page.frame}>
      <div className={page.page + ' ' + s.root}>
        {!templates && (
          <div className={page.trail}>
            <Button size="sm" onClick={() => (current ? open('') : exit())}>
              ‹　{current ? library : t('实验管理', 'Experiments')}
            </Button>
            <small role="status" className={failed ? s.danger : undefined}>
              {status}
            </small>
          </div>
        )}
        {current ? (
          <Editor
            stack={histories[id] ?? { past: [], future: [] }}
            setStack={(stack) => setHistories((prev) => ({ ...prev, [id]: stack }))}
            storageFailed={failed}
            key={id}
            data={current}
            zh={zh}
            update={update}
          />
        ) : templates ? (
          <GelLibrary zh={zh} back={() => showTemplates(false)} />
        ) : (
          <>
            <div className={page.header}>
              <h1>
                {library} <sup>{items.length}</sup>
              </h1>
              <div className={s.inline}>
                <Button variant="outline" onClick={() => showTemplates(true)}>
                  {t('Marker / Ladder 模板库', 'Marker / Ladder library')}
                </Button>
                <Button variant="outline" onClick={() => insert(plateSample(zh))}>
                  {t('＋ 孔板示例', '＋ Plate example')}
                </Button>
                <Button variant="primary" onClick={() => start(filter === 'all' ? 'plate' : filter)}>
                  {t('＋ 新建设计', '＋ New design')}
                </Button>
              </div>
            </div>
            <div className={page.toolbar}>
              <Segments
                label={t('设计类型', 'Design type')}
                value={filter}
                options={(['all', ...kinds] as const).map((k) => ({
                  value: k,
                  label: k === 'all' ? t('全部', 'All') : types[k],
                }))}
                onChange={(k) => choose(k)}
              />
              <div className={s.inline}>
                <Input
                  className={s.search}
                  type="search"
                  value={query}
                  placeholder={t('搜索名称、条件或备注', 'Search names, conditions or notes')}
                  onChange={(e) => search(e.target.value)}
                />
                {sizePicker}
                <Button variant="outline" onClick={() => layout(!list)}>
                  {list ? t('▦ 卡片', '▦ Cards') : t('☰ 列表', '☰ List')}
                </Button>
              </div>
            </div>
            {trash && (
              <div className={s.notice}>
                {t('已删除', 'Deleted')} · {trash.name}{' '}
                <Button
                  onClick={() => {
                    save([...items, trash])
                    discard(undefined)
                    search('')
                    choose('all')
                  }}
                >
                  {t('撤销删除', 'Restore')}
                </Button>
              </div>
            )}
            <div className={list ? s.list : s.grid} data-size={previewSize}>
              {visible.map((d) => (
                <article key={d.id}>
                  <button type="button" className={s.card} onClick={() => open(d.id)}>
                    <div className={s.thumb}>
                      <Board data={d} zh={zh} />
                    </div>
                    <div className={s.meta}>
                      <small>
                        {d.gel ? gelTitle(d.gel.family, zh) : types[d.kind]}
                        {' · '}
                        {d.kind === 'doc'
                          ? d.notes.length + t(' 字', ' chars')
                          : sizeLabel(d.kind, d.rows, d.cols, zh)}
                      </small>
                      <strong title={d.name}>{d.name}</strong>
                      <small>
                        <span>{new Date(d.updated).toLocaleDateString(zh ? 'zh-CN' : 'en-US')}</span>
                        {d.kind !== 'doc' && <span>{countMarks(d) + ' / ' + d.marks.length}</span>}
                      </small>
                    </div>
                  </button>
                  {actions(d)}
                </article>
              ))}
            </div>
            {!visible.length && (
              <div className={s.empty}>
                {items.length
                  ? t('没有匹配的设计', 'No matching designs')
                  : t('新建设计，开始第一份草图', 'Create your first design')}
              </div>
            )}
          </>
        )}
        {creating && (
          <Dialog zh={zh} title={t('新建设计', 'New design')} close={() => create(undefined)}>
            <Segments
              label={t('设计类型', 'Design type')}
              value={creating}
              options={kinds.map((k) => ({ value: k, label: types[k] }))}
              onChange={(k) => {
                create(k)
                resize(defaults[k])
              }}
            />
            {creating === 'gel' && (
              <div className={s.families}>
                {(['protein', 'nucleic'] as const).map((f) => (
                  <Button key={f} aria-pressed={family === f} onClick={() => setFamily(f)}>
                    <div className={s.gelIcon} data-family={f}>
                      {Array.from({ length: 6 }, (_, i) => (
                        <span key={i} />
                      ))}
                    </div>
                    {gelTitle(f, zh)}
                    <small>{f === 'protein' ? 'Marker · kDa' : 'Ladder · bp / kb'}</small>
                  </Button>
                ))}
              </div>
            )}
            <form
              className={page.editor}
              onSubmit={(e) => {
                e.preventDefault()
                insert(
                  make(
                    creating,
                    name.trim() ||
                      (creating === 'gel' ? gelTitle(family, zh) : types[creating]) +
                        ' ' +
                        (items.filter((x) => x.kind === creating).length + 1),
                    zh,
                    size,
                    false,
                    family,
                  ),
                )
                create(undefined)
              }}
            >
              <label>
                {t('设计名称', 'Design name')}
                <Input
                  data-modal-autofocus=""
                  maxLength={80}
                  value={name}
                  onChange={(e) => title(e.target.value)}
                  placeholder={t('留空自动命名', 'Optional')}
                />
              </label>
              {creating !== 'doc' && (
                <label>
                  {t('布局', 'Layout')}
                  <select value={size} onChange={(e) => resize(+e.target.value)}>
                    {sizes[creating].map(([r, c], i) => (
                      <option key={i} value={i}>
                        {sizeLabel(creating, r, c, zh)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Button type="submit" variant="primary">
                {t('创建并编辑', 'Create and edit')}
              </Button>
            </form>
          </Dialog>
        )}
        {deleting && (
          <Dialog zh={zh} title={t('删除设计？', 'Delete design?')} close={() => remove(undefined)}>
            <p>{deleting.name}</p>
            <p>
              {t(
                '离开设计库前，可撤销最近一次删除。',
                'You can restore the last deletion before leaving Designs.',
              )}
            </p>
            <div className={s.inline}>
              <Button onClick={() => remove(undefined)}>{t('取消', 'Cancel')}</Button>
              <Button
                className={s.danger}
                onClick={() => {
                  discard(deleting)
                  save(items.filter((d) => d.id !== deleting.id))
                  remove(undefined)
                }}
              >
                {t('确认删除', 'Delete')}
              </Button>
            </div>
          </Dialog>
        )}
      </div>
    </section>
  )
}

function Editor({
  data: d,
  zh,
  update,
  storageFailed,
  stack,
  setStack,
}: {
  stack: DesignHistory
  setStack: (stack: DesignHistory) => void
  storageFailed: boolean
  data: Design
  zh: boolean
  update: (d: Design) => void
}) {
  const { t, types } = strings(zh)
  const [selection, select] = useState<number[]>([])
  const [lane, setLane] = useState<number>()
  const importing = lane !== undefined
  const editor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = editor.current
    if (!root || importing) return
    function outside(e: PointerEvent) {
      if (
        !(e.target instanceof Element) ||
        e.button !== 0 ||
        e.target.closest(
          '[role=dialog],button,input,select,textarea,label,[data-cell],svg[role=grid],a,[contenteditable=true]',
        )
      )
        return
      const active = document.activeElement
      if (root?.contains(active) && (active instanceof HTMLElement || active instanceof SVGElement))
        active.blur()
      if (root?.querySelector('aside')?.contains(e.target)) return
      select((old) => (old.length ? [] : old))
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [importing])
  const [gelFocus, focusGel] = useState<number>()
  const typing = useRef<Element | null>(null)
  const [menu, setMenu] = useState(false)
  const [read, preview] = useState(false)
  const [settings, showSettings] = useState(false)
  const settingsChanged = useRef(false)
  const [editing, edit] = useState<number>()

  function change(patch: Partial<Design>) {
    const next = { ...d, ...patch }
    if (
      Object.entries(patch).every(
        ([key, value]) => JSON.stringify(d[key as keyof Design]) === JSON.stringify(value),
      )
    )
      return false
    const active = document.activeElement
    const field = active?.matches('textarea,input:not([type=checkbox],[type=color])') ? active : null
    if (!field || field !== typing.current) setStack(recordEdit(stack, { design: d, selection }))
    typing.current = field
    update(next)
    return true
  }

  function travel(forward: boolean) {
    const result = stepHistory(stack, { design: d, selection }, forward)
    if (!result) return
    typing.current = null
    setStack(result.stack)
    select(result.selection)
    update(result.design)
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        importing ||
        settings ||
        editing !== undefined ||
        menu ||
        event.isComposing ||
        event.altKey ||
        !(event.metaKey || event.ctrlKey)
      )
        return
      const key = event.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      const el = event.target
      if (
        !(el instanceof Element) ||
        (!editor.current?.closest('section')?.contains(el) && el !== document.body)
      )
        return
      if (el.closest('[contenteditable=true],[role=dialog],textarea:not([data-design-text])')) return
      event.preventDefault()
      event.stopPropagation()
      travel(key === 'y' || event.shiftKey)
    }
    document.addEventListener('keydown', shortcut, true)
    return () => document.removeEventListener('keydown', shortcut, true)
  })
  function apply(m: number) {
    if (!selection.length) {
      select(d.marks.flatMap((_, i) => (conditions(d, i).includes(m) ? [i] : [])))
      return
    }
    change(m ? assign(d, selection, m) : erase(d, selection))
    select([])
  }
  const i = selection[0]
  const chosen = i === undefined ? 0 : d.marks[i]!
  const group = editing === undefined ? undefined : d.labels[editing]
  function patchGroup(patch: Partial<Design['labels'][number]>) {
    change({ labels: d.labels.map((l, j) => (editing === j ? { ...l, ...patch } : l)) })
  }
  const plate = d.kind === 'plate'
  const nextColor = colors.find((v) => !d.labels.some((l) => l.color === v)) || colors[0]!
  function openSettings(index?: number) {
    settingsChanged.current = false
    if (d.gel && index === d.labels.length && index < colors.length) {
      const name =
        (d.gel.family === 'protein' ? t('蛋白 ', 'Protein ') : t('片段 ', 'Fragment ')) +
        String.fromCharCode(65 + index)
      saveSettings({ labels: [...d.labels, { name, color: nextColor }] })
    }
    focusGel(index)
    showSettings(true)
  }
  function saveSettings(patch: Partial<Design>) {
    if (!settingsChanged.current) settingsChanged.current = change(patch)
    else update({ ...d, ...patch })
  }
  const groups = d.kind === 'flow' && (
    <>
      <div className={s.row}>
        <strong>{t('标注分组', 'Groups')}</strong>
        <Button
          disabled={d.labels.length >= colors.length}
          onClick={() => {
            edit(d.labels.length)
            change({
              labels: [
                ...d.labels,
                {
                  name: t('新分组', 'New group'),
                  color: nextColor,
                },
              ],
            })
          }}
        >
          {t('＋ 添加', '＋ Add')}
        </Button>
      </div>
      <small>
        {selection.length
          ? t('点击分组，为选区标注', 'Choose a group to apply')
          : t('拖选区域后标注，或点击分组查看位置', 'Drag to select or click a group to locate')}
      </small>
      {d.labels.map((l, j) => (
        <div className={s.group} key={j}>
          <Button className={s.groupButton} onClick={() => apply(j + 1)}>
            <b style={{ background: l.color }}>{String.fromCharCode(65 + j)}</b>
            <span>{l.name}</span>
            <small>{d.marks.filter((_, idx) => conditions(d, idx).includes(j + 1)).length}</small>
          </Button>
          <Button size="sm" aria-label={t('编辑', 'Edit') + ' ' + l.name} onClick={() => edit(j)}>
            •••
          </Button>
        </div>
      ))}
    </>
  )
  return (
    <>
      {lane !== undefined && d.gel && (
        <Dialog
          zh={zh}
          close={() => setLane(undefined)}
          title={t('导入 ', 'Import ') + (d.gel.family === 'protein' ? 'Marker' : 'Ladder')}
        >
          <GelLibrary
            zh={zh}
            back={() => setLane(undefined)}
            target={{
              d,
              lane,
              setLane,
              remove: () => {
                change(removeReference(d, lane))
                setLane(undefined)
              },
            }}
            apply={(item) => {
              change(applyTemplate(d, item, lane))
              select([])
              setLane(undefined)
            }}
          />
        </Dialog>
      )}
      <div
        ref={editor}
        onBlur={() => {
          typing.current = null
        }}
      >
        <div className={s.row}>
          <Input
            className={s.title}
            aria-label={t('设计名称', 'Design name')}
            value={d.name}
            maxLength={80}
            onChange={(e) => change({ name: e.target.value })}
            onBlur={() => {
              if (!d.name.trim()) change({ name: types[d.kind] })
            }}
          />
          <DesignActions
            d={d}
            zh={zh}
            canUndo={!!stack.past.length}
            canRedo={!!stack.future.length}
            menu={menu}
            setMenu={setMenu}
            travel={travel}
          />
        </div>
        {d.kind === 'doc' ? (
          <div className={s.sheet}>
            <div className={s.row}>
              <small>
                {t('文档', 'Document')}　·　{d.notes.length}
                {t(' 字', ' chars')}
              </small>
              <div className={s.inline}>
                {!read && (
                  <Button
                    onClick={() =>
                      change({ notes: d.notes + (d.notes && !d.notes.endsWith('\n') ? '\n' : '') + '□ ' })
                    }
                  >
                    {t('＋ 待办', '＋ Task')}
                  </Button>
                )}
                <Button variant="outline" onClick={() => preview(!read)}>
                  {read ? t('编辑', 'Edit') : t('预览', 'Preview')}
                </Button>
              </div>
            </div>
            {read ? (
              <div className={s.read}>
                {d.notes.split('\n').map((line, index) => {
                  if (!/^[□☑] /.test(line)) return <div key={index}>{line || ' '}</div>
                  return (
                    <label key={index}>
                      <Input
                        type="checkbox"
                        checked={line.startsWith('☑')}
                        onChange={(e) => {
                          const lines = d.notes.split('\n')
                          lines[index] = (e.target.checked ? '☑' : '□') + line.slice(1)
                          change({ notes: lines.join('\n') })
                        }}
                      />
                      {line.slice(2)}
                    </label>
                  )
                })}
              </div>
            ) : (
              <textarea
                data-design-text=""
                aria-label={types.doc}
                placeholder={t('写下设计思路…', 'Start writing…')}
                value={d.notes}
                onChange={(e) => change({ notes: e.target.value })}
              />
            )}
          </div>
        ) : (
          <div className={s.workspace}>
            <div className={s.panel}>
              <div className={s.row}>
                <strong>
                  {d.gel ? gelTitle(d.gel.family, zh) : types[d.kind]} ·{' '}
                  {sizeLabel(d.kind, d.rows, d.cols, zh)}
                </strong>
                <div className={s.inline}>
                  {(plate || d.gel) && (
                    <Button variant="primary" onClick={() => openSettings()}>
                      {plate ? t('孔板参数', 'Plate settings') : t('电泳参数', 'Gel settings')}
                    </Button>
                  )}
                  {d.gel && (
                    <>
                      <Button variant="outline" onClick={() => setLane(preferredLane(d, selection))}>
                        {t('导入 ', 'Import ')}
                        {d.gel.family === 'protein' ? 'Marker' : 'Ladder'}
                      </Button>
                      <Button
                        aria-pressed={d.gel.annotations}
                        onClick={() => change({ gel: { ...d.gel!, annotations: !d.gel!.annotations } })}
                      >
                        {d.gel.annotations ? t('隐藏名称', 'Hide names') : t('显示名称', 'Show names')}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => change({ gel: { ...d.gel!, dark: !d.gel!.dark } })}
                      >
                        {d.gel.dark ? t('浅色设计', 'Light design') : t('深色预览', 'Dark preview')}
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {d.kind === 'plate' && (
                <small>
                  {[
                    plateSummary(d, zh),
                    countMarks(d) + ' / ' + d.marks.length + t(' 已标注', ' marked'),
                    Object.values(d.wells ?? {}).filter((w) => w.sampled).length + t(' 已采样', ' sampled'),
                  ]
                    .filter(Boolean)
                    .join('　·　')}
                </small>
              )}
              <Board
                data={d}
                zh={zh}
                selection={selection}
                select={select}
                change={change}
                edit={d.gel ? openSettings : edit}
              />
              <div className={s.row}>
                <small>
                  {t('已选 ', 'Selected ')}
                  {selection.length}　·　{countMarks(d)} / {d.marks.length} {t('已标注', 'marked')}
                </small>
                <div className={s.inline}>
                  <Button onClick={() => select(d.marks.map((_, i) => i))}>{t('全选', 'Select all')}</Button>
                  <Button disabled={!selection.length} onClick={() => select([])}>
                    {t('取消选择', 'Deselect')}
                  </Button>
                  <Button disabled={!selection.length} onClick={() => apply(0)}>
                    {t('清除标注', 'Erase')}
                  </Button>
                </div>
              </div>
            </div>
            <aside className={s.panel}>
              <div className={s.properties}>
                <div className={s.row}>
                  <strong>
                    {plate
                      ? t('孔位属性', 'Well properties')
                      : d.gel
                        ? t('条带属性', 'Band properties')
                        : t('对象属性', 'Properties')}
                  </strong>
                  <small>
                    {selection.length === 1 && i !== undefined
                      ? cellName(d, i)
                      : selection.length
                        ? t('已选 ', 'Selected ') + selection.length
                        : t('未选择', 'No selection')}
                  </small>
                </div>
                {d.kind === 'plate' && (
                  <PlateControls
                    select={select}
                    edit={edit}
                    d={d}
                    selection={selection}
                    change={change}
                    zh={zh}
                  />
                )}
                {selection.length > 0 && d.kind === 'flow' && (
                  <>
                    <label>
                      {t('所属分组', 'Group')}
                      <select
                        aria-label={t('所属分组', 'Group')}
                        value={
                          selection.every(
                            (index) => d.marks[index] === chosen && conditions(d, index).length <= 1,
                          )
                            ? chosen
                            : -1
                        }
                        onChange={(e) => {
                          change(assign(d, selection, Number(e.target.value)))
                        }}
                      >
                        <option disabled value={-1}>
                          {t('多个分组', 'Mixed')}
                        </option>
                        <option value={0}>{t('无标注', 'Unmarked')}</option>
                        {d.labels.map((v, j) => (
                          <option key={j} value={j + 1}>
                            {String.fromCharCode(65 + j)} · {v.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {chosen > 0 &&
                      selection.every(
                        (index) => d.marks[index] === chosen && conditions(d, index).length === 1,
                      ) && (
                        <Button className={s.propEdit} onClick={() => edit(chosen - 1)}>
                          <span style={{ background: d.labels[chosen - 1]?.color }} />
                          {t('编辑组名与颜色', 'Edit group name and color')}
                        </Button>
                      )}
                  </>
                )}
                {i !== undefined && selection.length === 1 && d.kind === 'flow' && (
                  <>
                    {(['colNames', 'rowNames'] as const).map((key) => {
                      const col = key === 'colNames',
                        idx = col ? i % d.cols : Math.floor(i / d.cols)

                      return (
                        <label key={key}>
                          {col ? t('列名称', 'Column') : t('行名称', 'Row')}
                          <Input
                            maxLength={22}
                            value={d[key][idx]}
                            onChange={(e) =>
                              change({ [key]: d[key].map((v, j) => (idx === j ? e.target.value : v)) })
                            }
                          />
                        </label>
                      )
                    })}
                  </>
                )}
              </div>
              {d.gel ? (
                <GelControls
                  d={d}
                  zh={zh}
                  selection={selection}
                  select={select}
                  change={change}
                  edit={openSettings}
                />
              ) : (
                groups
              )}
              <label>
                {t('备注', 'Notes')}
                <textarea
                  data-design-text=""
                  rows={4}
                  placeholder={t('记录说明…', 'Add notes…')}
                  value={d.notes}
                  onChange={(e) => change({ notes: e.target.value })}
                />
              </label>
            </aside>
          </div>
        )}
        {settings && (
          <Dialog
            zh={zh}
            title={
              plate ? t('孔板参数', 'Plate settings') : gelTitle(d.gel!.family, zh) + t('参数', ' settings')
            }
            close={() => showSettings(false)}
          >
            {plate ? (
              <PlateSettings d={d} zh={zh} failed={storageFailed} save={saveSettings} />
            ) : (
              <GelSettings d={d} zh={zh} failed={storageFailed} save={saveSettings} focus={gelFocus} />
            )}
          </Dialog>
        )}
        {plate && editing !== undefined && (
          <Dialog
            zh={zh}
            title={group ? t('编辑实验条件', 'Edit condition') : t('添加实验条件', 'Add condition')}
            close={() => edit(undefined)}
          >
            <ConditionEditor
              zh={zh}
              initial={group ?? { name: '', color: nextColor }}
              cancel={() => edit(undefined)}
              remove={
                group && d.labels.length > 1
                  ? () => {
                      change(removeLabel(d, editing))
                      edit(undefined)
                    }
                  : undefined
              }
              save={(label) => {
                const labels = d.labels.slice()
                labels[editing] = label
                change({ labels })
                edit(undefined)
              }}
            />
          </Dialog>
        )}
        {!plate && group && editing !== undefined && (
          <Dialog zh={zh} title={t('编辑分组', 'Edit group')} close={() => edit(undefined)}>
            <Input
              aria-label={t('分组名称', 'Group name')}
              value={group.name}
              maxLength={32}
              onChange={(e) => patchGroup({ name: e.target.value })}
            />
            <div className={s.inline}>
              {colors.map((color) => (
                <Button
                  aria-label={color}
                  key={color}
                  size="sm"
                  className={s.swatch}
                  style={{ background: color }}
                  onClick={() => patchGroup({ color })}
                >
                  {group.color === color ? '✓' : ''}
                </Button>
              ))}
            </div>
            <div className={s.row}>
              <Button
                className={s.danger}
                disabled={d.labels.length === 1}
                onClick={() => {
                  change(removeLabel(d, editing))
                  edit(undefined)
                }}
              >
                {t('移除分组及标注', 'Remove group and marks')}
              </Button>
              <Button variant="primary" onClick={() => edit(undefined)}>
                {t('完成', 'Done')}
              </Button>
            </div>
          </Dialog>
        )}
      </div>
    </>
  )
}
