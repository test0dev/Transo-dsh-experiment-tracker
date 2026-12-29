import { test } from 'node:test'
import assert from 'node:assert/strict'
import { realpathSync, mkdtempSync, rmSync, readFileSync, readdirSync, mkdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { protocolRoute } from '../src/host/protocols.js'
import { trackerService } from '../src/host/service.js'
import { registerTools } from '../src/host/tools.js'
import { readDesign } from '../src/data/designFile.ts'

async function setup(t, options = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'tracker-agent-')))
  const protocols = protocolRoute(join(base, 'test.sqlite'))
  t.after(() => {
    protocols.close()
    rmSync(base, { recursive: true, force: true })
  })
  const all = []
  const registry = {
    list: () => all,
    get: (id) => all.find((w) => w.id === id),
    async create(path, title) {
      const id = crypto.randomUUID()
      const workspace = { id, path, title, sessionIds: [title] }
      all.push(workspace)
      return workspace
    },
  }
  const tools = new Map()
  const service = trackerService(protocols, undefined, { registry: () => registry, base, ...options })
  registerTools({ register: (d) => tools.set(d.name, d) }, service)
  const session = { id: 'test1224-0' }
  const call = async (name, args = {}, s = session, callId) =>
    JSON.parse(await tools.get('experiment_' + name).execute(args, { agent: { session: s }, callId }))
  const other = await call('create', { entity: 'project', title: 'other' })
  const project = await call('create', { entity: 'project', title: session.id, code: 'QTSW' })
  const root = all[1].path
  session.header = { cwd: root }
  return { call, root, other, project, session, all, protocols, service, registry, base }
}

test('96 孔模拟请求使用当前工作区及标准示例，创建、检索、回读和更新均无需实验或 Shell', async (t) => {
  const { call, root, project } = await setup(t)
  const c = await call('context', { kind: 'plate' })
  assert.equal(c.project.id, project.id)
  assert.equal(c.project.code, 'QTSW')
  assert.equal(c.experimentCount, 0)
  assert(!JSON.stringify(c).includes(root))
  const design = { ...c.example, notes: '模拟数据' }
  const created = await call('create', { entity: 'design', title: '96 孔模拟布局', design })
  assert.equal(created.verified, true)
  assert.equal(created.file.scope, 'project')
  assert.equal(created.file.projectId, project.id)
  assert.equal(created.file.path, 'designs/96 孔模拟布局.plate')
  const path = join(root, created.file.path)
  const d = readDesign(readFileSync(path, 'utf8'), path)
  assert.deepEqual([d.rows, d.cols, d.marks.length], [8, 12, 96])
  assert.equal(d.id, created.id)
  const query = { entity: 'design', id: d.id }
  const byCode = { entity: 'design', id: d.code.toLowerCase() }
  assert.equal((await call('get', byCode)).id, d.id)
  const edited = await call('update', { ...byCode, design: { notes: '模拟更新' } })
  assert.equal(edited.code, d.code)
  assert.deepEqual((await call('get', query)).marks, d.marks)
  assert.equal(readDesign(readFileSync(path, 'utf8'), path).notes, '模拟更新')
  assert.equal((await call('search', { entity: 'design', query: '模拟更新' })).items[0].id, d.id)
  assert.equal((await call('context')).designCount, 1)
  assert.equal((await call('list', { entity: 'experiment' })).total, 0)
  const readings = [{ metric: '测试值', value: 0, unit: 'AU' }]
  await call('update', { ...query, design: { wells: { 0: { readings }, 1: { note: '原备注' } } } })
  await call('update', { ...query, design: { wells: { 0: { name: 'A' } } } })
  assert.deepEqual(readDesign(readFileSync(path, 'utf8'), path).wells[0], { readings, name: 'A' })
  assert.equal((await call('get', query)).wells[1].note, '原备注')
  await assert.rejects(
    call('update', { ...query, design: { wells: { 0: { readings: [{ metric: 'X', value: '0' }] } } } }),
  )
  assert.deepEqual((await call('get', query)).wells[0].readings, readings)
  assert.deepEqual(readdirSync(root).sort(), ['designs', 'project.md'])
})

test('session mismatch, illegal locations and invalid layouts stop before writing', async (t) => {
  const { call, root, all, other, session } = await setup(t)
  const input = { entity: 'design', title: 'test', design: { kind: 'plate' } }
  assert.equal((await call('context', {}, {})).project, null)
  assert.equal((await call('context', {}, { header: { cwd: root } })).project.code, 'QTSW')
  await assert.rejects(call('create', input, {}))
  await assert.rejects(call('create', input, { id: session.id, header: { cwd: all[0].path } }))
  await assert.rejects(call('create', { ...input, projectId: other.id }))
  await assert.rejects(call('create', { ...input, experimentId: 'missing' }))
  for (const bad of [
    { file: { path: '../x' } },
    { kind: 'doc' },
    { marks: [1] },
    { rows: 11, cols: 12 },
    { labels: [] },
    { wellLabelMode: 'wrong' },
    { plate: [] },
  ]) {
    await assert.rejects(call('create', { ...input, design: { ...input.design, ...bad } }))
  }
  assert.deepEqual(readdirSync(root), ['project.md'])
  const created = await call('create', input)
  await assert.rejects(call('update', { entity: 'design', id: created.id, title: 'other' }, { id: 'other' }))
  assert.equal((await call('get', { entity: 'design', id: created.id })).name, 'test')
})

test('plate, gel and flow examples use the same editor model and existing experiment directory', async (t) => {
  const { call, project } = await setup(t)
  const e = await call('create', {
    entity: 'experiment',
    projectId: project.id,
    title: 'test',
    goal: 'Compare',
    plan: 'Review positions',
    deliverable: 'Layout',
    start: '2026-12-24T09:00',
    end: '2026-12-24T10:00',
  })
  for (const kind of ['plate', 'gel', 'flow']) {
    const { example } = await call('context', { kind })
    const result = await call('create', {
      entity: 'design',
      title: kind,
      experimentId: e.code,
      design: example,
    })
    assert.equal((await call('get', { entity: 'design', id: result.code })).id, result.id)
    assert.equal(result.file.scope, 'experiment')
    assert.equal(result.file.experimentId, e.id)
    assert.equal(result.file.path, 'experiments/' + e.code + '/designs/' + kind + '.' + kind)
  }
})

test('unbound workspace delivers to its own tmp, with no global entry, overwrite or symlink escape', async (t) => {
  const { call, root, all } = await setup(t)
  const cwd = join(root, 'unbound')
  mkdirSync(cwd)
  const session = { id: 'new', header: { cwd } }
  const context = await call('context', { kind: 'plate' }, session)
  assert.equal(context.project, null)
  assert.equal(context.designDirectory, 'tmp/')
  const input = { entity: 'design', title: 'test', design: context.example }
  await assert.rejects(call('create', { ...input, projectId: 'QTSW' }, session))
  await assert.rejects(call('create', { ...input, experimentId: 'QTSW-0001' }, session))
  for (const expected of ['tmp/test.plate', 'tmp/test (2).plate']) {
    const result = await call('create', input, session)
    assert.equal(result.link, undefined)
    assert.deepEqual(result.file, { scope: 'temporary', path: expected })
    assert.equal(result.verified, true)
    assert.equal(readDesign(readFileSync(join(cwd, expected), 'utf8'), expected).marks.length, 96)
  }
  assert.equal((await call('list', { entity: 'design' })).total, 0)
  const unbound = { id: 'unbound', path: join(root, 'another'), sessionIds: [] }
  all.push(unbound)
  mkdirSync(unbound.path)
  symlinkSync(cwd, join(unbound.path, 'tmp'))
  await assert.rejects(call('create', input, { header: { cwd: unbound.path } }), /tmp/)
  assert.deepEqual(readdirSync(cwd), ['tmp'])
})

test('honor live DSH workspace changes and read-only mode', async (t) => {
  let cwd,
    mode = 'workspace-write'
  const { call, root } = await setup(t, {
    directory: () => ({ host: () => undefined, get: () => cwd }),
    policy: () => ({ resolve: () => ({ mode }) }),
  })
  cwd = join(root, 'moved')
  mkdirSync(cwd)
  const args = { entity: 'design', title: 'test', design: { kind: 'plate' } }
  assert.equal((await call('context')).designDirectory, 'tmp/')
  mode = 'read-only'
  await assert.rejects(call('create', args), /只读/)
  assert.deepEqual(readdirSync(cwd), [])
  mode = 'workspace-write'
  assert.equal((await call('create', args)).file.path, 'tmp/test.plate')
  cwd = root
  assert.equal((await call('context')).designDirectory, 'designs/')
})

for (const kind of ['gel', 'flow']) {
  test(kind + ' native design updates preserve unrelated readings and reject invalid indices', async (t) => {
    const { call, root } = await setup(t)
    const { example } = await call('context', { kind })
    const readings = { 0: [{ metric: 'X', value: 0, unit: 'AU' }], 1: [{ metric: 'Y', value: 2 }] }
    const created = await call('create', { entity: 'design', title: kind, design: { ...example, readings } })
    const query = { entity: 'design', id: created.id }
    const path = join(root, created.file.path)
    assert.deepEqual(readDesign(readFileSync(path, 'utf8'), path).readings, readings)
    for (const invalid of [
      { [example.marks.length]: readings[0] },
      { 1: [{ metric: ' ', value: 0 }] },
      { 1: [{ metric: 'Y', value: '22' }] },
    ]) {
      await assert.rejects(call('update', { ...query, design: { readings: invalid } }))
    }
    assert.deepEqual((await call('get', query)).readings, readings)
    await call('update', { ...query, design: { readings: { 1: [] } } })
    assert.deepEqual((await call('get', query)).readings, { 0: readings[0] })
  })
}

test('missing top-level entity in an unambiguous design keeps all 96 readings and the link', async (t) => {
  const { call, project } = await setup(t)
  const e = await call('create', {
    entity: 'experiment',
    projectId: project.id,
    title: 'QA',
    start: '2026-12-25T09:30',
    end: '2026-12-25T10:45',
    goal: 'Compare',
    plan: '6 x 16',
    deliverable: 'Plate',
  })
  const { example } = await call('context', { kind: 'plate' })
  const wells = Object.fromEntries(
    example.marks.map((_, i) => [i, { readings: [{ metric: 'brightness', value: i, unit: 'AU' }] }]),
  )
  const payload = { experimentId: e.id, title: 'Linked', design: { ...example, wells } }
  await assert.rejects(call('create', { ...payload, design: {} }), /entity/)
  await assert.rejects(call('create', { ...payload, entity: 'todo' }), /entity/)
  await assert.rejects(call('create', { ...payload, wrong: true }), /wrong/)
  const result = await call('create', payload)
  assert.equal(result.link, 'transo-lab://design/' + result.id)
  assert.equal(result.measuredCells, 96)
  assert.equal(result.file.experimentId, e.id)
  assert.deepEqual((await call('get', { entity: 'design', id: result.id })).wells, wells)
  assert.equal((await call('context')).designCount, 1)
})

test('business codes resolve within their entity and preserve legacy IDs and experiment codes', async (t) => {
  const { call, project } = await setup(t)
  const sop = await call('create', { entity: 'protocol', title: 'QC', text: 'Review' })
  const ref = { entity: 'protocol', id: sop.id }
  const { code } = await call('get', ref)
  const byCode = { ...ref, id: code.toLowerCase() }
  assert.equal((await call('get', byCode)).id, sop.id)
  await assert.rejects(call('get', { entity: 'design', id: code }), /not found/)
  await assert.rejects(call('get', { ...ref, id: code.slice(0, -1) }), /not found/)
  await call('update', { ...byCode, revision: 1, title: 'Updated' })
  assert.equal((await call('get', ref)).title, 'Updated')
  const e = await call('create', {
    entity: 'experiment', projectId: project.code.toLowerCase(), title: 'Test',
    start: '2026-12-25T09:00', end: '2026-12-25T10:00',
    goal: 'QC', plan: 'Review', deliverable: 'Table', protocolId: code,
  })
  const compact = e.code.replace('-', '').toLowerCase()
  const saved = await call('get', { entity: 'experiment', id: compact })
  assert.equal(saved.sop.id, sop.id)
  assert.equal(saved.sop.revision, 2)
  assert.equal(saved.project, project.id)
})

test('SOP revision, raw output, downstream link and report via native tools', async (t) => {
  const { call, project, root, protocols } = await setup(t)
  const sop = await call('create', {
    entity: 'protocol',
    title: 'QC',
    text: 'Review samples',
    goal: 'check',
    deliverable: 'table',
  })
  const input = {
    entity: 'experiment',
    projectId: project.id,
    title: 'First',
    start: '2026-12-25T09:00',
    end: '2026-12-25T11:00',
    goal: 'QC',
    plan: 'Compare',
    deliverable: 'table',
    protocolId: sop.id,
  }
  const first = await call('create', input)
  const doc = protocols.library().docs[0]
  doc.body.sections[9] = 'changed'
  const response = await protocols.route.fetch(
    new Request('http://localhost', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ op: 'save', ...doc }),
    }),
  )
  assert.ok(response.ok)
  const ref = { entity: 'protocol', id: sop.id }
  const edit = { ...ref, revision: 2, text: 'Revised steps' }
  await assert.rejects(call('update', { ...ref, text: 'Missing version' }))
  await assert.rejects(call('update', { ...edit, revision: 1 }), /conflict/)
  assert.equal((await call('update', edit)).revision, 3)
  assert.equal((await call('update', { ...edit, revision: 3 })).revision, 3)
  const current = await call('get', ref)
  assert.equal(current.sections[9], edit.text)
  assert.equal(current.sections[1], 'check')
  assert.equal(current.sections[10], 'table')
  assert.equal(current.code, doc.body.code)
  assert.equal(protocols.library().docs.length, 1)
  const update = { entity: 'experiment', id: first.code }
  const output = { folder: 'raw', name: 'data.csv', text: 'id,value\na,1' }
  const result = await call('update', { ...update, output, status: 1, progress: 45 })
  assert.equal(readFileSync(join(root, result.output), 'utf8'), output.text)
  await assert.rejects(call('update', { ...update, output: { ...output, name: '../bad.csv' } }))
  await assert.rejects(call('update', { ...update, output: { ...output, text: 'replaced' } }))
  await assert.rejects(call('update', { ...update, output }, { id: 'wrong' }))
  await call('update', { ...update, report: 'Result', status: 3 })
  const done = await call('get', update)
  assert.equal(done.sop.body.sections[9], 'Review samples')
  assert.equal(done.progress, 100)
  assert.equal(done.report, 'Result')
  assert.equal((await call('get', { ...update, file: result.output })).text, output.text)
  const second = await call('create', { ...input, title: 'Second' })
  const downstream = { ...update, id: second.code }
  await call('update', { ...downstream, files: [result.output, result.output] })
  const linked = await call('get', downstream)
  assert.equal(linked.sop.revision, 3)
  assert.equal(done.sop.revision, 1)
  await assert.rejects(call('update', { ...update, protocolId: sop.id }), /read-only/)
  assert.deepEqual((await call('get', update)).sop, done.sop)
  await call('update', { ...downstream, status: 4 })
  await assert.rejects(call('update', { ...downstream, protocolId: sop.id }), /read-only/)
  assert.deepEqual(linked.files, [result.output])
  await assert.rejects(call('update', { ...downstream, files: ['unknown.csv'] }))
})

test('demo rebinds locally, restores SOP and outputs once and preserves user files', async (t) => {
  const { registry, base, protocols } = await setup(t)
  const { importDemo } = await import('../src/host/examples.js')
  const { repository } = await import('../src/host/repository.js')
  const { newExperiment } = await import('../src/data/projects.ts')
  const { emptyBody } = await import('../src/data/protocol/model.ts')
  const { initial } = await import('../src/client/design/model.ts')
  const { writeFileSync } = await import('node:fs')
  const data = JSON.parse(readFileSync(new URL('../examples/whey.json', import.meta.url), 'utf8'))
  const project = { ...data.project, path: '/old/path', workspaceId: 'invalid' }
  const experiment = {
    ...newExperiment(project.id, 'QC'),
    start: '2026-12-25T09:00',
    end: '2026-12-25T10:00',
    code: 'WHEY-0001',
    sop: { id: 'demo-sop', revision: 2, body: emptyBody('Demo') },
  }
  const design = { ...initial(true)[0], file: { projectId: project.id, experimentId: experiment.id } }
  const path = 'experiments/WHEY-0001/raw/test.csv'
  experiment.files = [path]
  const pack = {
    project,
    experiments: [experiment],
    designs: [design],
    outputs: [{ path, text: 'original' }],
  }
  const repo = repository(protocols.open, () => registry)
  const load = () => importDemo(repo, { registry: () => registry, base }, pack)
  const p = await load()
  assert.notEqual(p.workspaceId, project.workspaceId)
  assert.equal(readFileSync(join(p.path, path), 'utf8'), 'original')
  writeFileSync(join(p.path, path), 'edited')
  assert.equal((await load()).workspaceId, p.workspaceId)
  assert.equal(readFileSync(join(p.path, path), 'utf8'), 'edited')
  assert.equal(protocols.library().docs[0].revision, 2)
})

async function singleExperiment(t) {
  const env = await setup(t)
  const create = (title) => env.call('create', {
    entity: 'experiment', title, projectId: env.project.code,
    start: '2026-12-25T13:00', end: '2026-12-25T14:00',
    goal: '核对', plan: '读取已有数据', deliverable: '汇总表',
  })
  const e = await create('单项测试')
  const ref = { entity: 'experiment', id: e.code }
  return {
    ...env, create, ref,
    get: () => env.call('get', ref),
    update: (change) => env.call('update', { ...ref, ...change }),
  }
}

for (const [field, value] of Object.entries({ progress: 20, status: 2, report: '# 复核\n\n结果为 0' })) {
  test('Tools / update → get / ' + field, async (t) => {
    const { get, update } = await singleExperiment(t)
    const before = await get()
    await update({ [field]: value })
    const after = await get()
    assert.equal(after[field], value)
    for (const key of ['code', 'goal', 'files', 'logs', 'plan', 'deliverable'])
      assert.deepEqual(after[key], before[key])
  })
}

test('Tools / append_log / preserves the previous log', async (t) => {
  const { get, ref, call } = await singleExperiment(t)
  for (const text of ['first', 'second']) await call('append_log', { id: ref.id, text })
  assert.deepEqual((await get()).logs.map((l) => l.text), ['second', 'first'])
})

for (const [name, text] of [['汇总.csv', '样品,数值\n甲,0\n乙,1'], ['汇总.md', '# 汇总\n\n甲与乙']]) {
  test('Tools / output / ' + name + ' round trip and idempotent retry', async (t) => {
    const { ref, get, update, call, root } = await singleExperiment(t)
    const output = { name, text, folder: 'analysis' }
    const { output: file } = await update({ output })
    await update({ output })
    assert.deepEqual((await get()).files, [file])
    assert.equal(readFileSync(join(root, file), 'utf8'), text)
    assert.equal((await call('get', { ...ref, file })).text, text)
    await assert.rejects(update({ output: { ...output, text: 'changed' } }), /conflict/)
    assert.equal(readFileSync(join(root, file), 'utf8'), text)
  })
}

test('Tools / files / linked upstream CSV is readable from the downstream record', async (t) => {
  const { create, update, call } = await singleExperiment(t)
  const output = { name: 'source.csv', text: 'sample,value\nA,0', folder: 'analysis' }
  const { output: file } = await update({ output })
  const next = { entity: 'experiment', id: (await create('汇总')).code }
  await call('update', { ...next, files: [file] })
  assert.equal((await call('get', { ...next, file })).text, output.text)
})

test('Tools / files / invalid link rolls back the entire update', async (t) => {
  const { get, update } = await singleExperiment(t)
  const before = await get()
  await assert.rejects(update({ files: ['unknown.csv'], progress: 80, report: 'do not persist' }))
  assert.deepEqual(await get(), before)
})

test('Tools / completion / report survives completion and progress reaches 100', async (t) => {
  const { get, update } = await singleExperiment(t)
  await update({ report: 'summary', progress: 90 })
  await update({ status: 3 })
  const e = await get()
  assert.deepEqual([e.status, e.progress, e.report], [3, 100, 'summary'])
})

test('API / outputs / returns only registered files from the requested project', async (t) => {
  const { service, project, root, other } = await singleExperiment(t)
  const { writeFileSync } = await import('node:fs')
  const { experimentPrefix } = await import('../src/data/keys.ts')
  const post = async (op, params) => {
    const reply = await service.route.fetch(new Request('http://localhost' + service.route.path, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ op, ...params }),
    }))
    assert.equal(reply.status, 200)
    return reply.json()
  }
  const snapshot = await post('snapshot', {})
  const key = Object.keys(snapshot.rows).find((key) => key.startsWith(experimentPrefix))
  const e = JSON.parse(snapshot.rows[key])
  const path = 'experiments/' + e.code + '/analysis/table.csv'
  mkdirSync(join(root, 'experiments', e.code, 'analysis'), { recursive: true })
  writeFileSync(join(root, path), 'id,value\nA,0')
  assert.deepEqual(await post('outputs', { project: project.id }), [])
  await post('save', { rows: { [key]: JSON.stringify({ ...e, files: [path] }) }, expected: snapshot.rows[key] })
  const files = await post('outputs', { project: project.id })
  assert.deepEqual(files.map(({ path, text }) => [path, text]), [[path, 'id,value\nA,0']])
  assert.deepEqual(await post('outputs', { project: other.id }), [])
})

test('API / new managed links are checked; existing offline and legacy links survive edits', async (t) => {
  const { service, get, update, root } = await singleExperiment(t)
  const { rmSync } = await import('node:fs')
  const { experimentPrefix } = await import('../src/data/keys.ts')
  const { output } = await update({ output: { folder: 'raw', name: 'a.csv', text: 'value\n0' } })
  const saved = await get()
  const key = experimentPrefix + saved.id
  rmSync(join(root, output))
  const save = (files) => service.route.fetch(new Request('http://localhost' + service.route.path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ op: 'save', rows: { [key]: JSON.stringify({ ...saved, files, report: 'kept' }) } }),
  }))
  for (const path of ['experiments/ZZZZ-0001/raw/unknown.csv', 'designs/missing.gel']) {
    const res = await save([output, path])
    assert.equal(res.status, 422)
    assert.equal((await res.json()).error, 'unknown-output')
  }
  assert.equal((await save([output, 'old/notes.txt'])).status, 200)
  assert.deepEqual((await get()).files, [output, 'old/notes.txt'])
  assert.equal((await get()).report, 'kept')
})

test('Tools / completion requires report and rejected updates leave no files', async (t) => {
  const { get, update, root } = await singleExperiment(t)
  const before = await get()
  const output = { folder: 'analysis', name: 'report.md', text: 'text' }
  await assert.rejects(update({ status: 3, output }), /report is required/)
  await assert.rejects(update({ output, files: ['experiments/ZZZZ-0001/raw/absent.csv'] }), /Unknown output/)
  assert.deepEqual(await get(), before)
  assert.ok(!readdirSync(root, { recursive: true }).some((name) => name.endsWith('report.md')))
  await update({ report: 'done', status: 3, progress: 20 })
  assert.equal((await get()).progress, 100)
})

test('Tools / append_log identifies replays by request, never by identical text alone', async (t) => {
  const { get, call, ref } = await singleExperiment(t)
  const args = { id: ref.id, text: 'repeat measurement', requestId: 'review-1' }
  await call('append_log', args)
  const before = await get()
  assert.equal((await call('append_log', args)).duplicate, true)
  await assert.rejects(call('append_log', { ...args, text: 'changed' }), /requestId conflict/)
  assert.deepEqual(await get(), before)
  await call('append_log', { ...args, requestId: 'review-2' })
  const legacy = { id: ref.id, text: args.text }
  await call('append_log', legacy, undefined, 'same-call')
  await call('append_log', legacy, undefined, 'same-call')
  assert.equal((await get()).logs.length, 3)
})

test('Tools / output size uses UTF-8 bytes and errors identify the limit', async (t) => {
  const { get, update } = await singleExperiment(t)
  const output = { folder: 'analysis', name: '中文.md', text: '数'.repeat(166666) + '12' }
  await assert.rejects(update({ output: { ...output, text: output.text + '3' } }), /500000 UTF-8 bytes/)
  assert.deepEqual((await get()).files, [])
  await update({ output })
  assert.equal((await get()).files.length, 1)
})

test('WHEY session archive restores all linked files and fixed SOPs without duplicating records', async (t) => {
  const { registry, base, protocols, call } = await setup(t)
  const { importDemo } = await import('../src/host/examples.js')
  const { repository } = await import('../src/host/repository.js')
  const { experimentPrefix } = await import('../src/data/keys.ts')
  const pack = JSON.parse(readFileSync(new URL('../examples/whey.json', import.meta.url), 'utf8'))
  assert.equal(pack.experiments.length, 4)
  assert.equal(pack.designs.length, 2)
  assert.equal(pack.outputs.length, 9)
  const repo = repository(protocols.open, () => registry)
  const load = () => importDemo(repo, { registry: () => registry, base })
  const project = await load()
  assert.equal((await load()).workspaceId, project.workspaceId)
  assert.equal(protocols.library().docs.length, 4)
  for (const e of pack.experiments) {
    const saved = JSON.parse(repo.read(experimentPrefix + e.id))
    assert.equal(saved.status, 3)
    assert.equal(saved.progress, 100)
    assert.equal(saved.sop.body.code, e.sop.body.code)
    assert.deepEqual(saved.files, e.files)
    assert.equal(saved.report, e.report)
  }
  for (const output of pack.outputs)
    assert.equal(readFileSync(join(project.path, output.path), 'utf8'), output.text)
  for (const d of pack.designs) {
    const saved = await call('get', { entity: 'design', id: d.code })
    assert.equal(saved.id, d.id)
    assert.equal(saved.file.experimentId, d.file.experimentId)
    assert.deepEqual(saved.wells ?? saved.readings, d.wells ?? d.readings)
  }
})

for (const status of [3, 4]) {
  test('API / SOP snapshot stays read-only at status ' + status, async (t) => {
    const { call, service, get, update } = await singleExperiment(t)
    const { experimentPrefix } = await import('../src/data/keys.ts')
    const doc = await call('create', { entity: 'protocol', title: 'Original', text: 'Review' })
    await update({ protocolId: doc.id })
    const original = (await get()).sop
    await call('update', { entity: 'protocol', id: doc.id, revision: 1, title: 'Updated' })
    await update({ plan: 'Keep pinned' })
    assert.deepEqual((await get()).sop, original)
    await update({ protocolId: doc.id })
    await update({ status, report: 'Done' })
    const saved = await get()
    assert.equal(saved.sop.revision, 2)
    const save = (sop) => service.route.fetch(new Request('http://localhost' + service.route.path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: 'save', rows: {
        [experimentPrefix + saved.id]: JSON.stringify({ ...saved, plan: 'Edited', sop }),
      } }),
    }))
    for (const sop of [undefined, original, { ...saved.sop, body: original.body }]) {
      assert.equal((await save(sop)).status, 409)
    }
    assert.equal((await get()).plan, saved.plan)
    assert.equal((await save(saved.sop)).status, 200)
    assert.deepEqual((await get()).sop, saved.sop)
  })
}

test('Workspace Markdown / backfill, disk preview, pinned SOP and rollback on external edits', async (t) => {
  const { get, update, project, root, call, service } = await singleExperiment(t)
  const { writeFileSync, statSync } = await import('node:fs')
  const paths = () => service.route.fetch(new Request('http://localhost' + service.route.path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ op: 'outputs', project: project.id, includeDocuments: true }),
  })).then(r => r.json())
  const dir = join(root, 'experiments', (await get()).code)
  const plan = join(dir, 'plan.md')
  const sop = join(dir, 'sop.md')
  const initial = readFileSync(plan, 'utf8')
  assert.match(initial, /读取已有数据/)
  assert.deepEqual(readdirSync(dir), ['plan.md'])
  rmSync(plan)
  assert.equal((await paths()).find(r => r.path.endsWith('/plan.md')).text, initial)
  const stamp = statSync(plan).mtimeMs
  await paths()
  assert.equal(statSync(plan).mtimeMs, stamp)
  const doc = await call('create', { entity: 'protocol', title: 'Review', text: 'Original' })
  await update({ protocolId: doc.id, plan: 'Updated plan' })
  assert.match(readFileSync(plan, 'utf8'), /Updated plan/)
  await call('update', { entity: 'protocol', id: doc.id, revision: 1, text: 'New revision' })
  assert.match(readFileSync(sop, 'utf8'), /Original/)
  await update({ protocolId: doc.id })
  assert.match(readFileSync(sop, 'utf8'), /New revision/)
  writeFileSync(sop, 'External edit')
  const row = (await paths()).find(r => r.path.endsWith('/sop.md'))
  assert.equal(row.text, 'External edit')
  assert.equal(row.divergent, true)
  const other = await call('create', { entity: 'protocol', title: 'Other', text: 'Different' })
  await assert.rejects(update({ protocolId: other.id, plan: 'Rejected' }), /document-conflict/)
  assert.equal((await get()).plan, 'Updated plan')
  assert.match(readFileSync(plan, 'utf8'), /Updated plan/)
  assert.equal(readFileSync(sop, 'utf8'), 'External edit')
  await update({ progress: 20 })
  assert.equal(readFileSync(sop, 'utf8'), 'External edit')
})

test('Workspace Markdown / never follows a replacement symlink', async (t) => {
  const { root, get, update } = await singleExperiment(t)
  const { writeFileSync } = await import('node:fs')
  const file = join(root, 'experiments', (await get()).code, 'plan.md')
  const outside = join(root, 'other.md')
  writeFileSync(outside, 'Unrelated')
  rmSync(file)
  symlinkSync(outside, file)
  await assert.rejects(update({ plan: 'Edit' }), /document-conflict/)
  assert.equal(readFileSync(outside, 'utf8'), 'Unrelated')
})

test('Workspace project.md / create, update, backfill and preserve user text', async (t) => {
  const { call, project, root, service } = await setup(t)
  const { writeFileSync } = await import('node:fs')
  const file = join(root, 'project.md')
  const update = text => call('update', { entity: 'project', id: project.id, text })
  assert.match(readFileSync(file, 'utf8'), /QTSW · test1224-0/)
  await update('Project notes')
  assert.match(readFileSync(file, 'utf8'), /Project notes/)
  rmSync(file)
  const load = async () => (await service.route.fetch(new Request('http://localhost' + service.route.path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ op: 'outputs', project: project.id, includeDocuments: true }),
  }))).json()
  assert.equal((await load())[0].text, readFileSync(file, 'utf8'))
  writeFileSync(file, 'Manual notes')
  await update('New intro')
  assert.equal((await load())[0].divergent, true)
  assert.equal(readFileSync(file, 'utf8'), 'Manual notes')
})

test('project SOP is a Markdown document, including after external edits and app restarts', async t => {
  const { call, root, project, other, protocols, base, registry } = await setup(t)
  const { writeFileSync } = await import('node:fs')
  const input = { entity:'protocol', title:'文档核对', text:'## 核对\n\n第一版', goal:'检查文件', deliverable:'汇总表' }
  await assert.rejects(call('create', {...input, projectId:other.id}), /workspace/)
  const saved = await call('create', {...input, projectId:project.code})
  assert.deepEqual(saved.file, {projectId:project.id, path:'protocols/' + saved.code + '.md'})
  const file = join(root, saved.file.path)
  const first = readFileSync(file, 'utf8')
  assert.match(first, /第一版/)
  const index = protocols.open().prepare('SELECT body FROM templates WHERE id=?').get(saved.id)
  assert.doesNotMatch(index.body, /第一版|检查文件|汇总表|sections/)
  const ref = {entity:'protocol', id:saved.id}
  writeFileSync(file, first.replace('第一版', '人工修改'))
  await assert.rejects(call('update', {...ref, revision:1, text:'过期版本'}), /conflict/)
  const edited = await call('get', ref)
  assert.equal(edited.revision, 2)
  assert.match(edited.sections[9], /人工修改/)
  await assert.rejects(call('update', {...ref, revision:2, text:'其他工作区'}, {}), /workspace/)
  const revised = await call('update', {...ref, revision:2, text:'重新核对'})
  assert.equal(revised.file.path, saved.file.path)
  assert.match(readFileSync(file,'utf8'), /重新核对/)
  const { exportTracker } = await import('../src/host/maintenance.js')
  assert.equal(exportTracker(protocols.open(),registry).templates[0].body.sections[9], '重新核对')
  const reopened = protocolRoute(join(base,'test.sqlite'))
  t.after(() => reopened.close())
  trackerService(reopened, undefined, { registry: () => registry, base })
  assert.equal(reopened.library().docs[0].body.sections[9], '重新核对')
  const personal = await call('create', {...input,title:'个人模板'}, {})
  assert.equal(personal.file, undefined)
  assert.deepEqual(readdirSync(join(root,'protocols')), [saved.code+'.md'])
  const move = {entity:'protocol', id:personal.id, revision:personal.revision, projectId:project.id}
  await assert.rejects(call('update',move,{}),/workspace/)
  const linked = await call('update',move)
  assert.equal(linked.id,personal.id)
  assert.equal(linked.revision,2)
  assert.match(readFileSync(join(root,linked.file.path),'utf8'),/第一版/)
})

test('project directory enumerates real attachments, empty folders and SOPs, without following links', async t => {
  const { call, root, project, service, base } = await setup(t)
  const { writeFileSync } = await import('node:fs')
  const request = (op,path) => service.route.fetch(new Request('http://localhost'+service.route.path,{
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({op,project:project.id,path}),
  }))
  const list = async () => (await (await request('directory')).json()).entries.map(e=>e.path).sort()
  const sop = await call('create',{entity:'protocol', title:'文件核对', text:'逐项检查'})
  mkdirSync(join(root,'资料','空目录'),{recursive:true})
  writeFileSync(join(root,'资料','说明.md'),'工作区文件')
  writeFileSync(join(root,'附件.pdf'),'pdf')
  symlinkSync(base,join(root,'outside'))
  assert.deepEqual(await list(), ['project.md','protocols',sop.file.path,'资料','资料/空目录','资料/说明.md','附件.pdf'].sort())
  assert.equal(await (await request('file','资料/说明.md')).text(),'工作区文件')
  assert.equal(await (await request('file',sop.file.path)).text(),readFileSync(join(root,sop.file.path),'utf8'))
  for (const path of ['outside/test.sqlite','../test.sqlite','/etc/passwd','.env'])
    assert.equal((await request('file',path)).ok,false)
  rmSync(join(root,'附件.pdf'))
  assert.ok(!(await list()).includes('附件.pdf'))
})

test('SOP creation never overwrites an unrelated file or follows a redirected protocols folder', async t => {
  const {call,root,base,protocols} = await setup(t)
  const {writeFileSync} = await import('node:fs')
  const dir=join(root,'protocols')
  const input={entity:'protocol',title:'File test',text:'Review'}
  symlinkSync(base,dir)
  await assert.rejects(call('create',input),/conflict/)
  rmSync(dir)
  mkdirSync(dir)
  const file=join(dir,'PR0001.md')
  writeFileSync(file,'authored outside the plugin')
  await assert.rejects(call('create',input),/conflict/)
  assert.equal(readFileSync(file,'utf8'),'authored outside the plugin')
  assert.equal(protocols.library().docs.length,0)
})
