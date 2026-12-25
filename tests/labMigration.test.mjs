import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { openLab, tempLab, call, callErr } from './labHelpers.mjs'
import { trackerService } from '../src/host/service.js'
import { repository } from '../src/host/repository.js'
import { todoKey, timerKey, designKey, experimentPrefix } from '../src/data/keys.ts'
import { initial } from '../src/client/design/model.ts'

test('Lab import is all-or-nothing, retryable and independent of the source after restart', async (t) => {
  const host = tempLab()
  t.after(host.cleanup)
  const { dir, ctx, protocols } = host
  const write = (file, value) => writeFileSync(join(dir, file), JSON.stringify(value))
  for (const name of ['samples', 'config', 'events']) mkdirSync(join(dir, name))
  write('meta.json', { schema: 1, counters: { SMP: 42 } })
  const sample = {
    id: 'SMP-000020',
    barcode: 'old',
    status: 'registered',
    type: 'general',
    name: 'Original',
    fields: {},
    tags: [],
    updatedAt: '2026-01-01',
  }
  write('samples/SMP-000020.json', sample)
  write('config/people.json', { people: ['Li'] })
  const events = join(dir, 'events/2026-01.jsonl')
  writeFileSync(events, 'broken')
  const err = await callErr(ctx, 'schema')
  assert.match(err.message, /rolled back.*2026-01.jsonl/)
  assert.equal(protocols.open().prepare('SELECT COUNT(*) n FROM lab_records').get().n, 0)
  writeFileSync(
    events,
    '{"id":"old","ts":"2026-01-01","action":"register","entity":"sample","entityId":"SMP-000020"}\n',
  )
  const exported = await call(ctx, 'export')
  assert.deepEqual(exported.data.samples, [sample])
  assert.equal(exported.events[0].id, 'old')
  assert.deepEqual(exported.configs.people.people, ['Li'])
  const created = await call(ctx, 'samples.create', { name: 'Test' })
  assert.equal(created.items[0].id, 'SMP-000043')
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'meta.json'))).counters, { SMP: 42 })
  await call(ctx, 'config.set', { name: 'people', value: { people: ['Updated'] } })
  host.close()
  writeFileSync(events, 'not read on restart')
  const reopened = openLab(dir)
  t.after(reopened.close)
  assert.deepEqual(await call(reopened.ctx, 'config.get', { name: 'people' }), { people: ['Updated'] })
  assert.equal((await call(reopened.ctx, 'samples.list')).total, 2)
})

test('combined maintenance checks tracker relationships, repairs balances, exports without notification addresses', async (t) => {
  const host = tempLab()
  t.after(host.cleanup)
  const { ctx, protocols, lab } = host
  const service = trackerService(protocols, lab, {
    base: host.dir,
    registry: () => ({
      create: async (path) => ({ id: 'workspace', path }),
    }),
  })
  lab.store.listeners.add(service.invalidate)
  const p = await service.mutate('create', { entity: 'project', title: 'Tracker' })
  const e = service.mutate('create', {
    entity: 'experiment',
    start: '2026-12-24T09:00',
    end: '2026-12-24T10:00',
    title: 'Review',
    projectId: p.id,
  })
  service.mutate('append_log', { ...e, text: 'Note' })
  const repo = repository(protocols.open)
  const timer = {
    ownerId: 'local-owner',
    id: 'timer',
    runId: 'r',
    deadline: 0,
    remaining: 1,
    duration: 1,
    state: 'ready',
    sound: false,
    name: 'Countdown',
    webhook: 'https://example.invalid/private',
  }
  repo.write({ [timerKey]: JSON.stringify([timer]), [designKey]: JSON.stringify(initial(true)) })
  assert.equal(service.lookup('widget', 'material').length, 0)
  const mat = await call(ctx, 'materials.create', { code: 'XYZ', name: 'Widget', baseUnit: 'unit' })
  assert.equal(service.lookup('widget', 'material').length, 1)
  const { batch } = await call(ctx, 'batches.receive', { material: mat.id, lotNo: 'one', qty: 7 })
  assert.equal(service.lookup(batch.id, 'batch')[0].summary.materialId, mat.id)
  const db = protocols.open()
  db.prepare("UPDATE lab_records SET body=json_set(body,'$.qty',1) WHERE kind='batches' AND id=?").run(
    batch.id,
  )
  const check = await call(ctx, 'doctor')
  assert.equal(check.ok, false)
  assert.equal(check.counts.logs, 1)
  assert.equal(check.counts.timers, 1)
  assert.equal(check.counts.designs, 5)
  const dump = await call(ctx, 'export')
  assert.equal(dump.data.batches[0].qty, 1)
  assert.equal(dump.tracker.data[experimentPrefix + e.id].logs[0].text, 'Note')
  assert.equal(JSON.stringify(dump).includes('example.invalid'), false)
  const repair = await call(ctx, 'doctor', { fix: true })
  assert.ok(repair.issues.some((i) => i.check === 'batch-balance' && i.fixed))
  assert.equal((await call(ctx, 'export')).data.batches[0].qty, 7)
  assert.equal((await call(ctx, 'doctor')).ok, true)
  db.prepare('INSERT INTO tracker_data VALUES(?,?)').run(todoKey, 'bad-json')
  db.prepare("UPDATE tracker_data SET body=json_set(body,'$.project','missing') WHERE key=?").run(
    experimentPrefix + e.id,
  )
  const bad = await call(ctx, 'doctor', { fix: true })
  assert.equal(bad.ok, false)
  assert.ok(bad.issues.some((i) => i.check === 'experiment-project'))
  assert.ok(bad.issues.some((i) => i.check === 'record'))
  assert.equal(repo.read(todoKey), 'bad-json')
})

test('one command rollback keeps allocation counters and event history consistent', async (t) => {
  const host = tempLab()
  t.after(host.cleanup)
  await call(host.ctx, 'schema')
  const db = host.protocols.open()
  db.exec(
    "CREATE TRIGGER fail_event BEFORE INSERT ON lab_records WHEN NEW.kind='events' BEGIN SELECT RAISE(ABORT,'test');END",
  )
  await callErr(host.ctx, 'samples.create', { name: 'Failed' })
  assert.equal((await call(host.ctx, 'samples.list')).total, 0)
  db.exec('DROP TRIGGER fail_event')
  const items = await Promise.all(['a', 'b'].map((name) => call(host.ctx, 'samples.create', { name })))
  assert.deepEqual(
    items.map((r) => r.items[0].id),
    ['SMP-000001', 'SMP-000002'],
  )
  assert.equal((await call(host.ctx, 'events.list')).items.length, 2)
})
