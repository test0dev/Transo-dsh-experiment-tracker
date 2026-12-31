import { recordSummary } from './RecordMarkdown.tsx'
import type { ReactNode } from 'react'
import type { SearchHit } from '../data/database.ts'
import { stores } from '../data/storage.ts'
import { useEffect, useState } from 'react'
import { Button, Dialog, Input, Segments } from './design/Controls.tsx'
import { localTime, offsetDay, readAppointments } from './calendarModel.ts'
import {
  focusWithTimers,
  compareTimers,
  dayBrief,
  durationHint,
  readTodos,
  type Todo,
} from './todayModel.ts'
import { canUseLocal } from '../data/access.ts'
import { localOwner } from './members.ts'
import { TimerForm, TimerLine, useTimers } from './Timers.tsx'
import { clockText } from './timerModel.ts'
import { useLocalDay } from './useLocalDay.ts'
import type { Experiment, Project } from './projectModel.ts'
import page from './page.module.css'
import s from './today.module.css'

export function Today({
  zh,
  projects,
  experiments,
  showDay,
  search,
  destination,
  toolRevision,
}: {
  destination?: SearchHit
  search: ReactNode
  zh: boolean
  projects: Project[]
  experiments: Experiment[]
  toolRevision: number
  showDay: (date: string) => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const today = useLocalDay(),
    tomorrow = offsetDay(today, 1)
  const [appointments] = useState(readAppointments)
  const [todos, setTodos] = useState(readTodos)
  const [text, setText] = useState('')
  const [when, select] = useState<'today' | 'tomorrow'>('today')
  const [editing, edit] = useState<Todo | null>(null)
  const [timing, time] = useState<Todo | null>(null)
  const [error, warn] = useState(false)
  const [remove, ask] = useState(false)
  const [expanded, expand] = useState<string[]>([])
  const { items, failed } = useTimers()
  useEffect(() => { setTodos(readTodos()) }, [toolRevision])
  useEffect(() => {
    if (destination?.entity !== 'todo') return
    const todo = readTodos()?.find(item => item.id === destination.id && item.ownerId === localOwner.id)
    if (todo) {
      ask(false)
      edit(todo)
    }
  }, [destination])
  async function save(todo: Todo, action: 'add' | 'edit' | 'delete' = 'edit') {
    const current = readTodos()
    const stored = current?.find((i) => i.id === todo.id)
    if (
      !current ||
      !canUseLocal(todo, localOwner.id, 'write') ||
      (action === 'add' ? !!stored : !stored || !canUseLocal(stored, localOwner.id, 'write'))
    )
      return warn(true)
    const next =
      action === 'add'
        ? [todo, ...current]
        : action === 'delete'
          ? current.filter((i) => i.id !== todo.id)
          : current.map((i) => (i.id === todo.id ? todo : i))
    try {
      await stores.todos.save(next)
      setTodos(next)
      warn(false)
      edit(null)
      if (action === 'add') setText('')
    } catch {
      warn(true)
    }
  }
  const mine = (todos ?? []).filter((i) => i.ownerId === localOwner.id)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 30000)
    return () => window.clearInterval(tick)
  }, [])
  const priorities = focusWithTimers(
    dayBrief(today, 0, projects, experiments, appointments ?? [], mine, zh, localTime(now)),
    items,
    zh,
  )
  const [lead, ...others] = priorities
  const full = expanded.includes(today)
  const leadTimer = lead?.timer
  const focus = mine.filter((i) => !i.completed && i.date <= today)
  const orderedTimers = [...items].sort(compareTimers)
  const list = mine
    .filter((i) =>
      when === 'tomorrow'
        ? i.date === tomorrow && !i.completed
        : (!i.completed && i.date <= today) || i.completed === today,
    )
    .sort((a, b) => Number(!!a.completed) - Number(!!b.completed) || a.date.localeCompare(b.date))
  const format = (day: string) =>
    new Date(day + 'T12:00').toLocaleDateString(zh ? 'zh-CN' : 'en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    })
  return (
    <>
      <header className={page.header}>
        <div className={s.heading}>
          <h1>{t('今日', 'Today')}</h1>
          <small>{format(today)}</small>
        </div>
        <Button size="sm" variant="outline" onClick={() => showDay(today)}>
          {t('查看今日日历', 'Open today')} ›
        </Button>
      </header>
      {search}
      {!appointments && <p role="alert">{t('无法读取本机日程', 'Local events unavailable')}</p>}
      <div className={s.columns}>
        <div className={s.main}>
          <section className={s.focus}>
            <div className={s.head}>
              <h2>{t('今日聚焦', 'Today’s focus')}</h2>
              <small>{t(`共 ${priorities.length} 项`, `${priorities.length} items`)}</small>
            </div>
            {lead ? (
              <>
                <div className={s.lead}>
                  <div className={s.meta}>
                    <span className={s.pill} data-urgent={lead.rank === -1 || lead.rank === 0}>
                      {lead.progress !== undefined && lead.label.endsWith('%')
                        ? t('进行中', 'In progress')
                        : lead.label}
                    </span>
                    {lead.context && <small>{lead.context}</small>}
                    {lead.due && lead.due !== today && (
                      <small>
                        {t('截止', 'Due')} {lead.due.slice(5).replace('-', '/').replace('T',' ')}
                      </small>
                    )}
                  </div>
                  <h3>{lead.title}</h3>
                  {lead.detail && <p title={lead.detail}>{lead.detail}</p>}
                  {lead.progress !== undefined && (
                    <div className={s.meter}>
                      <progress aria-label={t('实验进度', 'Progress')} value={lead.progress} max={100} />
                      {lead.progress}%
                    </div>
                  )}
                  {!lead.todo && leadTimer && <TimerLine timer={leadTimer} zh={zh} compact />}
                  {lead.todo && (
                    <div className={s.meta}>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => save({ ...lead.todo!, completed: today })}
                      >
                        {t('标记完成', 'Mark done')}
                      </Button>
                      {leadTimer ? (
                        <TimerLine timer={leadTimer} zh={zh} compact />
                      ) : (
                        <Button
                          disabled={failed}
                          size="sm"
                          variant="outline"
                          onClick={() => time(lead.todo!)}
                        >
                          {t('开始计时', 'Start timer')}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                {(full ? others : others.slice(0, 3)).map((item, i) => (
                  <div key={i} className={s.next}>
                    {item.timer ? (
                      <TimerLine timer={item.timer} zh={zh} compact readOnly />
                    ) : (
                      <span data-urgent={item.rank === -1 || item.rank === 0}>{item.label}</span>
                    )}
                    <strong title={item.title}>{item.title}</strong>
                    {item.due && item.due !== today && (
                      <small>
                        {t('截止', 'Due')} {item.due.slice(5).replace('-', '/').replace('T',' ')}
                      </small>
                    )}
                  </div>
                ))}
                {others.length > 3 && (
                  <Button
                    size="sm"
                    onClick={() => expand(full ? expanded.filter((v) => v !== today) : [...expanded, today])}
                  >
                    {full
                      ? t('收起', 'Collapse')
                      : t(`另有 ${others.length - 3} 条`, `${others.length - 3} more`)}
                  </Button>
                )}
              </>
            ) : (
              <p className={s.empty}>
                {t('今天暂无安排，可在下方添加待办。', 'Add a task below to start your day.')}
              </p>
            )}
          </section>
          <section className={s.tasks}>
            <div className={s.head}>
              <div className={s.heading}>
                <h2>{t('待办', 'To-do')}</h2>
                <small>
                  {when === 'today'
                    ? t(`今天还剩 ${focus.length} 项`, `${focus.length} left today`)
                    : t(`明天共 ${list.length} 项`, `${list.length} tomorrow`)}
                </small>
              </div>
              <Segments<'today' | 'tomorrow'>
                label={t('待办日期', 'To-do date')}
                value={when}
                options={[
                  { value: 'today', label: t('今天', 'Today') },
                  { value: 'tomorrow', label: t('明天', 'Tomorrow') },
                ]}
                onChange={select}
              />
            </div>
            <form
              className={s.add}
              onSubmit={(e) => {
                e.preventDefault()
                if (text.trim())
                  save(
                    {
                      id: crypto.randomUUID(),
                      ownerId: localOwner.id,
                      title: text.trim(),
                      date: when === 'today' ? today : tomorrow,
                    },
                    'add',
                  )
              }}
            >
              <Input
                aria-label={t('新增待办', 'New to-do')}
                placeholder={t('添加待办，例如「整理报告 25 分钟」', 'Add a task, e.g. Review notes 25 min')}
                maxLength={80}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <Button type="submit" variant="primary" disabled={!text.trim() || !todos}>
                {t('＋ 添加', '＋ Add')}
              </Button>
            </form>
            {(error || !todos) && (
              <p role="alert">{t('无法读取或写入本机待办。', 'Local to-do storage unavailable.')}</p>
            )}
            {!list.length && <p className={s.empty}>{t('暂无待办', 'No tasks yet')}</p>}
            {list.map((todo) => {
              const timer = orderedTimers.find((a) => a.todoId === todo.id)
              const hint = durationHint(todo.title)
              const exp = experiments.find((e) => e.id === todo.experimentId)
              return (
                <div key={todo.id} className={s.task}>
                  <input
                    type="checkbox"
                    aria-label={todo.title}
                    checked={!!todo.completed}
                    onChange={(e) => save({ ...todo, completed: e.target.checked ? today : undefined })}
                  />
                  <button
                    className={s.taskText}
                    onClick={() => {
                      ask(false)
                      edit(todo)
                    }}
                    data-done={!!todo.completed}
                  >
                    <span>{todo.title}</span>
                    {todo.date < today && !todo.completed && (
                      <small>
                        {t('逾期', 'Overdue')} · {todo.date}
                      </small>
                    )}
                    {exp && <small>{exp.name}</small>}
                  </button>
                  {timer ? (
                    <TimerLine timer={timer} zh={zh} compact />
                  ) : (
                    !todo.completed && (
                      <Button size="sm" variant="outline" disabled={failed} onClick={() => time(todo)}>
                        {t('计时', 'Timer')}
                        {hint ? ' · ' + clockText(hint) : ''}
                      </Button>
                    )
                  )}
                </div>
              )
            })}
          </section>
        </div>
        <aside className={s.side}>
          {([-1, 1] as const).map((delta) => {
            const day = offsetDay(today, delta)
            const rows = dayBrief(day, delta, projects, experiments, appointments ?? [], mine, zh)
            const title = delta === -1 ? t('昨日回顾', 'Yesterday') : t('明日计划', 'Tomorrow')
            const all = expanded.includes(day)
            return (
              <article key={day} className={s.panel}>
                <div className={s.head}>
                  <h2>{title}</h2>
                  <Button size="sm" onClick={() => showDay(day)}>
                    {day.slice(5).replace('-', '/')} ›
                  </Button>
                </div>
                {!rows.length && (
                  <p className={s.empty}>
                    {delta === -1 ? t('暂无回顾记录', 'No activity recorded') : t('暂无安排', 'No plans')}
                  </p>
                )}
                {(all ? rows : rows.slice(0, 3)).map((r, i) => {
                  const detail = r.detail && recordSummary(r.detail)
                  return <div key={i} className={s.brief}>
                    <div className={s.head}>
                      <strong title={r.title}>{r.title}</strong>
                      <span>{r.label}</span>
                    </div>
                    {detail && <small title={detail}>{detail}</small>}
                  </div>
                })}
                {rows.length > 3 && (
                  <Button
                    size="sm"
                    onClick={() => expand(all ? expanded.filter((v) => v !== day) : [...expanded, day])}
                  >
                    {all ? t('收起', 'Collapse') : t(`另有 ${rows.length - 3} 条`, `${rows.length - 3} more`)}
                  </Button>
                )}
              </article>
            )
          })}
        </aside>
      </div>
      {timing && (
        <TimerForm
          todo={timing}
          initial={timing.experimentId}
          projects={projects}
          experiments={experiments}
          zh={zh}
          close={() => time(null)}
        />
      )}
      {editing && (
        <Dialog zh={zh} title={t('编辑待办', 'Edit to-do')} close={() => edit(null)}>
          <label>
            {t('内容', 'Task')}
            <Input
              autoFocus
              maxLength={80}
              value={editing.title}
              onChange={(e) => edit({ ...editing, title: e.target.value })}
            />
          </label>
          <label>
            {t('计划日期', 'Date')}
            <select value={editing.date} onChange={(e) => edit({ ...editing, date: e.target.value })}>
              {editing.date < today && <option value={editing.date}>{editing.date}</option>}
              <option value={today}>{t('今天', 'Today')}</option>
              <option value={tomorrow}>{t('明天', 'Tomorrow')}</option>
            </select>
          </label>
          <label>
            {t('关联实验', 'Experiment')}
            <select
              value={editing.experimentId ?? ''}
              onChange={(e) => edit({ ...editing, experimentId: e.target.value || undefined })}
            >
              <option value="">{t('不关联', 'None')}</option>
              {experiments.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.code??e.id} · {e.name}
                </option>
              ))}
            </select>
          </label>
          {items.some((a) => a.todoId === editing.id) && (
            <small>
              {t(
                '已创建的计时器独立运行，编辑或删除待办不会更改计时器。',
                'Existing timers will remain unchanged.',
              )}
            </small>
          )}
          {error && <small role="alert">{t('保存失败', 'Save failed')}</small>}
          <div className={s.head}>
            <Button onClick={() => (remove ? save(editing, 'delete') : ask(true))}>
              {remove ? t('确认删除', 'Confirm delete') : t('删除', 'Delete')}
            </Button>
            <Button
              variant="primary"
              disabled={!editing.title.trim()}
              onClick={() => save({ ...editing, title: editing.title.trim() })}
            >
              {t('保存', 'Save')}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
