import { active, openProject } from './recordStatus.ts'
import type { Experiment, Project, Stage } from './demo.ts'
import { belongsTo, localOwner, type Owned } from './members.ts'

export const calendarKey = 'transo.experiment-tracker.calendar.v1'
export type Appointment = Owned & {
  id: string
  title: string
  start: string
  end: string
  allDay: boolean
  projectId?: string
  notes: string
}
export type ScheduleItem = Appointment & {
  kind: 'project' | 'experiment' | 'personal'
  experimentId?: string
  stage?: Stage
  status?: number
}

const stagePriority: Record<Stage, number> = {
  running: 1,
  review: 2,
  planning: 3,
  stopped: 4,
  completed: 5,
}
const experimentStages: Stage[] = ['planning', 'running', 'review', 'completed', 'stopped']

export function calendarPriority(item: Pick<ScheduleItem, 'kind' | 'stage' | 'status'>) {
  if (item.kind === 'personal') return 0
  const stage = item.kind === 'project' ? item.stage : experimentStages[item.status ?? 0]
  return stagePriority[stage ?? 'planning']
}

export type CalendarView = 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay'
export type CalendarState = {
  day: string
  view: CalendarView
  projectId: string
  layers: ScheduleItem['kind'][]
}
export const pad = (v: number) => String(v).padStart(2, '0')
export function localDate(d: Date) {
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
}
export function localTime(d: Date) {
  return localDate(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}
export function offsetDay(day: string, n: number) {
  const d = new Date(day + 'T12:00')
  d.setDate(d.getDate() + n)
  return localDate(d)
}
// Keep the focused weekday or day of month when paging, even through a shorter month.
export function pageDate(
  day: string,
  view: CalendarView,
  direction: -1 | 1,
  preferred = Number(day.slice(-2)),
) {
  if (view !== 'dayGridMonth') return offsetDay(day, direction * (view === 'timeGridWeek' ? 7 : 1))
  const target = new Date(day + 'T12:00')
  target.setMonth(target.getMonth() + direction + 1, 0)
  target.setDate(Math.min(preferred, target.getDate()))
  return localDate(target)
}

// Later edits to the conclusion must not shift the original closing date.
export function projectCompletedOn(project: Project) {
  const { history } = project
  let first = history.length - 1
  if (history[first]?.stage !== 'completed') return undefined
  while (history[first - 1]?.stage === 'completed') first--
  return localDate(new Date(history[first]!.time))
}

export function experimentPeriod(e: Experiment, cutoff?: string) {
  if (!e.start || !e.end || e.start > e.end) return null
  let end = e.status === 3 && e.completedOn ? e.completedOn : e.end
  if (cutoff && end > cutoff) end = cutoff
  return e.start <= end ? { start: e.start, end } : null
}

export function projectPeriod(project: Project, experiments: Experiment[]) {
  const completed = projectCompletedOn(project)
  const dates = experiments
    .filter((e) => e.project === project.id)
    .map((e) => experimentPeriod(e, completed))
    .filter((d) => d !== null)
  if (!dates.length) {
    if (!completed) return null
    const opened = localDate(new Date(project.history[0]!.time))
    return { start: opened <= completed ? opened : completed, end: completed }
  }
  return {
    start: dates.map((d) => d.start).sort()[0]!,
    end:
      completed ??
      dates
        .map((d) => d.end)
        .sort()
        .at(-1)!,
  }
}
// Experiment end dates include the final day. All calendar ranges are half-open.
export function schedule(
  projects: Project[],
  experiments: Experiment[],
  personal: Appointment[],
  memberId: string,
) {
  const entries: ScheduleItem[] = personal.map((a) => ({ ...a, kind: 'personal' }))
  const openIds = new Set<string>()
  for (const p of projects) {
    if (!openProject(p)) continue
    openIds.add(p.id)
    const period = projectPeriod(p, experiments)
    const opened = localDate(new Date(p.history[0]!.time))
    entries.push({
      kind: 'project',
      stage: p.history.at(-1)?.stage,
      id: 'project-' + p.id,
      projectId: p.id,
      ownerId: p.ownerId,
      participantIds: p.participantIds,
      title: p.name,
      notes: p.intro,
      start: period?.start ?? opened,
      end: offsetDay(period?.end ?? opened, 1),
      allDay: true,
    })
  }
  for (const e of experiments) {
    if (!openIds.has(e.project) || !active(e)) continue
    const period = experimentPeriod(e)
    if (!period) continue
    entries.push({
      kind: 'experiment',
      status: e.status,
      id: 'experiment-' + e.id,
      experimentId: e.id,
      projectId: e.project,
      ownerId: e.ownerId,
      participantIds: e.participantIds,
      title: e.name,
      notes: e.summary,
      start: e.start,
      end: offsetDay(period.end, 1),
      allDay: true,
    })
  }
  return entries.filter((item) => belongsTo(item, memberId))
}

export function validRange(a: Pick<Appointment, 'allDay' | 'start' | 'end'>) {
  const format = a.allDay ? localDate : localTime
  const read = (s: string) => new Date(a.allDay ? s + 'T12:00' : s)
  return [a.start, a.end].every((s) => typeof s === 'string' && format(read(s)) === s) && a.start < a.end
}
export function readAppointments(): Appointment[] | null {
  try {
    const list: Appointment[] = JSON.parse(localStorage.getItem(calendarKey) ?? '[]')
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
  } catch {
    return null
  }
}

export function experimentProgress(rows: Pick<Experiment, 'status' | 'progress'>[]) {
  const included = rows.filter((row) => row.status !== 4)
  const total = included.length
  return {
    total,
    completed: included.filter((row) => row.status === 3).length,
    stopped: rows.length - total,
    percent: total ? Math.round(included.reduce((sum, row) => sum + row.progress, 0) / total) : null,
  }
}
