import { localOwner } from './identity.ts'
import type { Owned } from './identity.ts'
import type { Stage } from './projects.ts'

/** 个人日程。可关联项目，仍按个人数据保存。 */
export type Appointment = Owned & {
  id: string
  title: string
  /** 全天日程使用日期，定时日程包含具体时间。 */
  start: string
  /** 结束边界不包含在日程内，单日全天日程填次日。 */
  end: string
  allDay: boolean
  projectId?: string
  notes: string
}

/** 日历展示项，由项目周期、实验计划或个人日程生成。 */
export type ScheduleItem = Appointment & {
  kind: 'project' | 'experiment' | 'personal'
  experimentId?: string
  /** 项目阶段，仅项目日程使用。 */
  stage?: Stage
  /** 实验状态码，含义见 Experiment.status。 */
  status?: number
}

/** 日历组件的月、周、日视图标识。 */
export type CalendarView = 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay'

/** 本机记住的日历位置与筛选条件。 */
export type CalendarState = {
  day: string
  view: CalendarView
  projectId: string
  /** 当前可见的日程类别。 */
  layers: ScheduleItem['kind'][]
}

/** 倒计时设置，可关联实验或待办。 */
export type TimerConfig = {
  name: string
  experimentId?: string
  todoId?: string
  /** 初始时长，单位为毫秒。 */
  duration: number
  sound: boolean
  /** 本机通知地址，可能包含凭据，不参与共享。 */
  webhook?: string
}

/** 一只计时器的运行状态与本轮通知记录。 */
export type Timer = TimerConfig &
  Owned & {
    id: string
    /** 本次运行的标识，用于区分同一计时器的不同轮次。 */
    runId: string
    state: 'running' | 'paused' | 'ready' | 'finished'
    /** 剩余时长快照，单位为毫秒。运行时以 deadline 为准。 */
    remaining: number
    /** 运行中的预计结束时刻，Unix 毫秒。 */
    deadline: number
    /** 最近一次状态变更时刻，Unix 毫秒。 */
    changedAt?: number
    /** 用户是否已确认到时提醒。 */
    acknowledged?: boolean
    soundFailed?: boolean
    /** 最近一次尝试发送通知的时刻，Unix 毫秒。 */
    attemptAt?: number
    /** Webhook 的发送状态，与扬声器播放结果分开记录。 */
    delivery?: 'sending' | 'sent' | 'failed'
  }

/** 今日面板中的个人待办，可关联实验。 */
export type Todo = Owned & {
  id: string
  title: string
  /** 计划处理日期。 */
  date: string
  experimentId?: string
  /** 实际完成日期，未填写表示待办尚未完成。 */
  completed?: string
}

/** 今日面板的摘要项，按需附带待办或计时器供直接操作。 */
export type BriefItem = {
  title: string
  label: string
  detail?: string
  /** 摘要排序使用的优先级。 */
  rank: number
  progress?: number
  due?: string
  context?: string
  todo?: Todo
  timer?: Timer
}

export function validEndpoint(address: string) {
  try {
    const url = new URL(address)
    return (
      !url.username &&
      !url.password &&
      !url.hash &&
      (url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
    )
  } catch {
    return false
  }
}

export function isTimer(value: unknown): value is Timer {
  const t = value as Timer
  return (
    !!t &&
    typeof t.id === 'string' &&
    typeof t.ownerId === 'string' &&
    typeof t.runId === 'string' &&
    typeof t.name === 'string' &&
    typeof t.sound === 'boolean' &&
    (!t.webhook || (typeof t.webhook === 'string' && validEndpoint(t.webhook))) &&
    (t.changedAt === undefined || Number.isSafeInteger(t.changedAt)) &&
    (t.todoId === undefined || typeof t.todoId === 'string') &&
    (!t.experimentId || typeof t.experimentId === 'string') &&
    ['running', 'paused', 'ready', 'finished'].includes(t.state) &&
    Number.isSafeInteger(t.duration) &&
    t.duration > 0 &&
    Number.isSafeInteger(t.deadline) &&
    Math.abs(t.deadline) < 8.64e15 &&
    Number.isSafeInteger(t.remaining) &&
    t.remaining >= 0 &&
    t.remaining <= t.duration
  )
}

export const pad = (v: number) => String(v).padStart(2, '0')
export function localDate(d: Date) {
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
}
export function localTime(d: Date) {
  return localDate(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}
export function validRange(a: Pick<Appointment, 'allDay' | 'start' | 'end'>) {
  const format = a.allDay ? localDate : localTime
  const read = (s: string) => new Date(a.allDay ? s + 'T12:00' : s)
  return [a.start, a.end].every((s) => typeof s === 'string' && format(read(s)) === s) && a.start < a.end
}

export function parseAppointments(raw: string) {
  const list: Appointment[] = JSON.parse(raw)
  if (
    !Array.isArray(list) ||
    !list.every(
      (a) =>
        a &&
        typeof a.id === 'string' &&
        typeof a.title === 'string' &&
        typeof a.notes === 'string' &&
        typeof a.allDay === 'boolean' &&
        (a.ownerId === undefined || typeof a.ownerId === 'string') &&
        (!a.participantIds || Array.isArray(a.participantIds)) &&
        validRange(a),
    )
  )
    return null
  return list.map((a) => ({ ...a, ownerId: a.ownerId ?? localOwner.id }))
}

export function parseTodos(raw: string) {
  const rows: unknown = JSON.parse(raw)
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
}
