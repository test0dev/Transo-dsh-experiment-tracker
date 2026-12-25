import { existsSync, readdirSync, readFileSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { LabError } from './errors.ts'

export const SCHEMA_VERSION = 1

export const COLLECTIONS = [
  'samples',
  'materials',
  'batches',
  'stock-tx',
  'approvals',
  'equipment',
  'maintenance',
  'usage',
  'reservations',
] as const

export type Collection = (typeof COLLECTIONS)[number]

// The v1 metadata row is also the import receipt. Never re-read old files after commit.
export function migrateLab(db: DatabaseSync, source: string) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS lab_records(kind TEXT NOT NULL,id TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(kind,id))',
  )
  if (db.prepare("SELECT 1 FROM lab_records WHERE kind='meta' AND id='v1'").get()) return
  let current = 'meta.json'
  db.exec('BEGIN IMMEDIATE')
  try {
    if (db.prepare('SELECT 1 FROM lab_records LIMIT 1').get()) throw Error('Missing Lab metadata')
    const insert = db.prepare('INSERT INTO lab_records(kind,id,body) VALUES(?,?,?)')
    const read = (file: string) => {
      current = file
      const path = join(source, file)
      if (!lstatSync(path).isFile()) throw Error('Expected a regular file')
      return readFileSync(path, 'utf8')
    }
    const metaFile = join(source, current)
    if (existsSync(join(source, '.lock'))) throw Error('Lab is busy. Close the old writer and retry.')
    const meta = existsSync(metaFile)
      ? JSON.parse(read(current))
      : { schema: 1, createdAt: new Date().toISOString(), counters: {} }
    if (
      meta?.schema !== SCHEMA_VERSION ||
      !meta.counters ||
      typeof meta.counters !== 'object' ||
      Array.isArray(meta.counters) ||
      Object.values(meta.counters).some((n) => !Number.isSafeInteger(n) || Number(n) < 0)
    )
      throw Error('Invalid or unsupported Lab metadata')
    const advance = (id: string) => {
      const parts = /^([A-Z]+)-(\d+)$/.exec(id)
      if (parts) meta.counters[parts[1]!] = Math.max(meta.counters[parts[1]!] ?? 0, Number(parts[2]))
    }
    for (const kind of [...COLLECTIONS, 'config', 'events']) {
      current = kind
      const dir = join(source, kind)
      if (!existsSync(dir)) continue
      if (!lstatSync(dir).isDirectory()) throw Error('Expected a directory')
      for (const name of readdirSync(dir).sort()) {
        const events = kind === 'events'
        if (!name.endsWith(events ? '.jsonl' : '.json')) continue
        if (!existsSync(metaFile)) throw Error('Missing meta.json')
        const input = read(join(kind, name))
        if (events) {
          for (const line of input.split('\n')) {
            if (!line.trim()) continue
            const e = JSON.parse(line)
            if (!e?.id || typeof e.id !== 'string' || typeof e.ts !== 'string') throw Error('Invalid event')
            insert.run(kind, e.id, line)
          }
        } else {
          const item = JSON.parse(input)
          const id = name.slice(0, -5)
          if (!item || typeof item !== 'object' || Array.isArray(item)) throw Error('Invalid record')
          if (kind === 'config') {
            if (id === 'storage-tree') for (const node of item.nodes) advance(node.id)
          } else {
            if (item.id !== id) throw Error('Record ID does not match filename')
            advance(id)
          }
          insert.run(kind, id, input)
        }
      }
    }
    if (existsSync(join(source, '.lock'))) throw Error('Legacy Lab writer active. Retry after closing it.')
    insert.run('meta', 'v1', JSON.stringify(meta))
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    const reason =
      error instanceof SyntaxError ? 'Invalid JSON' : error instanceof Error ? error.message : String(error)
    throw new LabError('io', `Lab import rolled back (${current}): ${reason}`)
  }
}
