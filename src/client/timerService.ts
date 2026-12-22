import { stores } from '../data/storage.ts'
import { timerKey as key } from '../data/keys.ts'
import { canUseLocal } from '../data/access.ts'
import { localOwner } from './members.ts'
import { transition, isTimer, sendWebhook, type Timer, type TimerConfig } from './timerModel.ts'

const listeners = new Set<() => void>()
let timers: Timer[] = []
let audio: AudioContext | undefined
let wake: number | undefined
let started = false
let storageFailed = false

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export const snapshot = () => timers
export const unavailable = () => storageFailed

function notify() {
  for (const fn of listeners) fn()
  window.clearTimeout(wake)
  const next = timers
    .filter((t) => t.state === 'running' && t.ownerId === localOwner.id)
    .map((t) => t.deadline)
  if (next.length && started && !storageFailed)
    wake = window.setTimeout(expire, Math.min(60000, Math.max(0, Math.min(...next) - Date.now())))
}

function read() {
  const data: unknown = JSON.parse(stores.timers.raw() ?? '[]')
  if (!Array.isArray(data) || !data.every(isTimer)) throw new Error('Invalid timers')
  return data as Timer[]
}

function sync() {
  try {
    timers = read()
    storageFailed = false
  } catch {
    storageFailed = true
  }
  notify()
}

// Claim an expiry in storage before notifying, including when two windows wake up together.
async function commit(edit: (rows: Timer[]) => Timer[]) {
  function write() {
    const rows = read()
    const next = edit(rows)
    if (next !== rows) stores.timers.write(next)
    timers = next
    storageFailed = false
  }
  try {
    if (navigator.locks) await navigator.locks.request(key, write)
    else write()
    return true
  } catch {
    storageFailed = true
    return false
  } finally {
    notify()
  }
}

export async function enableSound() {
  try {
    if (!audio || audio.state === 'closed') audio = new AudioContext()
    if (audio.state !== 'running') await audio.resume()
    return audio.state === 'running'
  } catch {
    return false
  }
}
export function chime() {
  if (!audio || audio.state !== 'running') return false
  const ctx = audio
  for (const [i, hz] of [659, 880, 988, 659, 880, 988].entries()) {
    const start = ctx.currentTime + i * 0.22 + (i >= 3 ? 0.25 : 0)
    const tone = ctx.createOscillator()
    const gain = ctx.createGain()
    tone.frequency.value = hz
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.14, start + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.33)
    tone.connect(gain).connect(ctx.destination)
    tone.start(start)
    tone.stop(start + 0.34)
  }
  return true
}
function update(t: Timer, edit: (item: Timer) => Timer) {
  return commit((rows) =>
    rows.map((item) =>
      item.id === t.id && item.runId === t.runId && canUseLocal(item, localOwner.id, 'write')
        ? edit(item)
        : item,
    ),
  )
}
async function deliver(t: Timer) {
  const ok = await sendWebhook(t)
  await update(t, (item) => ({ ...item, delivery: ok ? 'sent' : 'failed' }))
}
const resending = new Set<string>()
export async function retry(t: Timer) {
  if (
    !canUseLocal(t, localOwner.id, 'write') ||
    t.state !== 'finished' ||
    !t.webhook ||
    resending.has(t.runId)
  )
    return
  resending.add(t.runId)
  try {
    let claimed = false
    const ok = await update(t, (item) => {
      if (item.delivery === 'sent' || item.state !== 'finished') return item
      if (item.delivery === 'sending' && Date.now() - (item.attemptAt ?? 0) < 15000) return item
      claimed = true
      return { ...item, delivery: 'sending', attemptAt: Date.now() }
    })
    if (ok && claimed) await deliver(t)
  } finally {
    resending.delete(t.runId)
  }
}

async function expire() {
  const due: Timer[] = []
  const ok = await commit((rows) => {
    const now = Date.now()
    const next = rows.map((t) => {
      if (t.ownerId !== localOwner.id) return t
      const finished = transition(t, 'finish', now)
      if (finished !== t) due.push(finished)
      return finished
    })
    return due.length ? next : rows
  })
  if (!ok) return
  let audible = false
  if (due.some((t) => t.sound)) {
    try {
      audible = chime()
    } catch {
      /* Webhook delivery is independent of the audio device. */
    }
  }
  for (const t of due) {
    if (t.sound && !audible) void update(t, (item) => ({ ...item, soundFailed: true }))
    if (t.webhook) void deliver(t)
  }
}

function storage(e: StorageEvent) {
  if (e.key === key || e.key === null) sync()
}
function unlock() {
  if (timers.some((t) => t.state === 'running' && t.sound)) void enableSound()
}
export function startTimers() {
  if (started) return
  started = true
  sync()
  window.addEventListener('storage', storage)
  window.addEventListener('pageshow', sync)
  document.addEventListener('visibilitychange', sync)
  document.addEventListener('pointerdown', unlock)
  document.addEventListener('keydown', unlock)
}
export function stopTimers() {
  started = false
  window.clearTimeout(wake)
  window.removeEventListener('storage', storage)
  window.removeEventListener('pageshow', sync)
  document.removeEventListener('visibilitychange', sync)
  document.removeEventListener('pointerdown', unlock)
  document.removeEventListener('keydown', unlock)
  void audio?.close()
  audio = undefined
}
export function addTimer(config: TimerConfig) {
  if (config.sound) void enableSound()
  const timer: Timer = {
    ...config,
    ownerId: localOwner.id,
    id: crypto.randomUUID(),
    runId: '',
    deadline: 0,
    state: 'ready',
    remaining: config.duration,
  }
  if (!isTimer(timer)) return Promise.resolve(false)
  return commit((rows) => [transition(timer, 'start', Date.now()), ...rows])
}
export function control(t: Timer, action: Parameters<typeof transition>[1] | 'delete') {
  if (!canUseLocal(t, localOwner.id, 'write')) return Promise.resolve(false)
  if (action === 'start' && t.sound) void enableSound()
  if (action === 'delete')
    return commit((rows) =>
      rows.filter(
        (row) => row.id !== t.id || row.runId !== t.runId || !canUseLocal(row, localOwner.id, 'write'),
      ),
    )
  return update(t, (item) => transition(item, action, Date.now()))
}
