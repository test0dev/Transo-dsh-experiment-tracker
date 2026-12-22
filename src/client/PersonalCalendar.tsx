import { stores } from '../data/storage.ts'
import { canUseLocal } from '../data/access.ts'
import { preferences } from './preferences.ts'
import { timerEndsOn } from './todayModel.ts'
import type { Timer } from './timerModel.ts'
import { DayTimers, TimerLine, useTimers } from './Timers.tsx'
import { useLocalDay } from './useLocalDay.ts'
import { useRef, useState, useMemo, useEffect } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGrid from '@fullcalendar/daygrid'
import timeGrid from '@fullcalendar/timegrid'
import interaction from '@fullcalendar/interaction'
import zhCN from '@fullcalendar/core/locales/zh-cn'
import type { EventApi } from '@fullcalendar/core'
import { Button, Input, Segments, Dialog } from './design/Controls.tsx'
import { localOwner, memberLabel } from './members.ts'
import { openProject } from './recordStatus.ts'
import { stageLabel } from './ProjectLifecycle.tsx'
import type { Project, Experiment, Stage } from './demo.ts'
import {
  calendarKey,
  calendarPriority,
  localDate,
  localTime,
  offsetDay,
  pageDate,
  schedule,
  validRange,
  readAppointments,
  type Appointment,
  type CalendarState,
  type CalendarView,
} from './calendarModel.ts'
import { CalendarProjectPreview, type ProjectPreview } from './CalendarProjectPreview.tsx'
import { useHolidays } from './useHolidays.ts'
import page from './page.module.css'
import s from './calendar.module.css'

const plugins = [dayGrid, timeGrid, interaction]
const stages: Record<Stage, string> = {
  planning: '#81899c',
  running: '#416fba',
  review: '#cc8317',
  completed: '#299756',
  stopped: '#d35359',
}
const colors = { project: '#416fba', experiment: '#11796e', personal: '#8252b9' }
function range(start: Date, end: Date, allDay: boolean) {
  const format = allDay ? localDate : localTime
  return { start: format(start), end: format(end), allDay }
}
function CurrentTime() {
  const [value, set] = useState(() => localTime(new Date()))
  useEffect(() => {
    const update = () => set(localTime(new Date()))
    const id = window.setInterval(update, 1000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return <time dateTime={value}>{value.slice(11)}</time>
}

export function PersonalCalendar({
  zh,
  projects,
  experiments,
  state,
  change,
  open,
}: {
  zh: boolean
  projects: Project[]
  experiments: Experiment[]
  state: CalendarState
  change: (v: CalendarState) => void
  open: (id: string, e?: Experiment) => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const { day, view, layers } = state
  const today = useLocalDay()
  const { items, failed } = useTimers()
  const availableProjects = projects.filter(openProject)
  const projectId = availableProjects.some((p) => p.id === state.projectId) ? state.projectId : ''
  const [personal, setPersonal] = useState(readAppointments)
  const [preview, setPreview] = useState<ProjectPreview | null>(null)
  const [draft, edit] = useState<Appointment | null>(null)
  const [confirmDelete, askDelete] = useState(false)
  const [error, warn] = useState('')
  const [title, setTitle] = useState('')
  const [visible, setVisible] = useState({ start: day, end: offsetDay(day, 1) })
  const [prefs] = useState(preferences)
  const holidays = useHolidays(visible.start, visible.end, prefs.holidays)
  function dateLabel(date: Date, text: string, weekdayOnly = false, today = false) {
    const item = weekdayOnly ? undefined : holidays.get(localDate(date))
    const weekend = date.getDay() === 0 || date.getDay() === 6
    const color = item ? (item.isOffDay ? s.holiday : s.workday) : weekend ? s.weekend : undefined
    const mode = item?.isOffDay ? t('休', 'Off') : t('班', 'Work')
    const hint = item
      ? item.name + ' · ' + (item.isOffDay ? t('放假', 'Day off') : t('调休补班', 'Working day'))
      : weekend
        ? t('周末', 'Weekend')
        : undefined
    return (
      <span className={[s.dateLabel, color].join(' ')} title={hint}>
        {item && <span className={s.festival}>{item.name}</span>}
        {item && <span className={s.badge}>{mode}</span>}
        {today ? (
          <span className={s.today} aria-current="date">
            <span>{t('今天', 'Today')}</span>
            {text}
          </span>
        ) : (
          <span>{text}</span>
        )}
      </span>
    )
  }
  const selection = useRef<ReturnType<typeof range> | null>(null)
  const ref = useRef<FullCalendar>(null)
  const box = useRef<HTMLDivElement>(null)
  const names = {
    project: t('项目周期', 'Projects'),
    experiment: t('实验计划', 'Experiments'),
    personal: t('个人日程', 'Personal'),
  }
  const events = useMemo(
    () =>
      schedule(projects, experiments, personal ?? [], localOwner.id)
        .filter((a) => layers.includes(a.kind) && (!projectId || a.projectId === projectId))
        .map((a) => {
          const color = a.stage
            ? stages[a.stage]
            : a.status === 3
              ? stages.completed
              : a.status === 4
                ? stages.stopped
                : colors[a.kind]
          return {
            ...a,
            priority: calendarPriority(a),
            kindOrder: a.kind === 'project' ? 0 : 1,
            editable: a.kind === 'personal' && canUseLocal(a, localOwner.id, 'write'),
            borderColor: color,
            backgroundColor: `color-mix(in srgb, ${color} 21%, var(--dsw-alias-bg-base))`,
            textColor: `color-mix(in srgb, ${color} 45%, var(--dsw-alias-label-primary))`,
          }
        }),
    [projects, experiments, personal, layers, projectId],
  )
  useEffect(() => {
    const observer = new ResizeObserver(() => ref.current?.getApi().updateSize())
    observer.observe(box.current!)
    function sync(e: StorageEvent) {
      if (e.key === calendarKey || e.key === null) setPersonal(readAppointments())
    }
    window.addEventListener('storage', sync)
    return () => {
      observer.disconnect()
      window.removeEventListener('storage', sync)
    }
  }, [])
  const markers =
    view === 'timeGridDay'
      ? items
          .filter((timer) => timerEndsOn(timer, day))
          .map((timer) => ({
            id: 'timer:' + timer.id,
            title: timer.name,
            start: new Date(timer.deadline),
            // FullCalendar needs a nonempty range. Only the leading edge represents time.
            end: new Date(timer.deadline + 1000),
            allDay: false,
            editable: false,
            interactive: false,
            classNames: [s.marker!],
            extendedProps: { timer },
          }))
      : []
  function locateNow() {
    requestAnimationFrame(() => {
      const api = ref.current?.getApi()
      const grid = box.current?.querySelector('.fc-timegrid-slots')
      const scroller = grid?.closest('.fc-scroller')
      const now = new Date()
      if (!api || !grid || !scroller || now < api.view.currentStart || now >= api.view.currentEnd) return
      // Place now one third down the viewport, leaving room for upcoming events.
      const offset = (86400 * scroller.clientHeight) / grid.getBoundingClientRect().height / 3
      api.scrollToTime({ seconds: Math.max(0, now.getHours() * 3600 + now.getMinutes() * 60 - offset) })
    })
  }
  const preferredDay = useRef(Number(day.slice(-2)))
  function step(action: 'prev' | 'today' | 'next') {
    const target =
      action === 'today'
        ? localDate(new Date())
        : pageDate(day, view, action === 'prev' ? -1 : 1, preferredDay.current)
    if (action === 'today' || view !== 'dayGridMonth') preferredDay.current = Number(target.slice(-2))
    ref.current!.getApi().gotoDate(target)
    if (action === 'today') locateNow()
    change({ ...state, day: target })
  }
  function create(period: Pick<Appointment, 'start' | 'end' | 'allDay'>) {
    ref.current?.getApi().unselect()
    warn('')
    edit({
      ...period,
      ownerId: localOwner.id,
      id: crypto.randomUUID(),
      title: '',
      notes: '',
      projectId: projectId || undefined,
    })
  }
  function save(a: Appointment, remove = false) {
    const current = readAppointments()
    const stored = current?.find((i) => i.id === a.id)
    if (!canUseLocal(a, localOwner.id, 'write') || (stored && !canUseLocal(stored, localOwner.id, 'write'))) {
      warn(t('没有修改此日程的权限', 'No permission to change this event'))
      return false
    }
    if (
      !current ||
      !personal ||
      JSON.stringify(stored) !== JSON.stringify(personal.find((i) => i.id === a.id))
    ) {
      warn(
        t(
          '本地日程已变化或无法读取，请重新打开日历。',
          'Local events changed or are unavailable. Reopen the calendar.',
        ),
      )
      return false
    }
    const next = current.filter((i) => i.id !== a.id)
    if (!remove) next.push(a)
    try {
      stores.appointments.write(next)
    } catch {
      warn(t('无法保存到本机', 'Could not save locally'))
      return false
    }
    setPersonal(next)
    close()
    if (!remove && draft) {
      const date = a.start.slice(0, 10)
      preferredDay.current = Number(date.slice(-2))
      const v = ref.current!.getApi().view
      if (date < localDate(v.currentStart) || date >= localDate(v.currentEnd))
        ref.current!.getApi().gotoDate(date)
      change({
        ...state,
        day: date,
        projectId: projectId && projectId !== a.projectId ? '' : projectId,
        layers: layers.includes('personal') ? layers : [...layers, 'personal'],
      })
      if (!a.allDay) ref.current!.getApi().scrollToTime(a.start.slice(11))
    }
    return true
  }
  function move({ event, revert }: { event: EventApi; revert: () => void }) {
    const item = personal?.find((a) => a.id === event.id)
    if (
      !item ||
      !event.start ||
      !event.end ||
      !save({ ...item, ...range(event.start, event.end, event.allDay) })
    )
      revert()
  }
  const issue = error || (personal === null ? t('本机日程无法读取', 'Local events unavailable') : '')
  const existing = personal?.some((a) => a.id === draft?.id)
  const close = () => {
    askDelete(false)
    edit(null)
    warn('')
  }
  return (
    <>
      <header className={[page.header, s.calendarHeader].join(' ')}>
        <div className={s.row}>
          <h1 className={s.dateTitle} data-view={view} lang={zh ? 'zh' : 'en'} aria-live="polite">
            {view === 'timeGridDay' ? dateLabel(new Date(day + 'T12:00'), title) : title}
          </h1>
          <div className={s.pager} role="group" aria-label={t('日期导航', 'Date navigation')}>
            <Button
              size="sm"
              variant="outline"
              aria-label={t('上一页', 'Previous')}
              onClick={() => step('prev')}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M10 3.5 5.5 8l4.5 4.5" />
              </svg>
            </Button>
            <Button size="sm" variant="outline" aria-label={t('下一页', 'Next')} onClick={() => step('next')}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M6 3.5 10.5 8 6 12.5" />
              </svg>
            </Button>
          </div>
        </div>
        <div className={s.row}>
          <small>
            {memberLabel(localOwner.id, zh)} · {t('所有者', 'Owner')}
          </small>
          <Button className={s.nowButton} size="sm" variant="outline" onClick={() => step('today')}>
            {t('今天', 'Today')} <CurrentTime />
          </Button>
          <Segments<CalendarView>
            label={t('日历视图', 'View')}
            value={view}
            options={[
              { value: 'dayGridMonth', label: t('月', 'Month') },
              { value: 'timeGridWeek', label: t('周', 'Week') },
              { value: 'timeGridDay', label: t('日', 'Day') },
            ]}
            onChange={(v) => change({ ...state, view: v })}
          />
          <Button
            variant="primary"
            disabled={!personal}
            data-calendar-create=""
            onClick={() =>
              create(selection.current ?? { start: day + 'T09:00', end: day + 'T10:00', allDay: false })
            }
          >
            {t('＋ 新建日程', '＋ Event')}
          </Button>
        </div>
      </header>
      <div className={page.toolbar}>
        <div className={s.row}>
          {(Object.keys(names) as (keyof typeof names)[]).map((k) => (
            <button
              key={k}
              className={s.layer}
              aria-pressed={layers.includes(k)}
              onClick={() =>
                change({
                  ...state,
                  layers: layers.includes(k) ? layers.filter((l) => l !== k) : [...layers, k],
                })
              }
            >
              <span
                style={{
                  background:
                    k === 'project'
                      ? `linear-gradient(90deg,${stages.running} 33%,${stages.review} 33% 66%,${stages.planning} 66%)`
                      : colors[k],
                }}
              />
              {names[k]}
            </button>
          ))}
        </div>
        {view === 'timeGridDay' && day === today && (
          <DayTimers
            zh={zh}
            projects={projects}
            experiments={experiments}
            day={today}
            items={items}
            failed={failed}
          />
        )}
        <select
          aria-label={t('筛选项目', 'Filter project')}
          value={projectId}
          onChange={(e) => change({ ...state, projectId: e.target.value })}
        >
          <option value="">{t('全部项目', 'All projects')}</option>
          {availableProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {issue && !draft && <p role="alert">{issue}</p>}
      <div
        className={s.grid}
        ref={box}
        // FullCalendar can replace the hit target on mouseup and suppress dblclick.
        onMouseDownCapture={(event) => {
          if (event.button !== 0 || event.detail !== 2) return
          if (!selection.current || !(event.target instanceof Element)) return
          if (event.target.closest('.fc-event, .fc-more-link, .fc-popover')) return
          event.preventDefault()
          event.stopPropagation()
          create(selection.current)
        }}
      >
        <FullCalendar
          key={view}
          ref={ref}
          plugins={plugins}
          locale={zh ? zhCN : 'en'}
          firstDay={prefs.firstDay}
          initialDate={day}
          initialView={view}
          headerToolbar={false}
          height="100%"
          fixedWeekCount={false}
          datesSet={(info) => {
            selection.current = null
            locateNow()
            setTitle(info.view.title)
            setVisible({ start: localDate(info.start), end: localDate(info.end) })
          }}
          dayHeaderContent={({ date, text, isToday }) =>
            dateLabel(date, text, view === 'dayGridMonth', view === 'timeGridWeek' && isToday)
          }
          dayCellContent={({ date, dayNumberText, isToday }) =>
            view === 'dayGridMonth' ? dateLabel(date, dayNumberText, false, isToday) : undefined
          }
          eventOrder="priority,kindOrder,start,-duration,title"
          eventOrderStrict
          dayMaxEvents={view === 'dayGridMonth' ? true : 6}
          moreLinkContent={({ num }) => t(`+${num} 条`, `+${num} more`)}
          moreLinkClick="popover"
          nowIndicator
          scrollTime="08:00:00"
          slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
          events={[...events, ...markers]}
          slotEventOverlap={view !== 'timeGridDay'}
          eventMinHeight={view === 'timeGridDay' ? 26 : 15}
          eventContent={({ event }) => {
            const timer = event.extendedProps.timer as Timer | undefined
            if (!timer) return true
            const end = new Date(timer.deadline).toTimeString().slice(0, 8)
            return (
              <div className={s.endpoint} data-state={timer.state}>
                <time>{end}</time>
                <strong>{timer.name}</strong>
                <TimerLine timer={timer} zh={zh} compact />
              </div>
            )
          }}
          selectable={!!personal}
          unselectCancel="[data-calendar-create]"
          forceEventDuration
          select={(info) => {
            selection.current = range(info.start, info.end, info.allDay)
          }}
          unselect={() => {
            selection.current = null
          }}
          eventDrop={move}
          eventResize={move}
          eventInteractive
          eventDidMount={({ event, el }) => {
            if (event.extendedProps.timer) {
              el.title = event.title + ' · ' + event.start!.toTimeString().slice(0, 8)
              return
            }
            const stage = event.extendedProps.stage as Stage | undefined
            el.title = stage ? stageLabel(stage, zh) + ' · ' + event.title : event.title
          }}
          eventClick={({ event, el, jsEvent }) => {
            if (event.extendedProps.timer) return
            const a = events.find((i) => i.id === event.id)
            if (!a) return
            if (a.kind === 'personal') {
              const item = personal?.find((i) => i.id === a.id)
              if (item && canUseLocal(item, localOwner.id, 'write')) edit(item)
            } else {
              const project = projects.find((p) => p.id === a.projectId)
              if (!project) return
              const experiment =
                a.kind === 'experiment' ? experiments.find((e) => e.id === a.experimentId) : undefined
              const { left, width, top, bottom } = el.getBoundingClientRect()
              setPreview({
                project,
                experiment,
                x: jsEvent.detail ? jsEvent.clientX : left + width / 2,
                top,
                bottom,
              })
            }
          }}
        />
      </div>
      {preview && (
        <CalendarProjectPreview
          preview={preview}
          experiments={experiments}
          zh={zh}
          open={open}
          close={() => setPreview(null)}
        />
      )}
      {draft && (
        <Dialog
          zh={zh}
          close={close}
          title={existing ? t('编辑日程', 'Edit event') : t('新建日程', 'New event')}
        >
          <label>
            {t('标题', 'Title')}
            <Input
              autoFocus
              value={draft.title}
              onChange={(e) => edit({ ...draft, title: e.target.value })}
            />
          </label>
          <div className={page.picks}>
            <label>
              <Input
                type="checkbox"
                checked={draft.allDay}
                onChange={(e) => {
                  const allDay = e.target.checked
                  const start = draft.start.slice(0, 10) || day,
                    end = draft.end.slice(0, 10) || (allDay ? start : offsetDay(start, 1))
                  edit({
                    ...draft,
                    allDay,
                    start: allDay ? start : start + 'T09:00',
                    end: allDay
                      ? offsetDay(end, draft.end.endsWith('T00:00') ? 0 : 1)
                      : offsetDay(end, -1) + 'T10:00',
                  })
                }}
              />
              {t('全天', 'All day')}
            </label>
          </div>
          <div className={page.fields}>
            {(['start', 'end'] as const).map((k) => {
              const inclusive = k === 'end' && draft.allDay
              return (
                <label key={k}>
                  {k === 'start' ? t('开始', 'Start') : t('结束', 'End')}
                  <Input
                    type={draft.allDay ? 'date' : 'datetime-local'}
                    value={inclusive && draft.end ? offsetDay(draft.end, -1) : draft[k]}
                    onChange={(e) =>
                      edit({
                        ...draft,
                        [k]: inclusive && e.target.value ? offsetDay(e.target.value, 1) : e.target.value,
                      })
                    }
                  />
                </label>
              )
            })}
          </div>
          <label>
            {t('关联项目', 'Project')}
            <select
              value={draft.projectId ?? ''}
              onChange={(e) => edit({ ...draft, projectId: e.target.value || undefined })}
            >
              <option value="">{t('无', 'None')}</option>
              {projects
                .filter((p) => openProject(p) || p.id === draft.projectId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              {draft.projectId && !projects.some((p) => p.id === draft.projectId) && (
                <option value={draft.projectId}>{t('原项目不可用', 'Project unavailable')}</option>
              )}
            </select>
          </label>
          <label>
            {t('备注', 'Notes')}
            <textarea
              rows={2}
              value={draft.notes}
              onChange={(e) => edit({ ...draft, notes: e.target.value })}
            />
          </label>
          {issue && <small role="alert">{issue}</small>}
          {!validRange(draft) && (
            <small role="alert">{t('请填写有效的起止时间', 'Enter a valid time range')}</small>
          )}
          <div className={page.toolbar}>
            {existing ? (
              <Button
                onClick={() => {
                  if (confirmDelete) save(draft, true)
                  else askDelete(true)
                }}
              >
                {confirmDelete ? t('确认删除', 'Confirm deletion') : t('删除', 'Delete')}
              </Button>
            ) : (
              <small>{t('仅保存到本机', 'Saved locally')}</small>
            )}
            <div className={s.row}>
              <Button onClick={close}>{t('取消', 'Cancel')}</Button>
              <Button
                variant="primary"
                disabled={!draft.title.trim() || !validRange(draft)}
                onClick={() => save({ ...draft, title: draft.title.trim() })}
              >
                {t('保存', 'Save')}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}
