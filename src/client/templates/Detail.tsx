import { CodeField } from '../CodeField.tsx'
import { codeError, designTitle } from '../../data/designCode.ts'
import { useState, useLayoutEffect, useRef, useMemo, type ReactNode } from 'react'
import { Button, Input, Dialog, Segments } from '../design/Controls.tsx'
import { colorInk, concentration, load } from '../design/model.ts'
import { referenceDesign, resolveDesigns } from './designLink.ts'
import { designSummary, exportSvg } from '../design/Board.tsx'
import {
  refLabel,
  urlOK,
  type Body,
  type Hit,
  type Drawing,
} from '../../data/protocol/model.ts'
import { template, artUrl, type Personal } from './library.ts'
import { markdownPreview, jsonPreview, sectionNames } from '../../data/protocol/preview.ts'
import { MarkdownText, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import page from '../page.module.css'
import s from './templates.module.css'

export function DesignFigures({ figures, zh }: { figures: Drawing[]; zh: boolean }) {
  return <>{figures.map(d => (
    <figure key={d.id} className={s.plot}>
      <DrawingPreview drawing={d} zh={zh}/>
    </figure>
  ))}</>
}

function DrawingPreview({ drawing, zh }: { drawing: Drawing; zh: boolean }) {
  const [url, set] = useState('')
  const [batch, choose] = useState('')
  const [offset, move] = useState(0)
  const { model, mapping, image } = drawing
  useLayoutEffect(() => {
    if (!model || model.kind === 'doc') return
    const src = URL.createObjectURL(exportSvg(model, zh, 'preview'))
    set(src)
    return () => URL.revokeObjectURL(src)
  }, [model, zh])
  if (model?.kind === 'doc') return <p>{model.notes}</p>
  if (!mapping) {
    const summary = model && designSummary(model, zh)
    return (
      <>
        <img alt={drawing.label} src={image || url || undefined} />
        {!!model?.labels.length && (
          <div className={s.legend}>
            {model.labels.map((group, i) => (
              <span key={i}>
                <i style={{ backgroundColor: group.color, color: colorInk(group.color) }}>
                  {model.kind === 'plate' && !model.wellLabelMode && String.fromCharCode(65 + i)}
                </i>
                {[group.name, concentration(group)].filter(Boolean).join(' · ')}
              </span>
            ))}
          </div>
        )}
        {summary && <div className={s.figureNote}>{summary}</div>}
      </>
    )
  }
  const batches = mapping.nodes.filter((n) => n.kind === 0)
  const active = batches.find((n) => n.id === batch) ?? batches[0]!
  const samples = mapping.nodes.filter((n) => n.parent === active.id && n.kind === 1)
  const groups = new Map(mapping.groups.map((g) => [g.id, g]))
  return (
    <div>
      <div className={s.bar}>
        <select
          aria-label={zh ? '批次' : 'Batch'}
          value={active.id}
          onChange={(e) => {
            choose(e.target.value)
            move(0)
          }}
        >
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name || b.code}
            </option>
          ))}
        </select>
        {samples.length > 100 && (
          <>
            <Button disabled={!offset} onClick={() => move(offset - 100)}>
              ‹
            </Button>
            {offset / 100 + 1} / {Math.ceil(samples.length / 100)}
            <Button disabled={offset + 100 >= samples.length} onClick={() => move(offset + 100)}>
              ›
            </Button>
          </>
        )}
      </div>
      <div className={s.matrix}>
        {samples.slice(offset, offset + 100).map((n) => (
          <span key={n.id} title={n.name}>
            <i style={{ backgroundColor: groups.get(n.group || active.group)?.color }} />
            {n.code}
          </span>
        ))}
      </div>
      <div className={s.legend}>
        {mapping.groups.map((g) => (
          <span key={g.id}>
            <i style={{ backgroundColor: g.color }} />
            {g.name}
          </span>
        ))}
      </div>
    </div>
  )
}

type Props = {
  codes: { id: string; code: string }[]
  generate: (avoid: string) => string
  active: boolean
  zh: boolean
  body: Body
  doc?: Personal
  hit?: Hit
  edit: boolean
  busy: boolean
  favorite: ReactNode
  back: () => void
  copy: (b: Body) => void
  save: (b: Body) => void
  archive: () => void
  remove: (doc: Personal) => void
  editMode: (mode: boolean) => void
}
export function Detail({
  codes,
  generate,
  active,
  zh,
  body,
  doc,
  hit,
  edit,
  busy,
  favorite,
  back,
  copy,
  save,
  archive,
  remove,
  editMode,
}: Props) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [draft, write] = useState(body)
  const [source, pick] = useState(hit?.source)

  const [format, view] = useState('body')
  const [menuOpen, toggleMenu] = useState(false)
  const [deleting, askDelete] = useState(false)
  const [discard, confirm] = useState(false)
  const anchors = useRef<(HTMLElement | null)[]>([])
  const [library, refresh] = useState<ReturnType<typeof load>>()
  useLayoutEffect(() => {
    if (active) refresh(load(zh))
  }, [active, zh])
  const designs = useMemo(() => (!library || library?.error ? [] : library.items), [library])
  const b = useMemo(
    () => (edit ? draft : hit ? template({ ...hit, source }, designs) : body),
    [edit, draft, hit, source, body, designs],
  )
  const { figures, status } = useMemo(() => resolveDesigns(b, designs, zh), [b, designs, zh])
  const version = doc ? 'r' + doc.revision : hit ? 'v1.0' : 'draft'
  const names = sectionNames(zh)
  function startEdit() {
    view('body')
    write(body)
    editMode(true)
  }
  function cancel() {
    if (edit && draft !== body) confirm(true)
    else close()
  }
  function close() {
    view('body')
    if (edit && doc) {
      write(body)
      editMode(false)
    } else back()
  }
  function patch(changes: Partial<Body>) {
    write({ ...draft, ...changes })
  }
  const refs = (
    <div className={s.refs}>
      {(hit?.method.refs ?? b.refs).map((r) => (
        <div key={r.id}>
          {hit && hit.method.refs.length > 1 ? (
            <button className={s.source} aria-pressed={source?.id === r.id} onClick={() => pick(r)}>
              {r.title}
            </button>
          ) : (
            <strong>{r.title}</strong>
          )}
          <small>{refLabel(r)}</small>
          {r.url && urlOK(r.url) && (
            <a target="_blank" rel="noopener noreferrer" href={r.url}>
              {t('查看来源', 'Source')} ↗
            </a>
          )}
        </div>
      ))}
    </div>
  )
  function jsonContent() {
    const { before, lines, after } = jsonPreview(b, version)
    return (
      <pre className={s.json}>
        {before}
        {lines.map((line, i) => (
          <span
            key={i}
            ref={(el) => {
              anchors.current[i] = el
            }}
          >
            {line}
          </span>
        ))}
        {after}
      </pre>
    )
  }
  function designFigures() {
    const id = b.designRef?.designId
    function choose(value: string) {
      if (value) patch({ designRef: referenceDesign(value, designs, b.designRef) })
      else patch({ designRef: undefined })
    }
    return (
      <>
        {edit && format === 'body' && (
          <div className={s.bar}>
            <label className={s.designPicker}>
              {t('关联设计', 'Linked design')}
              <select
                value={id ?? ''}
                disabled={busy || library?.error}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">{t('默认示例', 'Default example')}</option>
                {status === 'missing' && (
                  <option disabled value={id}>
                    {b.designRef?.snapshot
                      ? designTitle(b.designRef.snapshot)
                      : t('关联设计不可用', 'Design unavailable')}
                  </option>
                )}
                {designs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {designTitle(d)}
                  </option>
                ))}
              </select>
            </label>
            {status === 'changed' && id && (
              <Button disabled={busy} onClick={() => choose(id)}>
                {t('更新快照', 'Update snapshot')}
              </Button>
            )}
          </div>
        )}
        {library?.error && (id || edit) && (
          <small role="alert">{t('无法读取设计库', 'Design library unavailable')}</small>
        )}
        {!library?.error && status === 'missing' && (
          <small role="status">
            {figures.length
              ? t('原设计已不存在，展示已保存的快照。', 'Design missing. Showing saved snapshot.')
              : t('未找到关联设计', 'Linked design not found')}
          </small>
        )}
        {status === 'changed' && (
          <small role="status">
            {t(
              '设计库中有更新，当前显示已保存的快照。',
              'A newer design is available. Showing saved snapshot.',
            )}
          </small>
        )}
        <DesignFigures figures={figures} zh={zh}/>
      </>
    )
  }
  function content() {
    return names.map((name, i) => (
      <section
        key={i}
        ref={(el) => {
          anchors.current[i] = el
        }}
      >
        <h3>
          {String(i).padStart(2, '0')}　{name}
        </h3>
        {edit ? (
          <textarea
            disabled={busy}
            aria-label={name}
            value={b.sections[i]}
            onChange={(e) =>
              patch({ sections: b.sections.map((v, j) => (j === i ? e.target.value : v)) })
            }
          />
        ) : i === 8 && figures.length && !b.sections[i]?.trim() ? null : (
          <p>{b.sections[i] || '—'}</p>
        )}
        {i === 8 && designFigures()}
        {b.blocks
          .filter((k) => k.section === i)
          .map((k) => (
            <div key={k.id}>
              <strong>{k.caption}</strong>
              {k.kind === 'image' ? (
                <img src={k.data} alt={k.caption} />
              ) : k.kind === 'text' ? (
                <p>{k.data}</p>
              ) : (
                <div className={s.table}>
                  <table>
                    <tbody>
                      {k.table?.map((row, y) => (
                        <tr key={y}>
                          {row.map((v, x) => (
                            <td key={x}>
                              {edit ? (
                                <Input
                                  disabled={busy}
                                  value={v}
                                  aria-label={k.caption + ' ' + (y + 1) + ',' + (x + 1)}
                                  onChange={(e) => {
                                    const table = k.table!.map((r) => r.slice())
                                    table[y]![x] = e.target.value
                                    patch({
                                      blocks: b.blocks.map((item) =>
                                        item === k ? { ...k, table } : item,
                                      ),
                                    })
                                  }}
                                />
                              ) : (
                                v
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
      </section>
    ))
  }
  const error = edit ? codeError(b.code ?? '', codes, doc?.id) : null
  const title = (
    <div className={s.titleRow}>
      <h1>
        {b.title.trim() || t('未命名模板', 'Untitled template')}
        <span className={s.code}> · {b.code}</span>
      </h1>
      {favorite}
    </div>
  )
  function editActions(label: string) {
    return (
      <div className={s.bar}>
        <Button variant="outline" disabled={busy} onClick={cancel}>
          {t('取消', 'Cancel')}
        </Button>
        <Button variant="primary" disabled={busy || !!error || !b.title.trim()} onClick={() => save(b)}>
          {label}
        </Button>
      </div>
    )
  }
  return (
    <>
      <div className={page.header}>
        <Button disabled={busy} onClick={cancel}>
          ‹ {edit ? t('返回', 'Back') : t('返回模板库', 'Templates')}
        </Button>
        <div className={s.bar}>
          {edit ? (
            editActions(t('保存模板', 'Save template'))
          ) : (
            <>
              {doc && (
                <div className={s.split}>
                  <Button disabled={busy} onClick={doc.archived ? archive : startEdit}>
                    {doc.archived ? t('恢复', 'Restore') : t('编辑', 'Edit')}
                  </Button>
                  <Menu
                    listClassName={s.actionsMenu}
                    compact
                    portal
                    align="end"
                    open={menuOpen}
                    onClose={() => toggleMenu(false)}
                    items={[
                      ...(doc.archived ? [] : [{ id: 'archive', label: t('归档', 'Archive') }]),
                      { id: 'delete', label: t('删除', 'Delete'), danger: true },
                    ]}
                    onSelect={(action) => {
                      toggleMenu(false)
                      if (action === 'archive') archive()
                      if (action === 'delete') askDelete(true)
                    }}
                    anchor={
                      <Button
                        disabled={busy}
                        aria-label={t('更多模板操作', 'More template actions')}
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        onClick={() => toggleMenu(!menuOpen)}
                      >
                        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                          <path
                            d="m4 6 4 4 4-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </Button>
                    }
                  />
                </div>
              )}
              <Button variant="primary" disabled={busy} onClick={() => copy(b)}>
                {t('复制为个人模板', 'Copy to personal')}
              </Button>
            </>
          )}
        </div>
      </div>
      <div className={s.detail}>
        <nav>
          {names.map((n, i) => (
            <button key={i} onClick={() => anchors.current[i]?.scrollIntoView({ block: 'start' })}>
              {String(i).padStart(2, '0')}　{n}
            </button>
          ))}
        </nav>
        <article>
          <header className={s.docHeader}>
            <div className={s.previewSwitch}>
              <Segments
                label={t('内容预览', 'Content preview')}
                value={format}
                onChange={view}
                options={[
                  { value: 'body', label: t('正文', 'Content') },
                  { value: 'json', label: 'JSON' },
                  { value: 'md', label: 'Markdown' },
                ]}
              />
            </div>
            {edit ? (
              <fieldset className={s.fields} disabled={busy}>
                <div className={s.titleRow}>
                  <label>
                    <span>{t('模板名称', 'Template name')}</span>
                    <Input
                      maxLength={300}
                      value={b.title}
                      onChange={(e) => patch({ title: e.target.value })}
                    />
                  </label>
                  {favorite}
                </div>
                <CodeField
                  zh={zh}
                  label={t('模板编号', 'Template code')}
                  code={b.code ?? ''}
                  error={error}
                  change={(code) => patch({ code })}
                  generate={() => patch({ code: generate(b.code ?? '') })}
                />
                <label>
                  {t('领域', 'Domain')}
                  <Input value={b.domain} onChange={(e) => patch({ domain: e.target.value })} />
                </label>
                <label>
                  {t('方法', 'Method')}
                  <Input value={b.method} onChange={(e) => patch({ method: e.target.value })} />
                </label>
              </fieldset>
            ) : (
              <>
                {title}
                <small>{[b.domain, b.method, b.project, version].filter(Boolean).join(' · ')}</small>
              </>
            )}
          </header>
          <div className={s.content}>
            {format === 'json' ? (
              jsonContent()
            ) : format === 'md' ? (
              <div className={s.reading}>
                <div className={s.summary}>
                  <span>
                    {names.length} {t('个章节', 'sections')}
                  </span>
                  <span>
                    {figures.length} {t('项设计', 'designs')}
                  </span>
                  <span>
                    {b.refs.length} {t('份参考资料', 'references')}
                  </span>
                </div>
                {markdownPreview(b, names, zh, hit ? { ...hit, source } : undefined).map((text, i) => (
                  <div
                    key={i}
                    ref={(el) => {
                      anchors.current[i] = el
                    }}
                  >
                    <MarkdownText
                      text={text}
                      labels={{
                        code: { copyLabel: t('复制', 'Copy'), copiedLabel: t('已复制', 'Copied') },
                        footnotes: t('脚注', 'Footnotes'),
                      }}
                    />
                    {i === 8 && designFigures()}
                  </div>
                ))}
              </div>
            ) : (
              content()
            )}
          </div>
          {edit && editActions(t('保存更改', 'Save changes'))}
        </article>
        <aside>
          <img
            src={b.cover || artUrl(b.art)}
            alt=""
            onError={(e) => {
              const img = e.currentTarget
              if (!img.src.endsWith('=neutral')) img.src = artUrl('neutral')
            }}
          />
          <h3>{t('参考资料', 'References')}</h3>
          {hit && hit.method.refs.length > 1 && (
            <small>{t('选择来源以更新预览', 'Select a source to update the preview')}</small>
          )}
          {refs}
        </aside>
      </div>
      {deleting && doc && (
        <Dialog
          title={t('删除个人模板？', 'Delete personal template?')}
          zh={zh}
          close={() => askDelete(false)}
        >
          <p>
            {t(
              '将永久删除「' + body.title + '」，此操作无法撤销。',
              'Permanently delete “' + body.title + '”? This cannot be undone.',
            )}
          </p>
          <div className={s.bar}>
            <Button disabled={busy} onClick={() => askDelete(false)}>
              {t('取消', 'Cancel')}
            </Button>
            <Button
              disabled={busy}
              className={s.error}
              onClick={() => {
                askDelete(false)
                remove(doc)
              }}
            >
              {t('确认删除', 'Confirm deletion')}
            </Button>
          </div>
        </Dialog>
      )}
      {discard && (
        <Dialog
          title={t('放弃未保存的修改？', 'Discard unsaved changes?')}
          zh={zh}
          close={() => confirm(false)}
        >
          <Button onClick={() => confirm(false)}>{t('继续编辑', 'Keep editing')}</Button>
          <Button
            onClick={() => {
              confirm(false)
              close()
            }}
          >
            {t('放弃修改', 'Discard')}
          </Button>
        </Dialog>
      )}
    </>
  )
}
