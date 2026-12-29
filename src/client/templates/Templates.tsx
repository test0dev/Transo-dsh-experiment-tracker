import { protocolCodeAllocator } from '../../data/designCode.ts'
import { useEffect, useState } from 'react'
import { ModulePage } from '../ModulePage.tsx'
import { Tabs } from '../Tabs.tsx'
import { Button, Dialog, Input, Segments, usePreviewSize } from '../design/Controls.tsx'
import { GelLibrary } from '../design/GelLibrary.tsx'
import { domains, emptyBody, type Body, type Hit } from '../../data/protocol/model.ts'
import {
  template,
  artUrl,
  entries,
  request,
  type Library,
  type Entry,
  type Personal,
} from './library.ts'
import { Detail } from './Detail.tsx'
import page from '../page.module.css'
import design from '../design/design.module.css'
import s from './templates.module.css'

type Selection = {
  previous?: Selection
  id: string
  body: Body
  hit?: Hit
  doc?: Personal
  edit: boolean
}
export function Templates({ zh, hidden, destination }: { destination?: import('../../data/database.ts').SearchHit; zh: boolean; hidden: boolean }) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [tab, select] = useState(0)
  const [marker, showMarker] = useState<string>()
  const [library, set] = useState<Library>()
  const [error, fail] = useState('')
  const [busy, lock] = useState(false)
  const [retry, reload] = useState(0)
  const [query, search] = useState('')
  const [origin, source] = useState('')
  const [domain, filter] = useState('')
  const [starred, stars] = useState(false)
  const [layout, view] = useState('grid')
  const [selection, open] = useState<Selection>()
  const [branches, choose] = useState<Hit[]>()
  const { previewSize, sizePicker } = usePreviewSize(zh, 'templates')
  const target = hidden ? undefined : destination
  useEffect(() => {
    if (hidden) return
    if (target?.entity === 'marker') {
      select(1)
      showMarker(target.id)
    }
    const ctrl = new AbortController()
    request<Library>(undefined, ctrl.signal)
      .then(library => {
        if (ctrl.signal.aborted) return
        set(library)
        if (target?.entity !== 'protocol') return
        select(0)
        if (selection?.edit) {
          fail('editing')
          return
        }
        const entry = entries(library, { query: '', domain: '', origin: '', starred: false }, zh)
          .find(item => item.id === target.id)
        if (entry) {
          fail('')
          choose(undefined)
          open(undefined)
          showEntry(entry)
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail('load')
      })
    return () => ctrl.abort()
  }, [retry,hidden,target])
  async function run(action: () => Promise<void>) {
    if (busy) return
    lock(true)
    fail('')
    try {
      await action()
    } catch (e) {
      fail(e instanceof Error ? e.message : 'storage')
    } finally {
      lock(false)
    }
  }
  const rows = library ? entries(library, { query: query.trim(), domain, origin, starred }, zh) : []
  function show(hit: Hit) {
    choose(undefined)
    open({ id: hit.project.id, body: template(hit), hit, edit: false })
  }
  function showEntry(entry: Entry) {
    if (entry.doc) open({ id: entry.id, doc: entry.doc, body: entry.doc.body, edit: false })
    else if (entry.hits?.length === 1) show(entry.hits[0]!)
    else choose(entry.hits)
  }
  function favorite(id: string) {
    const active = !!library?.favorites.includes(id)
    return (
      <button
        type="button"
        className={s.star}
        aria-pressed={active}
        aria-label={active ? t('取消收藏', 'Remove favorite') : t('收藏', 'Favorite')}
        disabled={busy}
        onClick={() =>
          run(async () => {
            await request({ op: 'favorite', id, active: !active })
            set(
              (prev) =>
                prev && {
                  ...prev,
                  favorites: active ? prev.favorites.filter((k) => k !== id) : [...prev.favorites, id],
                },
            )
          })
        }
      >
        {active ? '★' : '☆'}
      </button>
    )
  }
  function update(body: Body, doc?: Personal, archive = false) {
    return run(async () => {
      const active = !doc?.archived
      const saved = await request<Pick<Personal, 'id' | 'revision' | 'updated'>>({
        op: archive ? 'archive' : 'save',
        id: doc?.id ?? '',
        revision: doc?.revision,
        active,
        body: archive ? undefined : body,
      })
      const next = { ...saved, body, archived: archive && active }
      set((prev) => prev && { ...prev,
        retired: doc?.body.code && doc.body.code !== body.code ? [...(prev.retired ?? []), doc.body.code] : prev.retired,
        docs: [next, ...prev.docs.filter((d) => d.id !== next.id)] })
      open(archive ? undefined : { id: next.id, doc: next, body, edit: false })
    })
  }
  function remove(doc: Personal) {
    return run(async () => {
      await request({ op: 'delete', id: doc.id, revision: doc.revision })
      set(
        (prev) =>
          prev && {
            ...prev,
            retired: [...(prev.retired ?? []), doc.body.code ?? ''],
            docs: prev.docs.filter((item) => item.id !== doc.id),
            favorites: prev.favorites.filter((id) => id !== doc.id),
          },
      )
      open(undefined)
    })
  }
  const codes = library?.docs.map((d) => ({ id: d.id, code: d.body.code ?? '' })) ?? []
  for (const code of library?.retired ?? []) codes.push({ id: 'retired', code })
  function generate(avoid = '') {
    return protocolCodeAllocator([...codes.map((d) => d.code), avoid])()
  }
  function create(body: Body, previous?: Selection) {
    open({ id: '', previous, body: { ...body, code: generate() }, edit: true })
  }
  const message =
    error === 'editing' ? t('请先保存或取消当前编辑，再打开 SOP 链接。', 'Save or cancel the current edit before opening the SOP link.') :
    error === '422'
      ? t('模板编号已被占用，请更换编号。', 'Template code in use. Choose another code.')
      : error === '409'
        ? t(
            '模板已更改或删除。重新加载前，请先复制需要保留的内容。',
            'Template changed or deleted. Copy any unsaved text before reloading.',
          )
        : error === '413'
          ? t('模板文件过大', 'Template too large')
          : error === '400'
            ? t('模板格式无效，请检查名称和内容。', 'Invalid template. Check the name and content.')
            : t('模板读写失败，请检查本机存储。', 'Could not access local templates.')
  return (
    <ModulePage
      hidden={hidden}
      className={s.root}
      positionKey={tab ? 'gel' : selection ? 'detail:' + selection.id : 'protocols'}
    >
      <h1>{t('模板库', 'Templates')}</h1>
      <Tabs
        id="et-templates"
        labels={[t('实验方案', 'Protocols'), 'Marker / Ladder']}
        value={tab}
        onChange={select}
      >
        <div hidden={tab !== 0}>
          {error && (
            <div role="alert" className={s.error}>
              {message}
              {(!library || error === '409') && (
                <Button
                  onClick={() => {
                    fail('')
                    open(undefined)
                    reload((x) => x + 1)
                  }}
                >
                  {t('重新加载', 'Reload')}
                </Button>
              )}
            </div>
          )}
          {!library ? (
            !error && t('加载中…', 'Loading…')
          ) : selection ? (
            <Detail
              key={selection.id}
              zh={zh}
              {...selection}
              active={!hidden && tab === 0}
              busy={busy}
              favorite={selection.id && favorite(selection.id)}
              back={() => {
                open(selection.previous)
                fail('')
              }}
              editMode={(edit) => {
                fail('')
                open({ ...selection, edit })
              }}
              codes={codes}
              generate={generate}
              copy={(b) =>
                create({ ...b, title: b.title.slice(0, 294) + t(' · 副本', ' · Copy') }, selection)
              }
              save={(b) => update(b, selection.doc)}
              remove={remove}
              archive={() => update(selection.body, selection.doc, true)}
            />
          ) : (
            <>
              <div className={s.bar}>
                <div className={s.search}>
                  <Input
                    type="search"
                    value={query}
                    placeholder={t(
                      '搜索名称、编号、方法、厂商或货号',
                      'Search names, codes, methods, vendors or SKUs',
                    )}
                    onChange={(e) => search(e.target.value)}
                  />
                </div>
                <Button
                  variant={starred ? 'primary' : 'outline'}
                  aria-pressed={starred}
                  onClick={() => stars(!starred)}
                >
                  ☆ {t('我的收藏', 'Favorites')}
                </Button>
                <Segments
                  label={t('视图', 'View')}
                  value={layout}
                  onChange={view}
                  options={[
                    { value: 'grid', label: t('画廊', 'Gallery') },
                    { value: 'list', label: t('列表', 'List') },
                  ]}
                />
                <Button
                  variant="primary"
                  disabled={busy}
                  onClick={() => create(emptyBody('', domains[0], 'neutral'))}
                >
                  {t('＋ 新建模板', '＋ New template')}
                </Button>
              </div>
              <div className={page.toolbar}>
                <div className={s.bar}>
                  <select
                    aria-label={t('模板来源', 'Source')}
                    value={origin}
                    onChange={(e) => source(e.target.value)}
                  >
                    <option value="">{t('全部来源', 'All sources')}</option>
                    <option value="builtin">{t('内置模板', 'Built-in')}</option>
                    <option value="personal">{t('个人模板', 'Personal')}</option>
                    <option value="archive">{t('已归档', 'Archived')}</option>
                  </select>
                  <Segments
                    label={t('领域', 'Domain')}
                    value={domain || 'all'}
                    onChange={(v) => filter(v === 'all' ? '' : v)}
                    options={[
                      { value: 'all', label: t('全部领域', 'All domains') },
                      ...domains.map((d, i) => ({
                        value: d,
                        label: zh
                          ? d
                          : ['Biochemistry', 'Molecular biology', 'Cell biology', 'Immunology'][i]!,
                      })),
                    ]}
                  />
                </div>
                <div className={s.bar}>
                  <small>
                    {rows.length} {t('项模板', 'templates')}
                  </small>
                  {layout === 'grid' && sizePicker}
                </div>
              </div>
              <div className={layout === 'grid' ? s.gallery : s.list} data-size={previewSize}>
                {rows.map((row) => (
                  <article className={s.card} key={row.id}>
                    <button className={s.tile} disabled={busy} onClick={() => showEntry(row)}>
                      <img
                        src={row.cover || artUrl(row.art)}
                        alt=""
                        onError={(e) => {
                          const img = e.currentTarget
                          if (!img.src.endsWith('=neutral')) img.src = artUrl('neutral')
                        }}
                      />
                      <span>
                        <strong title={row.title + ' · ' + row.code}>
                          <span>{row.title}</span>
                          <span className={s.code}> · {row.code}</span>
                        </strong>
                        <small>{row.subtitle}</small>
                      </span>
                    </button>
                    {favorite(row.id)}
                  </article>
                ))}
              </div>
              {!rows.length && (
                <p className={page.empty}>
                  {t('没有匹配的模板', 'No matching templates')}{' '}
                  <Button
                    onClick={() => {
                      source('')
                      search('')
                      filter('')
                      stars(false)
                    }}
                  >
                    {t('清空筛选', 'Clear filters')}
                  </Button>
                </p>
              )}
              {branches && (
                <Dialog zh={zh} title={t('选择方法', 'Choose method')} close={() => choose(undefined)}>
                  {branches.map((h) => (
                    <button className={s.branch} key={h.method.id} onClick={() => show(h)}>
                      <img src={artUrl(h.method.art)} alt="" />
                      <span>
                        {h.method.name} · {h.method.id}
                        <small>{h.method.en}</small>
                      </span>
                    </button>
                  ))}
                </Dialog>
              )}
            </>
          )}
        </div>
        <div className={design.root} hidden={tab !== 1}>
          <GelLibrary zh={zh} selected={marker} onClose={() => showMarker(undefined)} />
        </div>
      </Tabs>
    </ModulePage>
  )
}
