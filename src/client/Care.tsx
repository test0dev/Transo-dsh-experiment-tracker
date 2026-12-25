import { buildSearch } from '../data/search.ts'
import { careMode, stores } from '../data/storage.ts'
import type { Project } from './demo.ts'
import { ResponsibleField, ProjectField } from './LabReferenceFields.tsx'
import { useRackDrag } from './useRackDrag.ts'
import { careExamples, exampleKey, initialExampleMode } from './careExamples.ts'
import { useState, useEffect } from 'react'
import { Button, Dialog, Input, Segments } from './design/Controls.tsx'
import {
  careKey,
  locationOf,
  moveRecord,
  nextRackCode,
  parseRegistry,
  saveEntry,
  saveRack,
  slots,
  type Entry,
  type Kind,
  type Rack,
  type Registry,
} from './careModel.ts'
import page from './page.module.css'
import s from './care.module.css'

type Tab = Kind | 'space'

function load(key: string) {
  try {
    const store = key === exampleKey ? stores.examples : stores.care
    let raw = store.raw()
    if (key === exampleKey && raw === null) {
      raw = store.write(careExamples(), null)
    }
    return { raw, db: parseRegistry(raw) }
  } catch {
    return null
  }
}

export function Care({ zh, projects, destination }: { destination?: import('../data/database.ts').SearchHit; zh: boolean; projects: Project[] }) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [examples, showExamples] = useState(() => {
    if (destination) return false
    try {
      return initialExampleMode({getItem:key=>key===careKey?stores.care.raw():careMode.read()})
    } catch {
      return false
    }
  })
  const key = examples ? exampleKey : careKey
  const [snapshot, setSnapshot] = useState(() => load(key))
  const record = snapshot?.db.records.find(r => r.id === destination?.id)
  const [tab, select] = useState<Tab>(destination?.entity === 'rack' ? 'space' : record?.kind ?? 'animal')
  const [query, search] = useState(record?.code ?? '')
  const [rackFilter, filterRacks] = useState<Kind | 'all'>('all')
  const [filter, setFilter] = useState(examples || record ? 'all' : 'active')
  const [entry, edit] = useState<Entry>()
  const [rack, configure] = useState<Rack>()
  const { dragging, target, start, move, drop, endDrag, suppressClick } = useRackDrag()
  const [error, warn] = useState('')
  const errors: Record<string, string> = {
    required: t('请填写编号和名称', 'Enter a code and name'),
    code: t('此编号已使用，请检查在册和已归档记录', 'Code already in use, including archived records'),
    position: t('请选择有效的空位', 'Select an available position'),
    occupied: t('该位置已占用，请先调整档案位置', 'Position in use. Move the record first.'),
    size: t('行列数均需为 1 至 24 的整数', 'Use whole numbers from 1 to 24'),
    rackCode: t('架位编号已使用，请更换编号', 'Rack code already in use'),
    name: t('请填写不重复的架名', 'Enter a unique rack name'),
    conflict: t(
      '数据已在其他窗口更新，请关闭后重新编辑',
      'Data changed elsewhere. Close and reopen the record.',
    ),
  }
  function close() {
    edit(undefined)
    configure(undefined)
    warn('')
    setSnapshot(load(key))
  }
  useEffect(() => {
    function sync(e: StorageEvent) {
      if ((e.key === key || e.key === null) && !entry && !rack) setSnapshot(load(key))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [entry, rack, key])
  const source = (
    <Segments<'local' | 'examples'>
      label={t('档案来源', 'Record source')}
      value={examples ? 'examples' : 'local'}
      options={[
        { value: 'local', label: t('我的档案', 'My records') },
        { value: 'examples', label: t('示例数据', 'Example data') },
      ]}
      onChange={(value) => {
        const demo = value === 'examples'
        endDrag()
        warn('')
        try {
          careMode.write(value)
        } catch {
          /* Use session state when storage is unavailable. */
        }
        showExamples(demo)
        setSnapshot(load(demo ? exampleKey : careKey))
        search('')
        filterRacks('all')
        setFilter(demo ? 'all' : 'active')
      }}
    />
  )
  if (!snapshot)
    return (
      <>
        {source}
        <p role="alert">{t('无法读取本机档案，已停止写入', 'Local records unavailable. Writes blocked.')}</p>
      </>
    )
  const { db, raw } = snapshot
  const visibleRacks = db.racks.filter((r) => rackFilter === 'all' || r.kind === rackFilter)
  async function commit(change: (db: Registry) => Registry) {
    try {
      if (examples) stores.examples.write(change(db), raw)
      else await stores.care.save(change(db), raw)
      if (rack && rackFilter !== 'all') filterRacks(rack.kind)
      close()
    } catch (e) {
      warn((e instanceof Error && errors[e.message]) || t('本机保存失败', 'Could not save locally'))
    }
  }
  const kinds = [
    { value: 'animal', label: t('动物管理', 'Animals') },
    { value: 'cell', label: t('细胞管理', 'Cells') },
  ] as const
  const kindName = (k: Kind) => (k === 'animal' ? t('动物', 'Animal') : t('细胞', 'Cell'))
  const add = (kind: Kind, rack = '', slot = '') =>
    edit({
      kind,
      id: crypto.randomUUID(),
      code: '',
      name: '',
      note: '',
      responsible: '',
      archived: false,
      rack,
      slot,
    })
  const existing = db.records.find((i) => i.id === entry?.id)
  const currentRack = db.racks.find((r) => r.id === entry?.rack)
  const occupied = new Map(db.records.filter((i) => i.rack).map((i) => [i.rack + '/' + i.slot, i]))
  const names = new Map(projects.map((p) => [p.id, p.name]))
  const rackCodes = new Map(db.racks.map((r) => [r.id, r.code]))
  const matching = query.trim() ? buildSearch(db.records.map(i=>({
    id:i.id,title:i.name,code:i.code,i,text:[
        i.code,
        i.name,
        i.responsible,
        i.project ?? '',
        names.get(i.project ?? '') ?? '',
        rackCodes.get(i.rack) ?? '',
        locationOf(db, i),
        i.note,
    ].join(' ')
  })))(query).map(hit=>hit.i) : db.records
  const list = matching.filter(i=>i.kind===tab && (filter==='all' ||
    (filter==='unassigned' ? !i.archived&&!i.rack : i.archived===(filter==='archived'))))
  const actions = {
    create: t('登记', 'Registered'),
    move: t('位置变更', 'Moved'),
    archive: t('归档', 'Archived'),
    restore: t('恢复', 'Restored'),
    edit: t('更新', 'Updated'),
  }
  const newRack = t('新建架位图', 'New rack')
  const register = tab === 'animal' ? t('登记动物', 'Register animal') : t('登记细胞', 'Register cells')
  const unassigned = t('未分配', 'Unassigned')
  const footer = (save: () => void) => (
    <>
      {error && <small role="alert">{error}</small>}
      <div className={page.actions}>
        <Button onClick={close}>{t('取消', 'Cancel')}</Button>
        <Button variant="primary" onClick={save}>
          {t('保存', 'Save')}
        </Button>
      </div>
    </>
  )
  return (
    <>
      <header className={page.header}>
        <Segments<Tab>
          label={t('饲养与培养', 'Animal & cell care')}
          value={tab}
          options={[...kinds, { value: 'space', label: t('空间管理', 'Spaces') }]}
          onChange={(v) => {
            warn('')
            select(v)
            search('')
            setFilter(examples ? 'all' : 'active')
          }}
        />
        <div className={page.actions}>
          {source}
          <Button
            variant="primary"
            onClick={() =>
              tab === 'space'
                ? configure({
                    id: crypto.randomUUID(),
                    name: '',
                    kind: rackFilter === 'cell' ? 'cell' : 'animal',
                    rows: 4,
                    columns: 6,
                  })
                : add(tab)
            }
          >
            ＋ {tab === 'space' ? newRack : register}
          </Button>
        </div>
      </header>
      {tab === 'space' ? (
        <>
          <div className={s.filters}>
            <Segments<Kind | 'all'>
              label={t('架位类别', 'Rack category')}
              value={rackFilter}
              onChange={filterRacks}
              options={[
                { value: 'all', label: t('全部', 'All') },
                { value: 'animal', label: t('动物', 'Animals') },
                { value: 'cell', label: t('细胞', 'Cells') },
              ]}
            />
            {occupied.size > 0 && (
              <small>
                {t(
                  '拖动档案至同类空位，可跨架移动',
                  'Drag to an empty position on any rack of the same type',
                )}
              </small>
            )}
            <small>{t(`共 ${visibleRacks.length} 张架位图`, `${visibleRacks.length} racks`)}</small>
          </div>
          {error && !entry && !rack && (
            <div role="alert">
              {error}{' '}
              <Button size="sm" onClick={close}>
                {t('刷新', 'Refresh')}
              </Button>
            </div>
          )}
          {!visibleRacks.length && (
            <div className={s.empty}>
              <strong>
                {db.racks.length
                  ? t('该类别暂无架位图', 'No racks in this category')
                  : t('还没有架位图', 'No racks yet')}
              </strong>
              <small>
                {t(
                  '新建架位图后，点击空位即可登记档案。',
                  'Create a rack, then select a free position to register a record.',
                )}
              </small>
            </div>
          )}
          {visibleRacks.map((r) => {
            const cells = slots(r)
            const count = cells.filter((pos) => occupied.has(r.id + '/' + pos)).length
            return (
              <section key={r.id} className={s.rack}>
                <div className={page.header}>
                  <div>
                    <strong>
                      {r.code} · {r.name}
                    </strong>
                    <small>
                      {kindName(r.kind)} · {t('已占用', 'Occupied')} {count} / {cells.length}
                    </small>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => configure(r)}>
                    {t('编辑', 'Edit')}
                  </Button>
                </div>
                <div className={s.scroll}>
                  <div
                    className={s.grid}
                    style={{ gridTemplateColumns: 'repeat(' + r.columns + ', minmax(126px,1fr))' }}
                  >
                    {cells.map((pos) => {
                      const record = occupied.get(r.id + '/' + pos)
                      const position = r.id + '/' + pos
                      const canDrop = !!dragging && !record && dragging.kind === r.kind
                      const title = record ? record.code + ' · ' + record.name : t('空位', 'Free')
                      return (
                        <button
                          key={pos}
                          title={title}
                          aria-label={pos + ' ' + title}
                          data-used={!!record}
                          data-rack={r.id}
                          data-kind={r.kind}
                          data-slot={pos}
                          data-drag={
                            dragging
                              ? record?.id === dragging.id
                                ? 'source'
                                : canDrop
                                  ? target === position
                                    ? 'target'
                                    : 'available'
                                  : 'blocked'
                              : undefined
                          }
                          onPointerDown={(e) => start(e, record)}
                          onPointerMove={move}
                          onLostPointerCapture={endDrag}
                          onPointerCancel={endDrag}
                          onPointerUp={(e) =>
                            drop(e, (item, id, slot) => commit((data) => moveRecord(data, item, id, slot)))
                          }
                          onClick={(e) => {
                            if (e.detail && suppressClick.current) return
                            warn('')
                            record ? edit(record) : add(r.kind, r.id, pos)
                          }}
                        >
                          <small className={s.position}>
                            <span>{pos}</span>
                            {record && <span>{record.code}</span>}
                          </small>
                          <strong>{record?.name ?? '＋'}</strong>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>
            )
          })}
        </>
      ) : (
        <>
          <div className={page.toolbar}>
            <div className={page.actions}>
              <select
                aria-label={t('档案状态', 'Record status')}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="active">{t('在册', 'Active')}</option>
                <option value="unassigned">{unassigned}</option>
                <option value="archived">{t('已归档', 'Archived')}</option>
                <option value="all">{t('全部', 'All')}</option>
              </select>
              <small>
                {list.length} {t('条档案', 'records')}
              </small>
            </div>
            <Input
              type="search"
              aria-label={t('搜索档案', 'Search records')}
              placeholder={t('搜索编号、名称、负责人、项目或位置', 'Code, name, owner, project or location')}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          {query.trim() || filter !== 'active' || db.records.some(item => item.kind === tab) ? (
            <div>
              <div className={s.row}>
                <span>{t('编号 / 名称', 'Code / Name')}</span>
                <span>{t('负责人 / 项目', 'Responsible / Project')}</span>
                <span>{t('位置', 'Position')}</span>
                <span>{t('状态', 'Status')}</span>
              </div>
              {list.map((i) => (
                <button key={i.id} className={s.row} onClick={() => edit(i)}>
                  <span>
                    <strong>{i.name}</strong>
                    <small>{i.code}</small>
                  </span>
                  <span>
                    {i.responsible || '—'}
                    {i.project && <small>{names.get(i.project) ?? i.project}</small>}
                  </span>
                  <span>{i.archived ? '—' : locationOf(db, i) || unassigned}</span>
                  <span data-active={!i.archived}>
                    {i.archived ? t('已归档', 'Archived') : t('在册', 'Active')}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className={s.empty}>
              <strong>{t('暂无' + kindName(tab) + '档案', 'No records yet')}</strong>
              <small>
                {t(
                  '可先登记档案，稍后在空间管理中建立架位图。',
                  'Register now and set up a rack later in Spaces.',
                )}
              </small>
            </div>
          )}
        </>
      )}
      {rack && (
        <Dialog
          zh={zh}
          title={db.racks.some((r) => r.id === rack.id) ? t('编辑架位图', 'Edit rack') : newRack}
          close={close}
        >
          <div className={page.fields}>
            <label>
              {t('架位编号', 'Rack code')}
              <Input
                value={rack.code ?? ''}
                maxLength={32}
                placeholder={nextRackCode(db.racks, rack.kind)}
                onChange={(e) => configure({ ...rack, code: e.target.value })}
              />
            </label>
            <label>
              {t('架名', 'Rack name')}
              <Input
                autoFocus
                value={rack.name}
                onChange={(e) => configure({ ...rack, name: e.target.value })}
              />
            </label>
          </div>
          <Segments<Kind>
            label={t('类别', 'Type')}
            value={rack.kind}
            options={[...kinds]}
            onChange={(kind) => configure({ ...rack, kind })}
          />
          <div className={page.fields}>
            {(['rows', 'columns'] as const).map((k) => (
              <label key={k}>
                {k === 'rows' ? t('行数', 'Rows') : t('列数', 'Columns')}
                <Input
                  type="number"
                  min={1}
                  max={24}
                  value={rack[k] || ''}
                  onChange={(e) => configure({ ...rack, [k]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
          {footer(() => commit((data) => saveRack(data, rack)))}
        </Dialog>
      )}
      {entry && (
        <Dialog
          zh={zh}
          title={t(kindName(entry.kind) + '档案', kindName(entry.kind) + ' record')}
          close={close}
        >
          <div className={page.fields}>
            {(['code', 'name'] as const).map((k) => (
              <label key={k}>
                {k === 'code' ? t('编号', 'Code') : t('名称', 'Name')}
                <Input
                  autoFocus={k === 'code'}
                  value={entry[k]}
                  onChange={(e) => edit({ ...entry, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <div className={page.fields}>
            <ResponsibleField
              zh={zh}
              value={entry.responsible}
              onChange={(responsible) => edit({ ...entry, responsible })}
            />
            <ProjectField
              zh={zh}
              projects={projects}
              value={entry.project}
              onChange={(project) => edit({ ...entry, project })}
            />
          </div>
          {!entry.archived && (
            <div className={page.fields}>
              <label>
                {t('所在架', 'Rack')}
                <select
                  value={entry.rack}
                  onChange={(e) => edit({ ...entry, rack: e.target.value, slot: '' })}
                >
                  <option value="">{unassigned}</option>
                  {db.racks
                    .filter((r) => r.kind === entry.kind)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} · {r.name}
                      </option>
                    ))}
                </select>
              </label>
              {currentRack && (
                <label>
                  {t('位置', 'Position')}
                  <select value={entry.slot} onChange={(e) => edit({ ...entry, slot: e.target.value })}>
                    <option value="">{t('请选择', 'Choose')}</option>
                    {slots(currentRack).map((pos) => {
                      const taken = occupied.get(currentRack.id + '/' + pos)
                      return (
                        <option key={pos} disabled={!!taken && taken.id !== entry.id} value={pos}>
                          {pos} {taken && taken.id !== entry.id ? t('已占用', 'Occupied') : ''}
                        </option>
                      )
                    })}
                  </select>
                </label>
              )}
            </div>
          )}
          <label>
            {t('备注', 'Notes')}
            <textarea
              rows={2}
              value={entry.note}
              onChange={(e) => edit({ ...entry, note: e.target.value })}
            />
          </label>
          {existing && (
            <>
              <div className={page.picks}>
                <label>
                  <Input
                    type="checkbox"
                    checked={entry.archived}
                    onChange={(e) => edit({ ...entry, archived: e.target.checked })}
                  />
                  {t('归档并释放位置', 'Archive and release position')}
                </label>
              </div>
              <details>
                <summary>
                  {t('变更记录', 'History')} · {existing.history.length}
                </summary>
                {existing.history.map((event, i) => (
                  <small key={i}>
                    {new Date(event.time).toLocaleString(zh ? 'zh-CN' : 'en-US')} · {actions[event.action]}{' '}
                    {event.location}
                  </small>
                ))}
              </details>
            </>
          )}
          {footer(() => commit((data) => saveEntry(data, entry)))}
        </Dialog>
      )}
    </>
  )
}
