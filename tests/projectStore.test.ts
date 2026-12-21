import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadProjects, saveProject } from '../src/client/projectStore.ts'
import { localOwner } from '../src/client/members.ts'
import type { Project } from '../src/client/demo.ts'

test('reload restores local projects and assignments but refreshes demo timeline', () => {
  const values = new Map<string, string>()
  const storage = {
    get length() {
      return values.size
    },
    key: (i: number) => [...values.keys()][i] ?? null,
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
    clear: () => values.clear(),
  }
  const project: Project = {
    id: 'P0',
    ownerId: localOwner.id,
    name: 'A',
    path: 'examples/a',
    intro: '',
    updated: 1,
    history: [{ ownerId: localOwner.id, stage: 'running', time: 1, files: [], evidence: [], conclusion: '' }],
  }
  const local = { ...project, id: 'other', name: 'B', path: '/test', responsible: '李一' }
  saveProject(storage, local)
  saveProject(storage, { ...project, responsible: '林二', updated: 10 })
  assert.deepEqual(loadProjects(storage, [project]), [{ ...project, responsible: '林二' }, local])
  saveProject(storage, { ...local, responsible: '林二' })
  assert.equal(loadProjects(storage, [project]).length, 2)
  assert.equal(loadProjects(storage, [project])[1]?.responsible, '林二')
})
