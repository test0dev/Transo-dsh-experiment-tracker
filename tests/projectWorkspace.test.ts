import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileActions } from '../src/client/fileActions.ts'

test('workspaces link both ways by id, even when the active session belongs to a parent directory', async () => {
  let opened = ''
  const items = [
    { workspaceId: 'parent', path: '/root', sessionIds: ['session'] },
    { workspaceId: 'child', path: '/root/project', sessionIds: [] },
  ]
  const services: Record<string, unknown> = {
    workspaces: { list: { getSnapshot: () => ({ items }) } },
    uiSession: { adapter: { current: { getSnapshot: () => ({ key: 'session' }) } } },
    uiWorkspace: {
      openWorkspace: async (id: string) => {
        opened = id
      },
    },
  }
  const actions = fileActions({ get: (key) => services[key] })
  assert.equal(actions.currentWorkspaceId(), 'parent')
  await actions.openWorkspace('child')
  assert.equal(opened, 'child')
  await assert.rejects(actions.openWorkspace('removed'))
})

test('native directory picker accepts empty folders and cancellation without invoking the host twice', async (t) => {
  let selected: string | null = '/tmp/new folder'
  const desktop = globalThis as typeof globalThis & {
    __DSH_DIRECTORY_PICKER__?: { pick(): Promise<string | null> }
  }
  desktop.__DSH_DIRECTORY_PICKER__ = { pick: async () => selected }
  t.after(() => {
    delete desktop.__DSH_DIRECTORY_PICKER__
  })
  const actions = fileActions({ get: () => assert.fail('desktop picker should take precedence') })
  assert.equal(await actions.pickDirectory(), selected)
  selected = null
  assert.equal(await actions.pickDirectory(), null)
})

test('host directory picker normalizes Windows paths and reports missing picker', async () => {
  const actions = fileActions({
    get: (key) => (key === 'uiWorkspace' ? { pickDirectory: async () => String.raw`C:\Lab\New` } : undefined),
  })
  assert.equal(await actions.pickDirectory(), 'C:/Lab/New')
  await assert.rejects(fileActions({ get: () => undefined }).pickDirectory())
})
