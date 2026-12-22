import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  canAccess,
  canMoveProjectLink,
  canUseLocal,
  checkUpdate,
  stores,
  keys,
  catalog,
  relations,
  projectPayload,
  type Principal,
  type Target,
  type Project,
  type Permission,
} from '../src/data/index.ts'
import { schedule } from '../src/client/calendarModel.ts'
import type { Experiment } from '../src/data/index.ts'

const row = { workspaceId: 'lab', memberId: 'a' }
const writer: Principal = {
  memberId: 'a',
  membership: { ...row, permission: 'write', active: true },
  grant: { ...row, projectId: 'p', permission: 'write' },
}
const project: Target = { workspaceId: 'lab', entity: 'projects', projectId: 'p' }

test('only workspace and project permissions together allow edits', () => {
  for (const membership of ['read', 'write'] as const)
    for (const grant of ['read', 'write'] as const) {
      const actor = {
        ...writer,
        membership: { ...writer.membership, permission: membership },
        grant: { ...writer.grant!, permission: grant },
      }
      assert.ok(canAccess(actor, project, 'read'))
      assert.equal(canAccess(actor, project, 'write'), membership === 'write' && grant === 'write')
      assert.equal(
        canAccess(actor, { workspaceId: 'lab', entity: 'equipment' }, 'write'),
        membership === 'write',
      )
    }
})
test('membership, grant and authenticated actor must all match, with default deny', () => {
  for (const actor of [
    { ...writer, memberId: 'b' },
    { ...writer, membership: { ...writer.membership, active: false } },
    { ...writer, grant: undefined },
    { ...writer, grant: { ...writer.grant!, memberId: 'b' } },
    { ...writer, grant: { ...writer.grant!, workspaceId: 'other' } },
    { ...writer, grant: { ...writer.grant!, projectId: 'other' } },
    { ...writer, grant: { ...writer.grant!, permission: 'admin' as Permission } },
  ])
    assert.equal(canAccess(actor, project, 'read'), false)
  assert.equal(canAccess(writer, { ...project, workspaceId: 'other' }, 'read'), false)
  assert.equal(canAccess(writer, { ...project, projectId: undefined }, 'read'), false)
  assert.equal(canAccess(writer, project, 'delete' as Permission), false)
  for (const entity of ['projectGrants', 'memberships', 'workspaces', 'members', 'labEvents'] as const)
    assert.equal(
      canAccess(
        writer,
        { workspaceId: 'lab', entity, projectId: entity === 'projectGrants' ? 'p' : undefined },
        'write',
      ),
      false,
    )
})
test('linked records require explicit scope and both grants for reassignment', () => {
  const sample: Target = { ...project, entity: 'samples' }
  const target = { ...sample, projectId: 'q' }
  const grant = { ...writer.grant!, projectId: 'q' }
  assert.ok(canAccess(writer, { ...sample, projectId: null }, 'write'))
  assert.equal(canAccess(writer, { ...sample, projectId: undefined }, 'read'), false)
  assert.equal(canMoveProjectLink(writer, sample, target), false)
  assert.equal(canMoveProjectLink(writer, sample, target, { ...grant, permission: 'read' }), false)
  assert.equal(canMoveProjectLink({ ...writer, grant: undefined }, sample, target, grant), false)
  assert.equal(canMoveProjectLink(writer, sample, { ...target, workspaceId: 'other' }, grant), false)
  assert.ok(canMoveProjectLink(writer, sample, target, grant))
})
test('check authorization before reporting stale writes', () => {
  const stored = { ...project, revision: 5 }
  assert.equal(checkUpdate(writer, stored, 5), 'allowed')
  assert.equal(checkUpdate(writer, stored, 4), 'conflict')
  assert.equal(checkUpdate({ ...writer, grant: undefined }, stored, 4), 'forbidden')
})
test('private records and derived views stay off the shared API', () => {
  for (const entity of [
    'appointments',
    'todos',
    'timers',
    'directories',
    'preferences',
    'holidays',
    'brief',
    'schedule',
  ] as const) {
    assert.notEqual(catalog[entity].authority, 'server')
    assert.equal(canAccess(writer, { workspaceId: 'lab', entity } as unknown as Target, 'read'), false)
  }
  const item = { ownerId: 'a', participantIds: ['b'], responsible: 'c' }
  assert.equal(canUseLocal(item, 'b', 'read'), true)
  assert.equal(canUseLocal(item, 'b', 'write'), false)
  assert.equal(canUseLocal(item, 'c', 'read'), false)
  assert.equal(canUseLocal(item, 'a', 'write'), true)
  for (const fields of Object.values(relations))
    for (const target of Object.values(fields)) assert.ok(target in catalog)
})
test('V1 storage keys remain stable', () => {
  const root = 'transo.experiment-tracker.'
  assert.equal(keys.projectPrefix(), root + 'project.v1.local-owner.')
  assert.equal(keys.exampleKey, root + 'care.v1.local-owner.examples.v1')
  assert.equal(keys.previewKey('templates'), root + 'design.v1.templates.preview-size')
  assert.equal(keys.templateKey, root + 'design.v1.gel-templates')
  assert.equal(keys.timerKey, root + 'timers.v1')
})
const p: Project = {
  id: 'p',
  ownerId: 'a',
  name: 'test',
  intro: '',
  updated: 1,
  responsible: 'Alice',
  path: '/private/folder',
  history: [
    { ownerId: 'a', stage: 'running', time: 1, conclusion: '', evidence: ['e'], files: ['/private/note'] },
  ],
}
test('project projection resolves IDs and omits device paths and authorization fields', () => {
  const resolve = { person: () => 'person-id', attachment: () => 'attachment-id', member: () => 'member-id' }
  const rows = [{ id: 'e', project: 'p' }]
  const data = projectPayload({ ...p, participantIds: ['other'] }, rows, resolve)
  assert.deepEqual(data, {
    id: 'p',
    name: 'test',
    intro: '',
    responsibleId: 'person-id',
    history: [
      {
        authorId: 'member-id',
        stage: 'running',
        time: 1,
        conclusion: '',
        evidence: ['e'],
        attachmentIds: ['attachment-id'],
      },
    ],
  })
  assert.throws(() => projectPayload(p, [{ id: 'e', project: 'q' }], resolve))
  assert.throws(() => projectPayload(p, rows, { ...resolve, person: () => undefined }))
  assert.throws(() => projectPayload(p, rows, { ...resolve, attachment: () => undefined }))
})
test('calendar cannot infer hidden project or experiment dates', () => {
  const exp = {
    id: 'e',
    project: 'p',
    start: '2026-01-01',
    end: '2026-02-01',
    ownerId: 'b',
    status: 1,
  } as Experiment
  assert.deepEqual(schedule([p], [exp], [], 'b'), [])
  assert.deepEqual(schedule([p], [exp], [], 'a'), schedule([p], [], [], 'a'))
})

test('care snapshot prevents writing through another window and isolates example data', (t) => {
  const records = new Map<string, string>()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => records.get(key) ?? null,
      setItem: (key: string, value: string) => records.set(key, value),
    },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const registry = { racks: [], records: [] }
  const original = stores.care.write(registry, null)
  assert.equal(stores.examples.raw(), null)
  records.set(keys.careKey, 'newer')
  assert.throws(() => stores.care.write(registry, original), /conflict/)
  assert.equal(stores.care.raw(), 'newer')
})
