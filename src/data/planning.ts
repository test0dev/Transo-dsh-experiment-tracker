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
