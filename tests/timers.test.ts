import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clockText,
  remaining,
  transition,
  validEndpoint,
  isTimer,
  sendWebhook,
  type Timer,
} from '../src/client/timerModel.ts'

const timer: Timer = {
  ownerId: 'local-owner',
  id: 'A',
  name: 'A',
  duration: 10000,
  remaining: 10000,
  state: 'ready',
  deadline: 0,
  sound: true,
  runId: '',
  experimentId: 'E1',
  webhook: 'https://example.invalid/hook?token=secret',
}
test('pause and resume preserve remaining time independently', () => {
  const a = transition(timer, 'start', 100)
  const b = transition({ ...timer, id: 'B' }, 'start', 200)
  const paused = transition(a, 'pause', 1100)
  assert.equal(remaining(paused, 15000), 9000)
  assert.equal(transition(b, 'finish', 15000).state, 'finished')
  const resumed = transition(paused, 'start', 20000)
  assert.equal(resumed.deadline, 29000)
  assert.equal(transition(resumed, 'reset', 20001).remaining, 10000)
  assert.equal(clockText(3600001), '01:00:01')
})
test('recovered overdue timer claims expiry once and restart clears delivery', () => {
  const running = transition(timer, 'start', 0)
  assert.equal(transition(running, 'finish', 9999), running)
  const done = transition(JSON.parse(JSON.stringify(running)), 'finish', 15000)
  assert.equal(done.deadline, 10000)
  assert.equal(done.delivery, 'sending')
  assert.equal(transition(done, 'finish', 16000), done)
  const next = transition(transition(done, 'ack', 16000), 'start', 17000)
  assert.equal(next.acknowledged, false)
  assert.notEqual(next.runId, done.runId)
  assert.equal(next.delivery, undefined)
})
test('reject invalid storage, credentials and insecure remote webhook URLs', () => {
  assert.ok(isTimer(timer))
  assert.ok(!isTimer({ ...timer, duration: 0 }))
  assert.ok(!isTimer({ ...timer, webhook: 'file:///tmp/a' }))
  assert.ok(!validEndpoint('https://user:pass@example.invalid'))
  assert.ok(!validEndpoint('http://example.invalid'))
  assert.ok(validEndpoint('http://127.0.0.1:8000/hook'))
})
test('webhook retry reuses the event ID and excludes the URL and private fields', async (t) => {
  const done = transition(transition(timer, 'start', 0), 'finish', 15000)
  const calls: RequestInit[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, opts: RequestInit) => {
    calls.push(opts)
    return new Response(null, { status: calls.length === 1 ? 503 : 204 })
  })
  assert.equal(await sendWebhook(timer), false)
  assert.equal(await sendWebhook(done), false)
  assert.equal(await sendWebhook(done), true)
  assert.equal(calls.length, 2)
  assert.equal(calls[0]?.body, calls[1]?.body)
  assert.equal(calls[0]?.credentials, 'omit')
  assert.equal(calls[0]?.redirect, 'error')
  assert.deepEqual(JSON.parse(String(calls[0]?.body)), {
    event: 'timer.finished',
    eventId: done.runId,
    timerId: 'A',
    name: 'A',
    experimentId: 'E1',
    durationSeconds: 10,
    finishedAt: '1970-01-01T00:00:10.000Z',
  })
})
