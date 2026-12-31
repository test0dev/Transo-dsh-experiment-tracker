import { initial } from './designFixtures.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  realpathSync,
  rmSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  symlinkSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { designCsv } from '../src/client/design/designCsv.ts'
import { moveMarks, erase, patchWells, assign } from '../src/client/design/model.ts'
import { readDesign, encodeDesign } from '../src/data/designFile.ts'
import { designKey, projectPrefix, experimentPrefix } from '../src/data/keys.ts'
import { protocolRoute } from '../src/host/protocols.js'
import { repository } from '../src/host/repository.js'
import { inspectDesigns } from '../src/host/designFiles.js'
import { exportTracker } from '../src/host/maintenance.js'
import { trackerService } from '../src/host/service.js'
import { deleteExperiment } from '../src/host/deleteExperiment.js'
import { newExperiment } from '../src/data/projects.ts'
import { containingFolderAction, fileActions } from '../src/client/fileActions.ts'

function setup(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'design-')))
  const protocols = protocolRoute(join(root, 'protocols.sqlite'))
  const db = protocols.open()
  t.after(() => {
    protocols.close()
    rmSync(root, { recursive: true, force: true })
  })
  const registry = { get: (id) => (id === 'w' ? { path: join(root, 'workspace') } : undefined) }
  const repo = repository(protocols.open, () => registry)
  return { db, root, protocols, repo, registry, read: () => JSON.parse(repo.read(designKey) ?? '[]') }
}
test('versioned assets and old JSON exports share the design validator', () => {
  for (const d of initial(true).filter((d) => d.kind !== 'doc')) {
    const path = 'preview.' + d.kind
    const text = encodeDesign(d)
    assert.deepEqual(readDesign(text, path), { ...d, created: d.updated })
    assert.equal(encodeDesign(readDesign(JSON.stringify({ ...d, schemaVersion: 1 }), path)), text)
    assert.throws(() => readDesign(text, 'wrong.' + (d.kind === 'gel' ? 'plate' : 'gel')))
    assert.throws(() => readDesign(text.replace('"version": 1', '"version": 2'), path), /version/)
    assert.throws(() => readDesign('{', path))
  }
})
test('migration verifies all files, preserves same-name assets and retries after rollback', (t) => {
  const { root, db, repo, read } = setup(t)
  const designs = initial(true)
  const dir = join(root, 'designs')
  mkdirSync(dir)
  const existing = join(dir, designs[0].name + '.plate')
  writeFileSync(existing, 'other file')
  const raw = JSON.stringify(designs)
  db.prepare('INSERT INTO tracker_data VALUES(?,?)').run(designKey, raw)
  db.exec("CREATE TRIGGER stop BEFORE INSERT ON tracker_data BEGIN SELECT RAISE(ABORT,'stop'); END")
  assert.equal(repo.read(designKey), raw)
  assert.equal(readdirSync(dir).length, 1)
  db.exec('DROP TRIGGER stop')
  const migrated = read()
  assert.deepEqual(
    migrated.map(({ file, created, ...d }) => d),
    designs,
  )
  assert.equal(readFileSync(existing, 'utf8'), 'other file')
  assert.doesNotMatch(
    db.prepare('SELECT body FROM tracker_data WHERE key=?').get(designKey).body,
    /"notes"|"marks"/,
  )
  assert.deepEqual(exportTracker(db).data[designKey], migrated)
  assert.deepEqual(read(), migrated)
  assert.equal(readdirSync(dir).length, 6)
  const first = join(root, migrated[0].file.path)
  const before = repo.read(designKey)
  migrated[0].name = 'renamed'
  assert.throws(() => repo.write({ [designKey]: JSON.stringify(migrated), bad: 'null' }, false, before))
  assert(existsSync(first))
  repo.write({ [designKey]: JSON.stringify(migrated) }, false, before)
  assert(!existsSync(first))
  assert(existsSync(join(dir, 'renamed.plate')))
  const updated = repo.read(designKey)
  repo.write({ [designKey]: '[]' }, false, updated)
  assert.deepEqual(read(), [])
  assert.equal(readdirSync(dir).length, 1)
})
test('Agent files are discoverable by native tools and MiniSearch, bad files cannot replace good files', (t) => {
  const { db, protocols, root, repo, read } = setup(t)
  const dir = join(root, 'designs')
  mkdirSync(dir)
  const d = initial(true)[0]
  const path = join(dir, 'new.plate')
  writeFileSync(path, encodeDesign(d))
  const service = trackerService(protocols)
  assert.equal(service.lookup('', 'design', d.id)[0].record.file.path, 'designs/new.plate')
  const before = repo.read(designKey)
  writeFileSync(path, encodeDesign({ ...d, notes: 'ExternalChange' }))
  assert.equal(service.lookup('ExternalChange', 'design').length, 1)
  assert.throws(() => repo.write({ [designKey]: '[]' }, false, before), /conflict/)
  renameSync(path, join(dir, 'moved.plate'))
  assert.equal(read()[0].file.path, 'designs/moved.plate')
  symlinkSync(join(dir, 'moved.plate'), join(dir, 'link.plate'))
  writeFileSync(join(dir, 'invalid.gel'), '{}')
  assert.equal(inspectDesigns(db).issues.length, 2)
  assert.equal(read().length, 1)
  writeFileSync(path, encodeDesign(d))
  assert.equal(read().length, 0)
  assert.equal(readFileSync(path, 'utf8'), encodeDesign(d))
})
test('workspace designs use bound locations, survive retirement or follow explicit cleanup', (t) => {
  const { root, registry, repo, read, db } = setup(t)
  const path = join(root, 'workspace')
  mkdirSync(path)
  const ownerId = 'local-owner'
  const p = {
    ownerId,
    id: 'p',
    name: 'Test',
    path,
    intro: '',
    workspaceId: 'w',
    code: 'ABCD',
    history: [{ ownerId, stage: 'running', time: 42, files: [], evidence: [], conclusion: '' }],
  }
  repo.write({ [projectPrefix() + p.id]: JSON.stringify(p) })
  for (const removeOutputs of [false, true]) {
    const id = crypto.randomUUID()
    const experiment = {
      ...newExperiment(p.id, 'experiment', '', id),
      start: '2026-12-24T09:00',
      end: '2026-12-24T10:30',
    }
    const key = experimentPrefix + id
    repo.write({ [key]: JSON.stringify(experiment) })
    const expected = repo.read(key)
    const { code } = JSON.parse(expected)
    const design = {
      ...initial(true)[0],
      id: crypto.randomUUID(),
      file: { projectId: p.id, experimentId: id, path: '../../escape' },
    }
    const prior = repo.read(designKey)
    repo.write({ [designKey]: JSON.stringify([...read(), design]) }, false, prior)
    const file = read().find((d) => d.id === design.id).file
    assert.equal(file.path, 'experiments/' + code + '/designs/' + design.name + '.plate')
    deleteExperiment(db, { id, confirmation: code, expected, removeOutputs, designs: [file.path] }, registry)
    assert.equal(existsSync(join(path, file.path)), !removeOutputs)
    assert.equal(
      read().some((d) => d.id === design.id),
      !removeOutputs,
    )
    assert.deepEqual(inspectDesigns(db, registry).issues, [])
  }
  symlinkSync(root, join(path, 'designs'))
  const d = { ...initial(true)[1], file: { projectId: 'p', path: '' } }
  assert.throws(() => repo.write({ [designKey]: JSON.stringify([d]) }), /conflict/)
})
test('project design files stay inline and only Markdown editing opens the sidebar', async () => {
  let opened
  const services = {
    uiWorkspace: {},
    uiSession: { adapter: { current: { getSnapshot: () => ({ key: 's' }) } } },
    workspaces: {
      list: { getSnapshot: () => ({ items: [{ workspaceId: 'w', path: '/root', sessionIds: ['s'] }] }) },
    },
    sidebarRightTabs: { get: () => true },
    sidebarRight: {
      openResource: (...args) => {
        opened = args
      },
    },
    layout: { selectPanel: () => {} },
  }
  const actions = fileActions({ get: (name) => services[name] })
  for (const ext of ['plate', 'gel', 'flow']) {
    assert.equal(await actions.edit('/root', 'designs/one #1.' + ext, false, 'w'), 'unavailable')
    assert.equal(opened, undefined)
  }
  assert.equal(await actions.edit('/root', 'one #1.md', false, 'w'), 'opened')
  assert.deepEqual(opened, [
    'dsh-resource://file/session/s//root/one%20%231.md',
    { kind: 'transo-markdown-editor' },
  ])
  assert.equal(await actions.edit('/elsewhere', 'two.markdown', false), 'workspace-required')
})

test('design editors open the parent folder only for absolute files', async () => {
  const opened = []
  const open = async (path) => {
    opened.push(path)
    return true
  }
  for (const path of ['/root/designs/demo.plate', '/root.gel', 'C:/demo.flow']) {
    await containingFolderAction(path, open)()
  }
  assert.deepEqual(opened, ['/root/designs', '/', 'C:/'])
  assert.equal(containingFolderAction('demo.plate', open), undefined)
})
test('existing attachment paths follow external design renames inside a bound project', (t) => {
  const { root, repo, read } = setup(t)
  const path = join(root, 'workspace')
  mkdirSync(join(path, 'designs'), { recursive: true })
  const ownerId = 'local-owner'
  const p = {
    ownerId,
    id: 'p',
    name: 'Project',
    path,
    intro: '',
    workspaceId: 'w',
    code: 'ABCD',
    history: [
      { ownerId, stage: 'running', time: 42, files: ['designs/a.plate'], evidence: [], conclusion: '' },
    ],
  }
  assert.throws(() => repo.write({ [projectPrefix() + p.id]: JSON.stringify(p) }), /Unknown output/)
  writeFileSync(join(path, 'designs/a.plate'), encodeDesign(initial(true)[0]))
  repo.write({ [projectPrefix() + p.id]: JSON.stringify(p) })
  const e = {
    ...newExperiment(p.id, 'experiment', '', 'e'),
    files: ['designs/a.plate'],
    start: '2026-12-24T09:00',
    end: '2026-12-24T10:30',
  }
  repo.write({ [experimentPrefix + e.id]: JSON.stringify(e) })
  assert.equal(read()[0].file.path, 'designs/a.plate')
  renameSync(join(path, 'designs/a.plate'), join(path, 'designs/b.plate'))
  assert.equal(read()[0].file.path, 'designs/b.plate')
  assert.deepEqual(JSON.parse(repo.read(experimentPrefix + e.id)).files, ['designs/b.plate'])
  assert.deepEqual(JSON.parse(repo.read(projectPrefix() + p.id)).history[0].files, ['designs/b.plate'])
})

test('plate readings survive file round trips, annotation changes and moves', () => {
  const plate = initial(true).find((d) => d.kind === 'plate')
  const d = { ...plate, marks: plate.marks.map(() => 0), wells: {} }
  const readings = [
    { metric: '测试值', value: 0 },
    { metric: '变化', value: -0.125, unit: 'AU' },
  ]
  Object.assign(d, patchWells(d, [0], { readings }))
  Object.assign(d, assign(d, [0], 1))
  Object.assign(d, erase(d, [0]))
  const moved = moveMarks(d, [0], 0, 2)
  const restored = readDesign(encodeDesign({ ...d, ...moved }), 'mock.plate')
  assert.deepEqual(restored.wells[2].readings, readings)
  assert.equal(restored.wells[0], undefined)
  for (const invalid of [
    [{ metric: ' ', value: 1 }],
    [{ metric: 'X', value: null }],
    [{ metric: 'X', value: 2, unit: 1 }],
    {},
  ]) {
    assert.throws(() => readDesign(encodeDesign({ ...d, wells: { 0: { readings: invalid } } }), 'mock.plate'))
  }
  Object.assign(restored, patchWells(restored, [2], { name: '=test', note: 'a,"b"' }))
  const rows = designCsv(restored, true).trimEnd().split('\r\n')
  assert.equal(rows.length, d.marks.length + 2)
  assert.match(rows[1], /"A1","","",0,"","","",""$/)
  assert.match(rows[3], /"A3","'=test","",0,"测试值",0,"","a,""b"""$/)
  assert.match(rows[4], /"变化",-0.125,"AU"/)
})

for (const kind of ['gel', 'flow']) {
  test(kind + ' measurements follow moves, survive erase, and export separately from blank cells', () => {
    const { rows, cols, readings, ...source } = initial(true).find((d) => d.kind === kind)
    const path = 'mock.' + kind
    const old = { ...source, rows, cols, marks: Array(rows * cols).fill(0) }
    assert.equal(readDesign(encodeDesign(old), path).readings, undefined)
    const values = [
      { metric: 'X', value: 0, unit: 'AU' },
      { metric: 'X', value: -3 },
    ]
    const d = { ...old, readings: { 0: values, 1: [{ metric: 'other', value: 10 }] } }
    assert.equal(moveMarks(d, [0], 0, 1), undefined)
    const { targets, ...moved } = moveMarks(d, [0], 0, 2)
    assert.deepEqual(targets, [2])
    const result = { ...d, ...moved }
    Object.assign(result, erase(result, [2]))
    const restored = readDesign(encodeDesign(result), path)
    assert.deepEqual(restored.readings, { 1: d.readings[1], 2: values })
    const csv = designCsv(restored, true)
    assert.equal(csv.trimEnd().split('\r\n').length, rows * cols + 2)
    assert.match(csv, /"X",0,"AU"/)
    assert.match(csv, kind === 'gel' ? /"L3","L03"/ : /"S01","C03"/)
    assert.throws(() => readDesign(encodeDesign({ ...old, readings: { '-1': values } }), path))
  })
}

test('design retirement blocks reuse but allows undo, and missing files reserve their codes', (t) => {
  const { root, repo, db, read } = setup(t)
  const save = (items) => repo.write({ [designKey]: JSON.stringify(items) }, false, repo.read(designKey))
  save([initial(true)[0]])
  const [original] = read()
  const copy = { ...original, id: crypto.randomUUID() }
  const path = join(root, original.file.path)
  renameSync(path, path + '.offline')
  assert.throws(() => save([copy]), /duplicate-code/)
  renameSync(path + '.offline', path)
  save([])
  assert.throws(() => save([copy]), /duplicate-code/)
  assert.equal(exportTracker(db).retiredCodes[0].code, original.code)
  save([original])
  assert.equal(read()[0].id, original.id)
  save([{ ...original, code: 'PL9876' }])
  assert.throws(() => save([...read(), copy]), /duplicate-code/)
})

test('existing experiment tombstones migrate once and project deletion reserves the prefix', async (t) => {
  const { db, protocols } = setup(t)
  const { projectCode, nextExperimentCode } = await import('../src/host/trackerCodes.js')
  db.exec("CREATE TABLE retired_experiments(id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL); INSERT INTO retired_experiments VALUES('old','ABCD-0007')")
  db.prepare('INSERT INTO tracker_data VALUES(?,?)').run(projectPrefix() + 'p', JSON.stringify({ id: 'p', code: 'ABCD' }))
  protocols.close()
  const store = protocols.open()
  assert.equal(nextExperimentCode(store, 'ABCD'), 'ABCD-0008')
  store.prepare('DELETE FROM tracker_data WHERE key=?').run(projectPrefix() + 'p')
  protocols.close()
  assert.throws(() => projectCode(protocols.open(), 'abcd'), /duplicate-code/)
  assert.equal(nextExperimentCode(protocols.open(), 'ABCD'), 'ABCD-0008')
})
