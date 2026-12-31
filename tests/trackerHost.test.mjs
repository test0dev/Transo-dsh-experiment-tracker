import { initial } from './designFixtures.ts'
import { parseResourceLink } from '../src/data/resourceLink.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  realpathSync,
  symlinkSync,
  readFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { protocolRoute } from '../src/host/protocols.js'
import { trackerService } from '../src/host/service.js'
import { registerTools } from '../src/host/tools.js'
import { imageRoute } from '../src/host/images.js'
import { load } from '../src/client/design/model.ts'
import { builtins } from '../src/client/design/gelTemplates.ts'
import { checkedDesign } from '../src/data/protocol/validate.ts'
import {
  createProject,
  deleteExperiment,
  initialize,
  records,
  persist,
  refreshAfterTool,
  searchLocal,
} from '../src/data/database.ts'
import { stores } from '../src/data/storage.ts'
import * as keys from '../src/data/keys.ts'
import { newExperiment } from '../src/data/projects.ts'
import { buildSearch } from '../src/data/search.ts'

const times = { start: '2026-12-24T09:00', end: '2026-12-24T10:30' }
const brief = { goal: 'Compare groups', plan: 'Summarize by group', deliverable: 'Summary table' }
const ownerId = 'local-owner'
const todo = { id: 't1', ownerId, title: '旧待办', date: '2026-12-21' }
const project = {
  id: 'P3',
  ownerId,
  name: '实验项目',
  path: '/local/path',
  intro: '',
  history: [
    {
      ownerId,
      stage: 'running',
      time: 42,
      conclusion: '',
      files: [],
      evidence: [],
    },
  ],
}
const row = keys.projectPrefix() + project.id
function legacy(data) {
  const storage = new Map(Object.entries(data))
  return { get length() { return storage.size }, removeItem: k => storage.delete(k), setItem: (k,v) => storage.set(k,v), key: (i) => [...storage.keys()][i], getItem: (k) => storage.get(k) ?? null }
}
function setup(t, registry) {
  const dir = mkdtempSync(join(tmpdir(), 'tracker-'))
  const file = join(dir, 'protocols.sqlite')
  const original = globalThis.fetch
  let protocols
  t.after(() => {
    globalThis.fetch = original
    protocols.close()
    rmSync(dir, { recursive: true, force: true })
  })
  function start() {
    protocols?.close()
    protocols = protocolRoute(file)
    const service = trackerService(protocols, undefined, {
      base: dir,
      registry: () =>
        registry ?? {
          create: async (path) => ({ id: 'workspace-' + path.split('/').at(-1), path }),
        },
    })
    const tools = new Map()
    registerTools({ register: (d) => tools.set(d.name, d) }, service)
    assert.equal(tools.size, 7)
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, service.route.path)
      return service.route.fetch(new Request('http://localhost' + url, opts))
    }
    return async (name, args) => JSON.parse(await tools.get('experiment_' + name).execute(args))
  }
  return { start, call: start(), dir }
}

test('import V1, normalize legacy records, discard obsolete assignments, and never resurrect deletions', async (t) => {
  const { call, start } = setup(t)
  const designs = initial(true)
  delete designs[0].code
  const timer = {
    ownerId,
    id: 'timer',
    runId: 'r',
    deadline: 0,
    remaining: 1,
    duration: 1,
    state: 'ready',
    sound: false,
    name: 'Timer',
    webhook: 'https://example.invalid/secret',
  }
  const storage = legacy({
    [row]: JSON.stringify(project),
    [keys.projectPrefix() + 'P0']: JSON.stringify({ responsible: '李一' }),
    [keys.todoKey]: JSON.stringify([todo]),
    [keys.calendarKey]: JSON.stringify([
      { id: 'a', title: 'Review', notes: '', allDay: true, start: '2026-01-01', end: '2026-01-02' },
    ]),
    [keys.timerKey]: JSON.stringify([timer]),
    [keys.designKey]: JSON.stringify(designs),
    [keys.templateKey]: JSON.stringify([builtins('protein')[0]]),
    [keys.careKey]: JSON.stringify({ racks: [], records: [] }),
    [keys.preferencesKey]: '{}',
    [keys.exampleKey]: '{}',
    unrelated: 'x',
  })
  assert.deepEqual(await initialize(storage), [])
  assert.equal(records().size, 7)
  assert.equal(JSON.parse(records().get(row)).updated, 42)
  assert.equal(records().has(keys.projectPrefix() + 'P0'), false)
  assert.equal(JSON.parse(stores.appointments.raw())[0].ownerId, ownerId)
  assert.match(JSON.parse(stores.designs.raw())[0].code, /^PL/)
  assert.equal(JSON.parse(stores.timers.raw())[0].webhook, timer.webhook)
  assert.equal('webhook' in (await call('get', { entity: 'timer', id: 'timer' })), false)
  assert.equal('path' in (await call('get', { entity: 'project', id: 'P3' })), false)
  await stores.todos.save([])
  start()
  assert.deepEqual(await initialize(storage), [])
  assert.equal(stores.todos.raw(), '[]')
  assert.equal(storage.getItem(keys.todoKey), JSON.stringify([todo]))
})

test('bad legacy keys are isolated and retryable, failed multi-key saves roll back and the queue recovers', async (t) => {
  const { start } = setup(t)
  const broken = { ...project, history: [{ ...project.history[0], files: [null] }] }
  const skipped = await initialize(
    legacy({
      [row]: JSON.stringify(broken),
      [keys.todoKey]: 'broken',
      [keys.careKey]: '{"records":[],"racks":[]}',
    }),
  )
  assert.deepEqual(skipped, [row, keys.todoKey])
  assert.ok(stores.care.raw())
  await assert.rejects(stores.todos.save([]))
  await initialize(legacy({ [row]: JSON.stringify(project), [keys.todoKey]: JSON.stringify([todo]) }))
  await assert.rejects(persist({ [keys.todoKey]: '[]', [keys.designKey]: '[{}]' }))
  start()
  await initialize(legacy({}))
  assert.deepEqual(JSON.parse(stores.todos.raw()), [todo])
  await stores.todos.save([])
  assert.equal(stores.todos.raw(), '[]')
})

test('native tool actions and UI share committed data, invalidation, logs and search', async (t) => {
  const { call, start } = setup(t)
  await call('create', { entity: 'todo', title: 'Before migration', date: '2026-12-22' })
  await initialize(legacy({ [keys.todoKey]: JSON.stringify([todo]) }))
  assert.equal((await call('list', { entity: 'todo' })).total, 2)
  assert.equal(await refreshAfterTool(), false)
  const p = await call('create', { entity: 'project', title: '编号三' })
  const created = await call('get', { entity: 'project', id: p.code })
  assert.equal(created.workspaceId, 'workspace-' + p.id)
  assert.equal('path' in created, false)
  const e = await call('create', {
    ...times,
    ...brief,
    entity: 'experiment',
    projectId: p.id,
    title: 'Microscopy',
  })
  const logged = await call('append_log', { id: e.id, text: '交接记录' })
  assert.equal(logged.link, e.link)
  for (const record of [p, e]) {
    assert.equal((await searchLocal('', parseResourceLink(record.link)))[0].id, record.id)
  }
  assert.equal(await refreshAfterTool(), true)
  assert.equal(JSON.parse(records().get(keys.experimentPrefix + e.id)).logs[0].text, '交接记录')
  assert.equal((await searchLocal('交接'))[0].id, e.id)
  assert.equal((await call('search', { query: 'Microscpy' })).items[0].id, e.id)
  await call('update', { entity: 'experiment', id: e.id, title: 'Review' })
  assert.equal((await call('search', { query: 'Microscopy', entity: 'experiment' })).total, 0)
  await stores.todos.save([{ ...todo, title: '验证索引' }])
  assert.equal((await call('search', { query: '验证索引' })).items[0].id, todo.id)
  const again = start()
  assert.equal((await again('get', { entity: 'experiment', id: e.code })).logs.length, 1)
  await assert.rejects(again('create', { entity: 'experiment', title: 'orphan', projectId: 'invalid' }))
  await assert.rejects(again('update', { ...p, path: '/unexpected' }))
  await assert.rejects(again('update', { ...p, entity: 'timer', title: 'x' }))
  await assert.rejects(again('append_log', { id: p.id, text: 'invalid' }))
})

test('search handles mixed scripts, exact codes and substring fallback', () => {
  const find = buildSearch([
    { id: '1', title: 'PL0001', text: 'prefix-ABCD' },
    { id: '2', code: 'PL0001', title: '样品Review记录', text: '' },
  ])
  assert.equal(find('pl0001')[0].id, '2')
  assert.equal(find('样品 review')[0].id, '2')
  assert.equal(find('BCD')[0].id, '1')
})

test('both design entry points reject bad dimensions and scale', () => {
  const ds = initial(true)
  const plate = ds.find((d) => d.kind === 'plate')
  const gel = ds.find((d) => d.kind === 'gel')
  plate.rowNames = []
  gel.gel.scale[0] = -1
  for (const item of [plate, gel]) {
    assert.throws(() => checkedDesign(item))
    assert.equal(load(true, JSON.stringify([item])).error, true)
  }
})

test('image files survive reopening and only generated names can be read', async (t) => {
  const { dir } = setup(t)
  const route = imageRoute(dir)
  const url = 'http://localhost' + route.path
  const post = (type) =>
    route.fetch(new Request(url, { method: 'POST', headers: { 'content-type': type }, body: 'image bytes' }))
  assert.equal((await post('text/html')).status, 415)
  const { src } = await (await post('image/png')).json()
  const res = await imageRoute(dir).fetch(new Request('http://localhost' + src))
  assert.equal(await res.text(), 'image bytes')
  assert.equal((await route.fetch(new Request(url + '?id=../bad'))).status, 404)
})

test('care saves compare the original snapshot in SQLite and do not write the V1 backup', async (t) => {
  setup(t)
  await initialize(legacy({}))
  const registry = { records: [], racks: [] }
  await stores.care.save(registry, null)
  const raw = stores.care.raw()
  const changed = {
    records: [],
    racks: [{ id: 'rack', name: 'A', kind: 'animal', code: 'AN-01', rows: 1, columns: 1 }],
  }
  await stores.care.save(changed, raw)
  await assert.rejects(stores.care.save(registry, raw), /conflict/)
  assert.deepEqual(JSON.parse(stores.care.raw()), changed)
  assert.throws(() => stores.care.write(registry), /SQLite/)
})

test('workspace binding survives reload, finds members and rejects a second project for the same workspace', async (t) => {
  const { dir, start } = setup(t, {
    create: async (path, name) => {
      assert.equal(name, project.name)
      return { id: 'workspace-1', path }
    },
  })
  await initialize(legacy({}))
  const input = {
    ...project,
    id: crypto.randomUUID(),
    path: dir,
    responsible: '',
    memberNames: ['Ada', 'Jo'],
  }
  const saved = await createProject(input)
  assert.deepEqual(await createProject(input), saved)
  assert.equal(saved.workspaceId, 'workspace-1')
  assert.equal(saved.path, dir)
  assert.equal(saved.ownerId, ownerId)
  assert.equal(saved.participantIds, undefined)
  await assert.rejects(createProject({ ...input, id: crypto.randomUUID(), path: dir + '/.' }), /conflict/)
  const key = keys.projectPrefix() + saved.id
  await assert.rejects(persist({ [key]: JSON.stringify({ ...saved, workspaceId: 'other' }) }), /conflict/)
  const again = start()
  await initialize(legacy({}))
  assert.deepEqual(JSON.parse(records().get(key)), saved)
  const hits = await again('search', { entity: 'project', query: 'Ada' })
  assert.equal(hits.total, 1)
  assert.equal(hits.items[0].id, saved.id)
})

test('DSH workspace failure leaves no project, retry reuses the same root', async (t) => {
  const roots = []
  const { call, dir } = setup(t, {
    create: async (path) => {
      roots.push(path)
      if (roots.length === 1) throw Error('unavailable')
      return { id: 'workspace-2', path }
    },
  })
  await initialize(legacy({}))
  const input = { ...project, id: crypto.randomUUID(), path: '' }
  await assert.rejects(createProject(input), /workspace/)
  assert.equal((await call('list', { entity: 'project' })).total, 0)
  const saved = await createProject(input)
  assert.equal(saved.path, join(dir, input.id).replaceAll('\\', '/'))
  assert.equal(roots[0], roots[1])
  assert.equal(saved.workspaceId, 'workspace-2')
})

test('project creation distinguishes unsupported host operations from validation and storage errors', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  globalThis.fetch = async () => Response.json({}, { status: 400 })
  await assert.rejects(createProject(project), /outdated-host/)
  for (const status of [400, 500]) {
    globalThis.fetch = async () => Response.json({ error: 'storage' }, { status })
    await assert.rejects(createProject(project), /storage/)
  }
})

test('manual and native experiments share the project and reject new entries after closure', async (t) => {
  const { call, start } = setup(t)
  await initialize(legacy({ [row]: JSON.stringify(project) }))
  const insert = (e) => persist({ [keys.experimentPrefix + e.id]: JSON.stringify(e) }, null)
  const manual = { ...newExperiment(project.id, ' Manual ', 'Summary'), ...times }
  await insert(manual)
  await assert.rejects(insert(manual), /conflict/)
  assert.deepEqual(await call('get', { entity: 'experiment', id: manual.id }), {
    ...manual,
    code: JSON.parse(records().get(row)).code + '-0001',
  })
  const native = await call('create', {
    ...times,
    ...brief,
    entity: 'experiment',
    projectId: project.id,
    title: 'Native',
  })
  const record = await call('get', { entity: 'experiment', id: native.code })
  assert.equal(record.project, manual.project)
  assert.equal(record.status, manual.status)
  assert.equal(record.progress, manual.progress)
  const history = [{ ...project.history[0], stage: 'completed' }]
  await persist({ [row]: JSON.stringify({ ...project, history }) })
  await assert.rejects(insert(newExperiment(project.id, 'Late')))
  await assert.rejects(
    call('create', { ...times, ...brief, entity: 'experiment', projectId: project.id, title: 'Late' }),
  )
  const again = start()
  assert.equal((await again('list', { entity: 'experiment' })).total, 2)
})

test('project codes are unique, experiment schedules required and numbering scoped to each project', async (t) => {
  const { call, start } = setup(t)
  await initialize(legacy({}))
  const create = (code) => call('create', { entity: 'project', title: 'Study', code })
  const a = await create('abcd')
  assert.equal(a.code, 'ABCD')
  await assert.rejects(create('ABCD'), /duplicate-code/)
  await assert.rejects(create('ABC1'), /invalid/)
  const b = await create('EFGH')
  const experiment = { ...brief, entity: 'experiment', projectId: a.code, title: 'Run' }
  for (const invalid of [
    {},
    { start: times.start },
    { start: times.end, end: times.start },
    { start: '2026-02-30T10:00', end: times.end },
    { start: '2026-12-24', end: '2026-12-25' },
  ])
    await assert.rejects(call('create', { ...experiment, ...invalid }), /start and end/)
  const e = await call('create', { ...experiment, ...times })
  assert.equal(e.code, 'ABCD-0001')
  assert.equal((await call('create', { ...experiment, ...times, projectId: b.id })).code, 'EFGH-0001')
  await call('append_log', { id: 'abcd0001', text: 'Review' })
  await call('update', { entity: 'experiment', id: e.code, start: times.start, end: '2026-12-24T11:00' })
  await assert.rejects(call('update', { entity: 'experiment', id: e.code, start: times.start }))
  const again = start()
  const read = await again('get', { entity: 'experiment', id: e.code })
  assert.equal(read.logs[0].text, 'Review')
  assert.equal(read.end, '2026-12-24T11:00')
  assert.equal((await again('create', { ...experiment, ...times })).code, 'ABCD-0002')
  assert.equal((await searchLocal('ABCD-0002'))[0].code, 'ABCD-0002')
  assert.equal((await searchLocal('abcd0002'))[0].code, 'ABCD-0002')
})

test('legacy experiments keep ids, references and date-only plans while receiving stable per-project codes', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tracker-codes-'))
  const file = join(dir, 'tracker.sqlite')
  const protocols = protocolRoute(file)
  t.after(() => {
    protocols.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const insert = protocols.open().prepare('INSERT INTO tracker_data VALUES(?,?)')
  const previous = [newExperiment(project.id, 'First'), newExperiment(project.id, 'Second')]
  previous[0].start = '2026-12-01'
  previous[0].end = '2026-12-01'
  previous[0].logs.push({ time: 42, ownerId, text: 'kept' })
  const original = { ...project, history: [{ ...project.history[0], evidence: [previous[0].id] }] }
  insert.run(row, JSON.stringify(original))
  for (const e of previous) insert.run(keys.experimentPrefix + e.id, JSON.stringify(e))
  protocols.close()
  const snapshot = () =>
    Object.fromEntries(
      protocols
        .open()
        .prepare('SELECT key,body FROM tracker_data')
        .all()
        .map(({ key, body }) => [key, JSON.parse(body)]),
    )
  const saved = snapshot()
  const prefix = saved[row].code
  assert.match(prefix, /^[A-Z]{4}$/)
  assert.deepEqual(saved[row], { ...original, code: prefix })
  previous.forEach((e, i) =>
    assert.deepEqual(saved[keys.experimentPrefix + e.id], { ...e, code: prefix + '-000' + (i + 1) }),
  )
  protocols.close()
  assert.deepEqual(snapshot(), saved)
})

test('compact experiment codes retain their sequence across upgrade', (t) => {
  const { dir } = setup(t)
  const store = protocolRoute(join(dir, 'compact.sqlite'))
  t.after(() => store.close())
  const insert = store.open().prepare('INSERT INTO tracker_data VALUES(?,?)')
  insert.run(row, JSON.stringify({ ...project, code: 'ABCD' }))
  const e = { ...newExperiment(project.id, 'Old'), code: 'ABCD0042' }
  insert.run(keys.experimentPrefix + e.id, JSON.stringify(e))
  store.close()
  const service = trackerService(store)
  assert.equal(service.lookup('', 'experiment', 'abcd0042')[0].record.code, 'ABCD-0042')
  const next = service.mutate('create', {
    entity: 'experiment',
    projectId: project.id,
    title: 'Next',
    ...times,
    ...brief,
  })
  assert.equal(next.code, 'ABCD-0043')
})

test('confirmed deletion keeps files by default, detaches references and retires the code', async (t) => {
  const { call, dir, start } = setup(t)
  await initialize(legacy({ [row]: JSON.stringify({ ...project, path: dir }) }))
  const e = { ...newExperiment(project.id, 'Removal'), ...times, files: ['raw.txt'] }
  writeFileSync(join(dir, 'raw.txt'), 'keep')
  const key = keys.experimentPrefix + e.id
  await persist({ [key]: JSON.stringify(e) })
  const saved = JSON.parse(records().get(key))
  const linked = JSON.parse(records().get(row))
  linked.history[0].evidence = [e.id]
  const timer = {
    ownerId,
    id: 'T',
    name: 'Timer',
    runId: 'r',
    duration: 30,
    remaining: 30,
    deadline: 0,
    state: 'ready',
    sound: false,
    experimentId: e.id,
  }
  await persist({
    [row]: JSON.stringify(linked),
    [keys.todoKey]: JSON.stringify([{ ...todo, experimentId: e.id }]),
    [keys.timerKey]: JSON.stringify([timer]),
  })
  await assert.rejects(deleteExperiment(saved, 'ZZZZ-9999', false))
  await assert.rejects(deleteExperiment({ ...saved, summary: 'stale' }, saved.code, false), /conflict/)
  assert.equal((await searchLocal(saved.code))[0].id, e.id)
  assert.equal((await deleteExperiment(saved, saved.code, false)).count, 0)
  assert.equal(readFileSync(join(dir, 'raw.txt'), 'utf8'), 'keep')
  assert.equal(records().has(key), false)
  assert.equal(JSON.parse(records().get(keys.todoKey))[0].experimentId, undefined)
  assert.equal(JSON.parse(records().get(keys.timerKey))[0].experimentId, undefined)
  assert.deepEqual(JSON.parse(records().get(row)).history[0].evidence, [])
  assert.equal((await searchLocal(saved.code)).length, 0)
  await assert.rejects(call('get', { entity: 'experiment', id: saved.code }))
  await assert.rejects(persist({ [key]: JSON.stringify(saved) }), /conflict/)
  const next = await start()('create', {
    entity: 'experiment',
    projectId: project.id,
    title: 'Next',
    ...times,
    ...brief,
  })
  assert.equal(next.code, linked.code + '-0002')
})

test('optional cleanup moves only exclusive outputs and protects shared files, images and links', async (t) => {
  const registry = { get: () => ({ path: root }) }
  const { dir } = setup(t, registry)
  const root = join(realpathSync(dir), 'work')
  mkdirSync(root)
  mkdirSync(join(dir, 'images'))
  const linked = {
    ...project,
    path: root,
    workspaceId: 'W',
    history: [{ ...project.history[0], files: ['result.txt'] }],
  }
  await initialize(legacy({ [row]: JSON.stringify(linked) }))
  for (const path of ['result.txt', 'shared.txt', 'output.txt']) writeFileSync(join(root, path), 'keep')
  writeFileSync(join(dir, 'outside.txt'), 'outside')
  symlinkSync(join(dir, 'outside.txt'), join(root, 'link.txt'))
  const images = ['shared', 'exclusive'].map((name) => {
    const id = crypto.randomUUID() + '.png'
    writeFileSync(join(dir, 'images', id), name)
    return { name, src: '/api/transo-experiment-tracker/images?id=' + id }
  })
  const log = (pictures) => [{ ownerId, time: 10, text: 'memo', pictures }]
  const a = {
    ...newExperiment(project.id, 'A'),
    ...times,
    logs: log(images),
    files: ['output.txt', 'shared.txt', 'result.txt', '../outside.txt', 'link.txt'],
  }
  const b = { ...newExperiment(project.id, 'B'), ...times, logs: log([images[0]]), files: ['shared.txt'] }
  await persist({
    [keys.experimentPrefix + a.id]: JSON.stringify(a),
    [keys.experimentPrefix + b.id]: JSON.stringify(b),
  })
  const saved = JSON.parse(records().get(keys.experimentPrefix + a.id))
  const result = await deleteExperiment(saved, saved.code, true)
  assert.equal(result.count, 3)
  assert.equal(result.skipped, 5)
  assert.deepEqual(result.files, ['output.txt', 'experiments/' + saved.code + '/plan.md'])
  assert.ok(result.folders.some((bin) => existsSync(join(bin, 'output.txt'))))
  assert.ok(!existsSync(join(root, 'output.txt')))
  for (const path of ['result.txt', 'shared.txt', 'link.txt', '../outside.txt'])
    assert.ok(existsSync(join(root, path)))
  assert.ok(existsSync(join(dir, 'images', images[0].src.split('=')[1])))
  assert.ok(!existsSync(join(dir, 'images', images[1].src.split('=')[1])))
})

test('native experiment requires a full brief and updates one field without losing earlier work', async (t) => {
  const { call, start } = setup(t)
  await initialize(legacy({ [row]: JSON.stringify(project) }))
  const input = { entity: 'experiment', projectId: project.id, title: 'QA', ...times, ...brief }
  for (const k of Object.keys(brief)) {
    const partial = { ...input }
    delete partial[k]
    await assert.rejects(call('create', partial), new RegExp(k))
    await assert.rejects(call('create', { ...input, [k]: '  ' }), new RegExp(k))
  }
  await assert.rejects(
    call('create', { entity: 'todo', title: 'test', goal: 'wrong', date: '2026-12-24' }),
    /experiment/,
  )
  assert.equal((await call('list', { entity: 'experiment' })).total, 0)
  const e = await call('create', input)
  await call('update', { entity: 'experiment', id: e.code, plan: 'Revised plan' })
  const saved = await start()('get', { entity: 'experiment', id: e.code })
  assert.deepEqual(
    [saved.goal, saved.plan, saved.deliverable],
    [brief.goal, 'Revised plan', brief.deliverable],
  )
})

test('a mounted client detects file changes without a tool call or restart', async (t) => {
  const { dir } = setup(t)
  await initialize(legacy({}))
  assert.equal(await refreshAfterTool(), false)
  const file = join(dir, 'designs', 'external.plate')
  mkdirSync(join(dir, 'designs'), { recursive: true })
  const d = initial(true)[0]
  const { encodeDesign } = await import('../src/data/designFile.ts')
  writeFileSync(file, encodeDesign(d))
  assert.equal(await refreshAfterTool(), true)
  assert.equal(load(true).items[0].name, d.name)
  writeFileSync(file, encodeDesign({ ...d, notes: 'changed externally' }))
  assert.equal(await refreshAfterTool(), true)
  assert.equal(load(true).items[0].notes, 'changed externally')
  assert.equal(await refreshAfterTool(), false)
})

async function apiExperiment(t) {
  const { start } = setup(t)
  await initialize(legacy({ [row]: JSON.stringify(project) }))
  const e = { ...newExperiment(project.id, '单项验证'), ...times, ...brief }
  const key = keys.experimentPrefix + e.id
  await persist({ [key]: JSON.stringify(e) }, null)
  const original = records().get(key)
  const saved = JSON.parse(original)
  return {
    saved,
    patch: (change) => persist({ [key]: JSON.stringify({ ...saved, ...change }) }, original),
    reload: async () => {
      start()
      await initialize(legacy({}))
      return JSON.parse(records().get(key))
    },
  }
}

for (const [field, value] of Object.entries({
  logs: [{ time: 12345, ownerId, text: '复核开始' }],
  report: '# 复核\n\n|样品|数值|\n|---|---|\n|甲|0|',
  progress: 20,
  status: 2,
})) {
  test('API / save → reopen / ' + field, async (t) => {
    const { patch, reload, saved } = await apiExperiment(t)
    await patch({ [field]: value })
    assert.deepEqual(await reload(), { ...saved, [field]: value })
  })
}

test('API / save / stale snapshot cannot overwrite a report', async (t) => {
  const { patch, reload } = await apiExperiment(t)
  await patch({ report: 'confirmed' })
  await assert.rejects(patch({ report: 'stale' }), /conflict/)
  assert.equal((await reload()).report, 'confirmed')
})

test('API / search / experiment code locates the original record', async (t) => {
  const { saved } = await apiExperiment(t)
  assert.equal((await searchLocal(saved.code))[0].id, saved.id)
})

test('API / completion normalizes progress without requiring a manual report', async (t) => {
  const { patch, reload } = await apiExperiment(t)
  await patch({ status: 3, progress: 20 })
  const saved = await reload()
  assert.equal(saved.progress, 100)
  assert.equal(saved.report, '')
})

test('API / missing managed file is rejected without losing the existing record', async (t) => {
  const { patch, saved, reload } = await apiExperiment(t)
  await assert.rejects(patch({ files: ['experiments/ZZZZ-0001/raw/not-there.csv'] }))
  assert.deepEqual(await reload(), saved)
})


test('chat links resolve only the requested record and follow SOP revisions', async (t) => {
  const { call } = setup(t)
  const sop = await call('create', { entity: 'protocol', title: 'Review', text: 'Review' })
  const target = parseResourceLink(sop.link)
  assert.deepEqual(target, { entity: 'protocol', id: sop.id })
  const [saved] = await searchLocal('', target)
  assert.equal(saved.id, sop.id)
  const updated = await call('update', { ...target, title: 'Revised', revision: 1 })
  assert.equal(updated.link, sop.link)
  assert.equal((await searchLocal('', { ...target, id: saved.code }))[0].title, 'Revised')
  assert.deepEqual(await searchLocal('', { ...target, id: 'unknown' }), [])
  assert.deepEqual(await searchLocal('', { ...target, entity: 'design' }), [])
  for (const href of ['https://protocol/test','transo-lab://protocol/%ZZ','transo-lab://design/a%2Fb','transo-lab://protocol/id?edit=true']) {
    assert.equal(parseResourceLink(href), undefined)
  }
})

test('Marker and Ladder links resolve built-ins without persisting or duplicating personal overrides', async (t) => {
  const { call } = setup(t)
  const marker = builtins('protein')[0]
  const ladder = builtins('nucleic')[0]
  const custom = { ...marker, name: 'Personal marker', ownerId }
  await initialize(legacy({ [keys.templateKey]: JSON.stringify([custom]) }))
  for (const item of [custom, ladder]) {
    const target = { entity: 'marker', id: item.id }
    const [hit] = await searchLocal('', target)
    assert.equal(hit.title, item.name)
    assert.equal((await call('get', target)).name, item.name)
  }
  const { items } = await call('list', { entity: 'marker' })
  assert.equal(items.filter(x => x.id === marker.id).length, 1)
  assert.deepEqual(JSON.parse(stores.templates.raw()), [custom])
})

test('fresh tracker stays empty after reload, and removed import commands cannot seed it', async t => {
  const { start } = setup(t)
  const { readTracker } = await import('../src/client/trackerData.ts')
  const { parseRegistry } = await import('../src/data/care.ts')
  const storage = legacy({ [keys.demoKey]: 'enabled', [keys.modeKey]: 'examples', [keys.exampleKey]: '{}' })
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await initialize(storage), [])
    assert.equal(storage.length, 0)
    assert.deepEqual(readTracker(), { projects: [], experiments: [], recent: [] })
    assert.deepEqual(parseRegistry(stores.care.raw()), { racks: [], records: [] })
    assert.deepEqual(load(true), { items: [], error: false })
    assert.equal(records().size, 0)
    for (const op of ['addExamples', 'addDemoProject']) {
      const response = await fetch('/api/transo-experiment-tracker/data', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op }),
      })
      assert.equal(response.status, 400)
    }
    start()
  }
})

test('migration removes identified designs from browser storage and ignores their files on rescan', async t => {
  const { dir, start } = setup(t)
  const { encodeDesign } = await import('../src/data/designFile.ts')
  const [real] = initial(true)
  const sample = { ...real, id: 'builtin-plate', name: 'Renamed' }
  mkdirSync(join(dir, 'designs'), { recursive: true })
  writeFileSync(join(dir, 'designs/renamed.plate'), encodeDesign(sample))
  const storage = legacy({ [keys.designKey]: JSON.stringify([sample, real]) })
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await initialize(storage), [])
    assert.deepEqual(JSON.parse(storage.getItem(keys.designKey)).map(d => d.id), [real.id])
    assert.deepEqual(load(true).items.map(d => d.id), [real.id])
    start()
  }
})

test('desktop V1 data cannot restore the optical plate project after database recreation', async t => {
  const { plateProject } = await import('../src/data/legacyExamples.ts')
  const key = keys.projectPrefix() + plateProject
  const [real] = initial(true)
  const rows = {
    [key]: JSON.stringify({ ...project, id: plateProject, code: 'JOGR', name: 'Renamed' }),
    [keys.todoKey]: JSON.stringify([{ ...todo, id: '01336a0e-b8b2-4439-b4db-adce085795fe' }, todo]),
    [keys.timerKey]: JSON.stringify([{ id: '3e09f3c8-5cd7-436f-a785-71c547a94a12' }]),
    [keys.designKey]: JSON.stringify([{ ...real, id: '93738514-fb43-445b-9246-8c495614aaa2' }, real]),
  }
  for (const oldClient of [false, true]) {
    setup(t)
    const storage = legacy(rows)
    if (oldClient) {
      const response = await fetch('/api/transo-experiment-tracker/data', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ op: 'import', rows }),
      })
      assert.deepEqual((await response.json()).skipped, [])
    }
    assert.deepEqual(await initialize(storage), [])
    assert.equal(storage.getItem(key), null)
    assert.equal(records().has(key), false)
    assert.deepEqual(JSON.parse(stores.todos.raw()).map(x => x.id), [todo.id])
    assert.deepEqual(JSON.parse(stores.timers.raw()), [])
    assert.deepEqual(load(true).items.map(d => d.id), [real.id])
  }
})
