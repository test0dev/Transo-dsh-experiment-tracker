import { logSummary } from '../src/client/logSummary.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dayBrief, durationHint, timerOnDay, timerEndsOn, focusWithTimers } from '../src/client/todayModel.ts'
import { localOwner } from '../src/client/members.ts'
import type { Experiment, Project } from '../src/client/projectModel.ts'
import type { Timer } from '../src/client/timerModel.ts'

const ownerId = localOwner.id
const date = '2026-12-21'
const time = new Date(date + 'T12:30').getTime()
const project = {
  id: 'p',
  ownerId,
  name: 'Project',
  history: [{ stage: 'running', time: time - 86400000 }],
} as Project
const exp = {
  id: 'a',
  ownerId,
  name: 'Review',
  project: 'p',
  status: 1,
  progress: 40,
  start: '2026-12-19',
  end: '2026-12-25',
  logs: [{ time, text: 'Checked', ownerId }],
} as Experiment

test('task titles prefill durations without parsing unrelated numbers', () => {
  assert.equal(durationHint('整理报告 25 分钟'), 1500000)
  assert.equal(durationHint('1小时30分钟15秒'), 5415000)
  assert.equal(durationHint('focus 10 min'), 600000)
  assert.equal(durationHint('review 17'), 0)
  assert.equal(durationHint('100 小时'), 0)
})
test('yesterday shows logs, completed tasks and planned events without double counting midnight', () => {
  const event = {
    ownerId,
    id: '1',
    title: 'scheduled',
    start: date + 'T09:00',
    end: date + 'T10:00',
    notes: '',
    allDay: false,
  }
  const rows = dayBrief(
    date,
    -1,
    [project],
    [exp],
    [event, { ...event, start: '2026-12-20T22:00', end: date + 'T00:00' }],
    [{ ownerId, id: 't', title: 'done', completed: date, date }],
    true,
  )
  assert.deepEqual(
    rows.map((r) => r.title),
    ['done', 'Review', 'scheduled'],
  )
  assert.equal(rows[1]?.detail, 'Checked')
})
test('today includes overdue items while tomorrow highlights new work before carryover', () => {
  const rows = [
    exp,
    { ...exp, id: 'b', name: 'Past', end: '2026-12-20' },
    { ...exp, id: 'c', name: 'New', start: date },
  ]
  assert.equal(dayBrief(date, 0, [project], rows, [], [], true)[0]?.label, '已逾期')
  const result = dayBrief(date, 1, [project], rows, [], [], true)
  assert.deepEqual(
    result.map((r) => r.title),
    ['New', 'Review'],
  )
  assert.equal(result[1]?.label, '继续')
})
test('day timers retain active countdowns and omit old finished or paused timers', () => {
  const timer = { deadline: time, changedAt: time, state: 'finished' } as Timer
  assert.ok(timerOnDay(timer, date))
  assert.ok(!timerOnDay(timer, '2026-12-22'))
  assert.ok(!timerOnDay({ ...timer, state: 'paused' }, '2026-12-22'))
  assert.ok(timerOnDay({ ...timer, state: 'running' }, '2026-12-20'))
})

test('focus highlights current events then overdue and open tasks without an experiment schedule', () => {
  const task = { ownerId, id: 't', title: 'Todo', date }
  const meeting = {
    ownerId,
    id: 'm',
    title: 'Meeting',
    start: date + 'T09:00',
    end: date + 'T10:00',
    notes: '',
    allDay: false,
  }
  const tasks = [
    task,
    { ...task, title: 'Past', date: '2026-12-20' },
    { ...task, title: 'Closed', completed: date },
    { ...task, title: 'Future', date: '2026-12-22' },
  ]
  const focus = (time: string) =>
    dayBrief(date, 0, [], [], [meeting], tasks, true, date + time).map((row) => row.title)
  assert.deepEqual(focus('T09:30'), ['Meeting', 'Past', 'Todo'])
  assert.deepEqual(focus('T10:00'), ['Past', 'Todo'])
})

test('focus orders running timers by deadline, merges linked tasks and defers paused timers', () => {
  const tasks = ['paused', 'slow', 'regular'].map((id) => ({ id, title: id, ownerId, date }))
  const rows = dayBrief(date, 0, [], [], [], tasks, true)
  const slow = { ownerId, name: 'slow', todoId: 'slow', deadline: time, state: 'running' } as Timer
  const paused = { ...slow, state: 'paused', todoId: 'paused', deadline: 0 } as Timer
  const fast = { ...slow, name: 'fast', todoId: undefined, deadline: time - 1000 }
  const timers = [paused, slow, fast, { ...fast, ownerId: 'other' }]
  const titles = () => focusWithTimers(rows, timers, true).map((row) => row.title)
  assert.deepEqual(titles(), ['fast', 'slow', 'regular', 'paused'])
  paused.state = 'running'
  paused.deadline = time - 2000
  assert.deepEqual(titles(), ['paused', 'fast', 'slow', 'regular'])
})

test('only exact local deadline day gets a marker, including midnight and completed timers', () => {
  const tomorrow = '2026-12-22'
  const timer = { deadline: new Date(tomorrow + 'T00:00').getTime(), state: 'running' } as Timer
  assert.equal(timerEndsOn(timer, date), false)
  assert.equal(timerEndsOn(timer, tomorrow), true)
  assert.equal(timerEndsOn({ ...timer, state: 'finished' }, tomorrow), true)
  assert.equal(timerEndsOn({ ...timer, state: 'paused' }, tomorrow), false)
  assert.equal(timerEndsOn({ ...timer, state: 'ready' }, tomorrow), false)
})

test('timed experiments become overdue at the scheduled minute', () => {
  const current = { ...exp, start: date + 'T09:00', end: date + 'T10:30' }
  const label = (hour: string) =>
    dayBrief(date, 0, [project], [current], [], [], true, date + 'T' + hour).find((i) => i.title === exp.name)
      ?.label
  assert.equal(label('10:29'), '截止')
  assert.equal(label('10:30'), '已逾期')
})

test('log summaries keep the message and any title inside a timestamp', () => {
  assert.equal(logSummary('[2026-12-25 13:45] WHEY-0004 已完成并归档', 'WHEY-0004'), '已完成并归档')
  assert.equal(logSummary('[2026-12-25 报告复核与完成] 已核对'), '报告复核与完成 · 已核对')
  assert.equal(logSummary('【2026/12/25 08:30:00】核验'), '核验')
  assert.equal(logSummary('[09:00] '), '')
  assert.equal(logSummary('[复核] 计划 12:00 开始'), '[复核] 计划 12:00 开始')
  assert.equal(logSummary('[2026-12-25](notes.md)'), '[2026-12-25](notes.md)')
  assert.equal(logSummary('WHEY-0002 已完成', 'WHEY-0004'), 'WHEY-0002 已完成')
})

test('day brief drops log timestamps without altering the full record', () => {
  const text = '[2026-12-21 12:30] 数据已核对'
  const item = { ...exp, logs: [{ time, text, ownerId }] }
  const rows = dayBrief(date, -1, [project], [item], [], [], true)
  assert.equal(rows[0]?.detail, '数据已核对')
  assert.equal(item.logs[0]?.text, text)
})
