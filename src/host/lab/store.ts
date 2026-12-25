import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { LabEvent, LabRecord } from '../../data/lab.ts'
import { migrateLab } from './migration.ts'

export { COLLECTIONS, SCHEMA_VERSION } from './migration.ts'
import type { Collection } from './migration.ts'

export interface EventQuery {
  entity?: string | undefined
  entityId?: string | undefined
  action?: string | undefined
  operator?: string | undefined
  since?: string | undefined
  until?: string | undefined
  limit?: number | undefined
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function stamp<T extends object>(operator: string, extra: T & { id: string }): T & LabRecord {
  const ts = nowIso()
  return { ...extra, createdAt: ts, updatedAt: ts, createdBy: operator }
}

export function touch<T extends { updatedAt: string }>(rec: T): T {
  rec.updatedAt = nowIso()
  return rec
}

// Commands use the existing Lab contract; all data lives in Tracker's SQLite file.
export class LabStore {
  readonly dir: string
  private readonly open: () => DatabaseSync
  private readonly source: string
  private ready = false
  private tail: Promise<unknown> = Promise.resolve()
  readonly listeners = new Set<() => void>()

  constructor(open: () => DatabaseSync, dir: string, source: string) {
    this.open = open
    this.dir = dir
    this.source = source
  }

  init() {
    if (this.ready) return
    migrateLab(this.open(), this.source)
    this.ready = true
  }

  // Serialize the asynchronous command handlers, including reads between writes.
  run<T>(command: () => Promise<T>) {
    const next = this.tail.then(command)
    this.tail = next.catch(() => {})
    return next
  }

  async tx<T>(command: () => Promise<T>) {
    const db = this.open()
    db.exec('BEGIN IMMEDIATE')
    let result: T
    try {
      result = await command()
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    for (const fn of this.listeners) fn()
    return result
  }

  private read(kind: string, id: string) {
    const row = this.open().prepare('SELECT body FROM lab_records WHERE kind=? AND id=?').get(kind, id)
    return row ? JSON.parse(String(row.body)) : undefined
  }

  private write(kind: string, id: string, value: unknown) {
    this.open()
      .prepare('INSERT INTO lab_records VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body')
      .run(kind, id, JSON.stringify(value))
  }

  async get<T extends { id: string }>(kind: Collection, id: string): Promise<T | undefined> {
    return this.read(kind, id)
  }

  async list<T extends { id: string }>(kind: Collection): Promise<T[]> {
    return this.open()
      .prepare('SELECT body FROM lab_records WHERE kind=? ORDER BY id')
      .all(kind)
      .map((row) => JSON.parse(String(row.body)))
  }

  async put<T extends { id: string }>(kind: Collection, record: T) {
    this.write(kind, record.id, record)
    return record
  }

  async counters(): Promise<Record<string, number>> {
    return this.read('meta', 'v1').counters
  }

  async newId(prefix: string, width: number) {
    const meta = this.read('meta', 'v1')
    const next = (meta.counters[prefix] ?? 0) + 1
    meta.counters[prefix] = next
    this.write('meta', 'v1', meta)
    return prefix + '-' + String(next).padStart(width, '0')
  }

  async getConfig<T>(name: string, fallback: T): Promise<T> {
    return this.read('config', name) ?? fallback
  }

  async setConfig(name: string, value: unknown) {
    this.write('config', name, value)
  }

  async appendEvent(input: Omit<LabEvent, 'id' | 'ts'> & { ts?: string }): Promise<LabEvent> {
    const event = { ...input, id: 'EV-' + randomUUID(), ts: input.ts ?? nowIso() }
    this.write('events', event.id, event)
    return event
  }

  async queryEvents(q: EventQuery = {}): Promise<LabEvent[]> {
    const events: LabEvent[] = this.open()
      .prepare(
        "SELECT body FROM lab_records WHERE kind='events' ORDER BY json_extract(body,'$.ts') DESC,rowid DESC",
      )
      .all()
      .map((row) => JSON.parse(String(row.body)))
    return events
      .filter(
        (ev) =>
          (q.entity === undefined || ev.entity === q.entity) &&
          (q.entityId === undefined || ev.entityId === q.entityId) &&
          (q.action === undefined || ev.action === q.action) &&
          (q.operator === undefined || ev.operator === q.operator) &&
          (q.since === undefined || ev.ts >= q.since) &&
          (q.until === undefined || ev.ts <= q.until),
      )
      .slice(0, q.limit ?? 200)
  }
}
