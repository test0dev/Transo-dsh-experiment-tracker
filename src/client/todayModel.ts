import type { Experiment, Project } from './demo.ts'
import {
  localTime,
  localDate,
  offsetDay,
  type Appointment,
  calendarPriority,
  schedule,
} from './calendarModel.ts'
import { belongsTo, localOwner, type Owned } from './members.ts'
import { openProject, active } from './recordStatus.ts'
import type { Timer } from './timerModel.ts'

export type Todo = Owned & {
  id: string
  title: string
  date: string
  experimentId?: string
  completed?: string
}
export const todoKey = 'transo.experiment-tracker.todos.v1'
export function readTodos(): Todo[] | null {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(todoKey) ?? '[]')
    if (
      !Array.isArray(rows) ||
      !rows.every(
        (r) =>
          r &&
          typeof r.id === 'string' &&
          typeof r.title === 'string' &&
          typeof r.date === 'string' &&
          typeof r.ownerId === 'string' &&
          (!r.completed || typeof r.completed === 'string'),
      )
    )
      return null
    return rows
  } catch {
    return null
  }
}

export function durationHint(text: string) {
  const m = text.match(
    /(?:^|[^\d.])(\d{1,6})\s*(小时|分钟|秒钟?|hours?\b|hrs?\b|mins?\b|minutes?\b|seconds?\b|secs?\b)/i,
  )
  if (!m) return 0
  const unit = m[2]!
  const hours = /^(小时|h)/i.test(unit)
  const minutes = /^(分钟|m)/i.test(unit)
  let seconds = Number(m[1]) * (hours ? 3600 : minutes ? 60 : 1)
  let rest = text.slice(m.index! + m[0].length)
  if (hours) {
    const mins = rest.match(/^\s*(\d{1,2})\s*(分钟?|mins?\b|minutes?\b)/i)
    if (mins) {
      seconds += Number(mins[1]) * 60
      rest = rest.slice(mins[0].length)
    }
  }
  if (hours || minutes) {
    const secs = rest.match(/^\s*(\d{1,2})\s*(秒钟?|seconds?\b|secs?\b)/i)
    if (secs) seconds += Number(secs[1])
  }
  return seconds > 0 && seconds < 360000 ? seconds * 1000 : 0
}

export function timerOnDay(t: Timer, day: string) {
  if (t.state === 'running') return true
  if (t.state === 'finished') return localDate(new Date(t.deadline)) === day
  return t.changedAt !== undefined && localDate(new Date(t.changedAt)) === day
}

export type BriefItem = {
  title: string
  label: string
  detail?: string
  rank: number
  progress?: number
  due?: string
  context?: string
  todo?: Todo
  timer?: Timer
}

export function focusWithTimers(rows: BriefItem[], timers: Timer[], zh: boolean) {
  const active: BriefItem[] = []
  const rest = new Set(rows)
  const linked = new Map(rows.filter((r) => r.todo).map((r) => [r.todo!.id, r]))
  const sorted = [...timers].sort(compareTimers)
  for (const timer of sorted) {
    if (timer.ownerId !== localOwner.id) continue
    const row = timer.todoId ? linked.get(timer.todoId) : undefined
    if (row) {
      rest.delete(row)
      linked.delete(row.todo!.id)
    }
    if (timer.state === 'running') {
      active.push({
        ...row,
        title: row?.title ?? timer.name,
        rank: -3,
        label: zh ? '计时中' : 'Running',
        timer,
      })
    } else if (row) {
      rest.add({ ...row, timer, rank: timer.state === 'ready' ? row.rank : 10 })
    }
  }
  return [...active, ...[...rest].sort((a, b) => a.rank - b.rank)]
}

export function compareTimers(a: Timer, b: Timer) {
  const order = { running: 0, ready: 1, paused: 2, finished: 3 }
  return order[a.state] - order[b.state] || a.deadline - b.deadline
}

export function timerEndsOn(t: Timer, day: string) {
  return (t.state === 'running' || t.state === 'finished') && localDate(new Date(t.deadline)) === day
}

export function dayBrief(
  day: string,
  relative: -1 | 0 | 1,
  projects: Project[],
  experiments: Experiment[],
  appointments: Appointment[],
  todos: Todo[],
  zh: boolean,
  now = localTime(new Date()),
) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const next = offsetDay(day, 1)
  const rows: BriefItem[] = []
  const mine = (x: Owned) => belongsTo(x, localOwner.id)
  const onDay = (time: number) => localDate(new Date(time)) === day
  for (const a of [...appointments].sort((a, b) => a.start.localeCompare(b.start))) {
    if (!mine(a) || a.start >= next || a.end <= (a.allDay ? day : day + 'T00:00')) continue
    const timedToday = relative === 0 && !a.allDay && now.startsWith(day)
    if (timedToday && a.end <= now) continue
    const live = timedToday && a.start <= now
    const label = a.allDay ? t('全天', 'All day') : a.start < day ? t('跨日', 'Ongoing') : a.start.slice(11)
    rows.push({
      title: a.title,
      label: live ? t('正在进行', 'Now') : label,
      context: t('个人日程', 'Calendar') + (live ? ' · ' + a.start.slice(11) + ' – ' + a.end.slice(11) : ''),
      detail: relative === -1 ? t('原定日程', 'Scheduled') : a.notes,
      rank: live ? -2 : timedToday ? 0.5 : 1,
    })
  }
  for (const todo of todos) {
    if (!mine(todo)) continue
    if (relative === 0 && !todo.completed && todo.date <= day) {
      const late = todo.date < day
      rows.push({
        title: todo.title,
        label: late ? t('已逾期', 'Overdue') : t('今日待办', 'To-do'),
        rank: late ? -1 : 1,
        due: todo.date,
        todo,
        context: experiments.find((e) => e.id === todo.experimentId)?.name,
      })
    }
    if (relative === -1 && todo.completed === day)
      rows.push({ title: todo.title, label: t('已完成', 'Done'), rank: 0 })
    if (relative === 1 && !todo.completed && todo.date === day)
      rows.push({ title: todo.title, label: t('待办', 'To-do'), rank: 1 })
  }
  if (relative === -1) {
    for (const e of experiments.filter(mine)) {
      const logs = e.logs.filter((l) => mine(l) && onDay(l.time))
      if (e.completedOn === day || logs.length)
        rows.push({
          title: e.name,
          label:
            e.completedOn === day ? t('已完成', 'Done') : t(`${logs.length} 条日志`, `${logs.length} logs`),
          detail: logs[0]?.text || e.summary,
          rank: 0,
        })
    }
    for (const p of projects.filter(mine)) {
      const update = p.history.findLast((h) => onDay(h.time))
      if (update)
        rows.push({ title: p.name, label: t('项目更新', 'Updated'), detail: update.conclusion, rank: 1 })
    }
  } else {
    const ongoing = new Map<string, string[]>()
    const openIds = new Set(projects.filter(openProject).map((p) => p.id))
    for (const e of experiments.filter(mine)) {
      if (!openIds.has(e.project) || !active(e) || !e.start || !e.end || e.start > day || e.start > e.end)
        continue
      const late = e.end < day
      if (late && relative === 1) continue
      if (relative === 1 && e.start < day && e.end > day) {
        const group = ongoing.get(e.end) ?? []
        group.push(e.name)
        ongoing.set(e.end, group)
        continue
      }
      const label = late
        ? t('已逾期', 'Overdue')
        : e.end === day
          ? t('截止', 'Due')
          : e.start === day
            ? t('开始', 'Starts')
            : e.progress + '%'
      rows.push({
        title: e.name,
        label,
        detail: e.summary,
        progress: e.progress,
        due: e.end,
        context: projects.find((p) => p.id === e.project)?.name,
        rank: late
          ? -1
          : e.end === day
            ? 0
            : e.start === day
              ? 2
              : 3 + calendarPriority({ kind: 'experiment', status: e.status }),
      })
    }
    for (const [end, names] of [...ongoing].sort(([a], [b]) => a.localeCompare(b))) {
      rows.push({
        title: names.join('、'),
        label: t('继续', 'Ongoing'),
        detail: t('计划截止 ', 'Due ') + end,
        rank: 5,
      })
    }
    for (const event of schedule(projects, experiments, [], localOwner.id)) {
      if (event.kind === 'project' && (event.start === day || event.end === next)) {
        rows.push({
          title: event.title,
          label: event.start === day ? t('项目开始', 'Starts') : t('项目截止', 'Due'),
          rank: event.end === next ? 0 : 2,
        })
      }
    }
  }
  return rows.sort((a, b) => a.rank - b.rank || (a.due ?? '').localeCompare(b.due ?? ''))
}
