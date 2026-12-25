import { migrateTrackerCodes } from './trackerCodes.js'
import { DatabaseSync } from 'node:sqlite'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { mkdirSync } from 'node:fs'
import { normalizeCode, validCode, protocolCodeAllocator } from '../data/designCode.ts'

export const trackerDirectory = join(homedir(), '.transo', 'experiment-tracker')

// Backfill once inside a write transaction. Preserve IDs, revision counters and timestamps.
function migrateCodes(db) {
  db.exec('BEGIN IMMEDIATE')
  try {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='protocol_code'").get()) {
      const rows = db
        .prepare("SELECT id,json_extract(body,'$.code') AS code FROM templates ORDER BY rowid")
        .all()
      const reserved = new Set()
      const pending = []
      for (const row of rows) {
        const code = typeof row.code === 'string' ? normalizeCode(row.code) : ''
        if (!validCode(code) || reserved.has(code)) pending.push(row.id)
        else {
          reserved.add(code)
          if (code !== row.code)
            db.prepare("UPDATE templates SET body=json_set(body,'$.code',?) WHERE id=?").run(code, row.id)
        }
      }
      const next = protocolCodeAllocator(reserved)
      const write = db.prepare("UPDATE templates SET body=json_set(body,'$.code',?) WHERE id=?")
      for (const id of pending) write.run(next(), id)
      db.exec("CREATE UNIQUE INDEX protocol_code ON templates(json_extract(body,'$.code') COLLATE NOCASE)")
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

// Keep the original filename so existing templates, favorites and revisions stay in place.
export function database(file = join(trackerDirectory, 'protocols.sqlite')) {
  let db
  function open() {
    if (db) return db
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const connection = new DatabaseSync(file)
    try {
      connection.exec(`
        PRAGMA busy_timeout=4000;
        CREATE TABLE IF NOT EXISTS tracker_data(key TEXT PRIMARY KEY, body TEXT NOT NULL);

        CREATE TABLE IF NOT EXISTS retired_codes(
          kind TEXT NOT NULL, code TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY(kind,code)
        );
        CREATE TABLE IF NOT EXISTS tracker_imports(key TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS templates(
          id TEXT PRIMARY KEY, revision INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
          body TEXT NOT NULL, updated INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS favorites(id TEXT PRIMARY KEY);
        CREATE TRIGGER IF NOT EXISTS clear_template_favorite AFTER DELETE ON templates
        BEGIN DELETE FROM favorites WHERE id=OLD.id; END;
      `)
      migrateCodes(connection)
      migrateTrackerCodes(connection)
      db = connection
      return db
    } catch (error) {
      connection.close()
      throw error
    }
  }
  return {
    open,
    close() {
      db?.close()
      db = undefined
    },
  }
}
