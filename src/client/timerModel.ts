import type { Owned } from './members.ts'

export type TimerConfig = {
  name: string
  experimentId?: string
  todoId?: string
  duration: number
  sound: boolean
  webhook?: string
}
export type Timer = TimerConfig &
  Owned & {
    id: string
    runId: string
    state: 'running' | 'paused' | 'ready' | 'finished'
    remaining: number
    deadline: number
    changedAt?: number
    acknowledged?: boolean
    soundFailed?: boolean
    attemptAt?: number
    delivery?: 'sending' | 'sent' | 'failed'
  }

export function remaining(timer: Timer, now: number) {
  return timer.state === 'running' ? Math.max(0, timer.deadline - now) : timer.remaining
}
export function clockText(ms: number) {
  const n = Math.ceil(ms / 1000)
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((v) => String(v).padStart(2, '0'))
    .join(':')
}

export function transition(
  t: Timer,
  action: 'pause' | 'start' | 'reset' | 'finish' | 'ack',
  now: number,
): Timer {
  if (action === 'ack') return { ...t, acknowledged: true }
  if (action === 'pause' && t.state === 'running' && t.deadline > now)
    return { ...t, state: 'paused', changedAt: now, remaining: remaining(t, now), deadline: 0 }
  if (action === 'finish' && t.state === 'running' && t.deadline <= now)
    return {
      ...t,
      state: 'finished',
      remaining: 0,
      attemptAt: t.webhook ? now : undefined,
      delivery: t.webhook ? 'sending' : undefined,
    }
  if (action === 'reset' || (action === 'start' && t.state !== 'running')) {
    const ms = action === 'start' && t.state === 'paused' ? t.remaining : t.duration
    return {
      ...t,
      state: action === 'reset' ? 'ready' : 'running',
      deadline: action === 'reset' ? 0 : now + ms,
      remaining: ms,
      changedAt: now,
      runId: crypto.randomUUID(),
      delivery: undefined,
      attemptAt: undefined,
      acknowledged: false,
      soundFailed: false,
    }
  }
  return t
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

export async function sendWebhook(t: Timer) {
  if (!t.webhook || !validEndpoint(t.webhook) || t.state !== 'finished') return false
  try {
    const res = await fetch(t.webhook, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'timer.finished',
        eventId: t.runId,
        timerId: t.id,
        name: t.name,
        experimentId: t.experimentId ?? null,
        durationSeconds: t.duration / 1000,
        finishedAt: new Date(t.deadline).toISOString(),
      }),
      signal: AbortSignal.timeout(10000),
    })
    return res.ok
  } catch {
    return false
  }
}
