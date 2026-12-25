import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { database } from '../src/host/database.js'
import { databaseName } from '../src/data/keys.ts'
import { projectLabel } from '../src/data/projects.ts'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tracker-db-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return [join(dir, 'protocols.sqlite'), join(dir, databaseName)]
}

test('Database rename preserves committed data, including a WAL database, across restarts', t => {
  const [legacy, file] = fixture(t)
  assert.equal(databaseName, 'exp_tracker.db')
  const old = database(legacy)
  old.open().exec("PRAGMA journal_mode=WAL; INSERT INTO favorites VALUES ('existing')")
  old.close()
  const next = database(file)
  for (let i = 0; i < 2; i++) {
    assert.equal(next.open().prepare('SELECT id FROM favorites').get().id, 'existing')
    assert.equal(existsSync(legacy), false)
    next.close()
  }
})

test('Existing target wins without replacing either database', t => {
  const [legacy, file] = fixture(t)
  const current = database(file)
  current.open().exec("INSERT INTO favorites VALUES ('current')")
  current.close()
  writeFileSync(legacy, 'untouched')
  assert.equal(current.open().prepare('SELECT id FROM favorites').get().id, 'current')
  current.close()
  assert.equal(readFileSync(legacy, 'utf8'), 'untouched')
})

test('Invalid legacy database is never replaced by an empty database', t => {
  const [legacy, file] = fixture(t)
  writeFileSync(legacy, 'invalid database')
  assert.throws(() => database(file).open())
  assert.equal(existsSync(file), false)
  assert.equal(readFileSync(legacy, 'utf8'), 'invalid database')
})

test('Project labels use the business code without exposing an internal identifier', () => {
  const p = { id: '9c3cb2a1-444a-48ce-9c87-319d478bd8d8', name: 'Demo' }
  assert.equal(projectLabel(p), 'Demo')
  assert.equal(projectLabel({ ...p, code: 'WHEY' }), 'Demo · WHEY')
})
