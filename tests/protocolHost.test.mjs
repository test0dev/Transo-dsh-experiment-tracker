import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { protocolRoute } from '../src/host/protocols.js'
import { emptyBody } from '../src/data/protocol/model.ts'

test('protocol host isolates template data, restores favorites and rejects stale saves', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tracker-templates-'))
  const start = () =>
    protocolRoute(join(dir, 'local.sqlite'), new URL('../resources/protocols/', import.meta.url))
  let host = start()
  t.after(() => {
    host.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const call = (payload, query = '') =>
    host.route.fetch(
      new Request(
        'http://localhost' + host.route.path + query,
        payload
          ? {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(payload),
            }
          : {},
      ),
    )
  assert.equal((await call(undefined, '?art=IM-P01')).status, 200)
  assert.equal((await call(undefined, '?art=../catalog')).status, 404)
  const body = emptyBody('Test')
  const create = { op: 'save', id: '', body }
  assert.equal((await call({ ...create, body: {} })).status, 400)
  const saved = await (await call(create)).json()
  assert.equal(saved.revision, 1)
  const update = { ...create, ...saved, body: { ...body, title: 'Updated' } }
  assert.equal((await call(update)).status, 200)
  assert.equal((await call(update)).status, 409)
  assert.equal((await call({ op: 'favorite', id: saved.id, active: true })).status, 200)
  host.close()
  host = start()
  const state = await (await call()).json()
  assert.equal(state.catalog.length, 40)
  assert.equal(state.docs[0].body.title, 'Updated')
  assert.deepEqual(state.favorites, [saved.id])
  const archive = { op: 'archive', id: saved.id, active: true, revision: 2 }
  assert.equal((await call(archive)).status, 200)
  assert.equal((await call({ ...update, revision: 3 })).status, 409)
  assert.equal((await call({ ...archive, active: false, revision: 3 })).status, 200)
  assert.equal((await (await call()).json()).docs[0].archived, false)
  const del = { op: 'delete', id: saved.id, revision: 4 }
  assert.equal((await call({ ...del, revision: 3 })).status, 409)
  assert.equal((await call(del)).status, 200)
  host.close()
  host = start()
  const after = await (await call()).json()
  assert.deepEqual(after.docs, [])
  assert.deepEqual(after.favorites, [])
  assert.equal(after.catalog.length, 40)
  assert.deepEqual(after.retired, ['PR0001'])
  assert.equal((await call({ ...create, body: { ...body, code: 'pr0001' } })).status, 422)
  assert.equal((await call(create)).status, 200)
  assert.equal((await (await call()).json()).docs[0].body.code, 'PR0002')
})

test('legacy protocol numbering, uniqueness across archives, and stable IDs after renumbering', async (t) => {
  const { DatabaseSync } = await import('node:sqlite')
  const dir = mkdtempSync(join(tmpdir(), 'tracker-code-'))
  const file = join(dir, 'old.sqlite')
  const db = new DatabaseSync(file)
  db.exec(
    'CREATE TABLE templates(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,archived INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL,updated INTEGER NOT NULL)',
  )
  const body = emptyBody('Legacy')
  db.prepare('INSERT INTO templates VALUES(?,7,1,?,100)').run('legacy-id', JSON.stringify(body))
  db.close()
  const start = () => protocolRoute(file, new URL('../resources/protocols/', import.meta.url))
  let host = start()
  t.after(() => {
    host.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const call = (payload) =>
    host.route.fetch(
      new Request(
        'http://localhost' + host.route.path,
        payload
          ? {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(payload),
            }
          : {},
      ),
    )
  const list = async () => (await (await call()).json()).docs
  const legacy = (await list())[0]
  assert.equal(legacy.id, 'legacy-id')
  assert.equal(legacy.updated, 100)
  assert.equal(legacy.revision, 7)
  assert.equal(legacy.body.code, 'PR0001')
  const save = (code, id = '', revision = 0) =>
    call({ op: 'save', id, revision, body: { ...body, code } })
  assert.equal((await save('pr0001')).status, 422)
  assert.equal((await save('BC-P02')).status, 400)
  assert.equal((await save('abc123')).status, 400)
  const created = await (await save('abc0123')).json()
  assert.equal((await list())[0].body.code, 'ABC0123')
  assert.equal((await save('PR0001', created.id, 1)).status, 422)
  assert.equal((await save('x0002', created.id, 1)).status, 200)
  assert.equal((await save('ABC0123')).status, 422)
  host.close()
  host = start()
  const docs = await list()
  assert.equal(docs.find((d) => d.id === created.id).body.code, 'X0002')
  assert.equal(docs.find((d) => d.id === legacy.id).body.code, 'PR0001')
})
