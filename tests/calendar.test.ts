import test from 'node:test'
import assert from 'node:assert/strict'
import { localOwner } from '../src/client/members.ts'
import {
  schedule,
  calendarPriority,
  experimentProgress,
  validRange,
  readAppointments,
  offsetDay,
  pageDate,
  projectPeriod,
  type Appointment,
} from '../src/client/calendarModel.ts'
import type { Project, Experiment } from '../src/client/projectModel.ts'

const ownerId = localOwner.id
const project = {
  ownerId,
  id: 'A',
  name: 'A',
  intro: '',
  history: [{ time: new Date(2026, 0, 1, 0, 15).getTime() }],
} as Project
const experiment = (id: string, start: string, end: string, project = 'A') =>
  ({ id, start, end, project, ownerId, status: 1, name: id, summary: '' }) as Experiment
const personal: Appointment = {
  ownerId,
  id: '1',
  title: 'Meeting',
  notes: '',
  allDay: false,
  start: '2026-01-31T22:00',
  end: '2026-02-01T00:00',
  projectId: 'A',
}

test('project spans its experiments, includes final day and follows edits', () => {
  const rows = [
    experiment('1', '2026-01-30', '2026-01-31'),
    experiment('2', '2025-12-23', '2026-01-04'),
    experiment('3', '2026-01-01', '2027-01-01', 'B'),
  ]
  assert.deepEqual(projectPeriod(project, rows), { start: '2025-12-23', end: '2026-01-31' })
  const events = schedule([project], rows, [personal], ownerId)
  assert.equal(events.find((e) => e.kind === 'project')?.end, '2026-02-01')
  assert.equal(events.find((e) => e.experimentId === '1')?.end, '2026-02-01')
  rows[0]!.end = '2026-02-10'
  assert.equal(schedule([project], rows, [], ownerId)[0]?.end, '2026-02-11')
})
test('unscheduled project displays opening day in local time', () => {
  const [opening] = schedule([project], [], [], ownerId)
  assert.equal(opening?.start, '2026-01-01')
  assert.equal(opening?.end, '2026-01-02')
  assert.equal(offsetDay('2024-03-01', -1), '2024-02-29')
})
test('only owned or participating events appear', () => {
  const other = { ...personal, ownerId: 'other' }
  assert.equal(schedule([project], [], [other], ownerId).length, 1)
  assert.equal(schedule([project], [], [{ ...other, participantIds: [ownerId] }], ownerId).length, 2)
  assert.equal(schedule([project], [], [personal], 'other').length, 0)
})
test('event ranges reject invalid calendar dates and zero lengths', () => {
  assert.ok(validRange(personal))
  assert.ok(!validRange({ ...personal, end: personal.start }))
  assert.ok(!validRange({ ...personal, end: '2026-02-30T12:00' }))
})
test('local calendar restores ownership and rejects corrupt data without overwriting', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let raw = JSON.stringify([
    { ...personal, ownerId: undefined },
    { ...personal, id: '2', ownerId: 'other' },
  ])
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw } })
  try {
    assert.deepEqual(
      readAppointments()?.map((a) => a.ownerId),
      [ownerId, 'other'],
    )
    raw = '['
    assert.equal(readAppointments(), null)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

test('paging preserves the focused date across years, weeks and shorter months', () => {
  const next = pageDate('2026-12-21', 'dayGridMonth', 1)
  assert.equal(next, '2027-01-21')
  assert.equal(pageDate(next, 'dayGridMonth', -1), '2026-12-21')
  assert.equal(pageDate('2026-12-30', 'timeGridWeek', 1), '2027-01-06')
  assert.equal(pageDate('2027-01-01', 'timeGridDay', -1), '2026-12-31')
  const feb = pageDate('2027-01-31', 'dayGridMonth', 1)
  assert.equal(feb, '2027-02-28')
  assert.equal(pageDate(feb, 'dayGridMonth', 1, 31), '2027-03-31')
  assert.equal(pageDate('2024-03-31', 'dayGridMonth', -1), '2024-02-29')
})

test('preview gives experiments equal weight and excludes stopped work', () => {
  assert.deepEqual(
    experimentProgress([
      { status: 1, progress: 75 },
      { status: 0, progress: 20 },
      { status: 3, progress: 100 },
      { status: 4, progress: 35 },
    ]),
    { total: 3, completed: 1, stopped: 1, percent: 65 },
  )
  assert.equal(experimentProgress([]).percent, null)
  assert.equal(experimentProgress([{ status: 4, progress: 50 }]).percent, null)
  assert.equal(experimentProgress([{ status: 0, progress: 0 }]).percent, 0)
})

test('completion clips planned work and later edits do not extend the project', () => {
  const done = {
    ...project,
    history: [
      ...project.history,
      ...[15, 18].map((day) => ({
        ...project.history[0]!,
        stage: 'completed' as const,
        time: new Date(2026, 0, day, 20).getTime(),
      })),
    ],
  }
  const rows = [experiment('1', '2026-01-04', '2026-01-31'), experiment('2', '2026-01-16', '2026-01-19')]
  const events = schedule([done], rows, [personal], ownerId)
  assert.deepEqual(
    events.map((e) => e.kind),
    ['personal'],
  )
  assert.equal(projectPeriod(done, rows)?.end, '2026-01-15')
  const stopped = { ...done, history: [...done.history, { ...done.history[0]!, stage: 'stopped' as const }] }
  assert.deepEqual(schedule([stopped], rows, [personal], ownerId), events)
  assert.equal(rows[0]?.end, '2026-01-31')
  const reopened = {
    ...done,
    history: [...done.history, { ...project.history[0]!, stage: 'running' as const }],
  }
  assert.equal(schedule([reopened], rows, [], ownerId).length, 3)
  assert.equal(projectPeriod(reopened, rows)?.end, '2026-01-31')
  assert.equal(projectPeriod(done, [])?.end, '2026-01-15')
})
test('completed experiment ends on its actual completion date, including the last day', () => {
  const row = { ...experiment('1', '2026-01-10', '2026-02-15'), status: 3, completedOn: '2026-01-14' }
  const events = schedule([project], [row, { ...row, id: '2', status: 4, end: '2026-01-10' }], [], ownerId)
  assert.deepEqual(
    events.map((e) => e.kind),
    ['project'],
  )
  assert.deepEqual(
    events.map((e) => e.end),
    ['2026-01-15'],
  )
})

test('calendar ranks project and experiment states together with completed items last', () => {
  const stages = ['running', 'review', 'planning', 'stopped', 'completed'] as const
  const statuses = [1, 2, 0, 4, 3]
  const priorities = stages.map((stage) => calendarPriority({ kind: 'project', stage }))
  assert.deepEqual(
    statuses.map((status) => calendarPriority({ kind: 'experiment', status })),
    priorities,
  )
  assert.ok(calendarPriority({ kind: 'personal' }) < priorities[0]!)
  assert.ok(priorities.every((value, i) => !i || value > priorities[i - 1]!))
})

test('timed experiments use exact local hours and project dates exclude a midnight boundary', () => {
  const e = experiment('timed', '2026-12-24T23:15', '2026-12-25T00:00')
  const item = schedule([project], [e], [], ownerId).find((i) => i.experimentId === e.id)!
  assert.equal(item.allDay, false)
  assert.equal(item.start, e.start)
  assert.equal(item.end, e.end)
  assert.deepEqual(projectPeriod(project, [e]), { start: '2026-12-24', end: '2026-12-24' })
  e.end = '2026-12-25T01:00'
  assert.equal(projectPeriod(project, [e])?.end, '2026-12-25')
})
