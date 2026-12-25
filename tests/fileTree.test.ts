import test from 'node:test'
import assert from 'node:assert/strict'
import { fileTree } from '../src/client/fileTree.ts'

const scope = 'experiments/TEST-0002'
const other = 'experiments/TEST-0001/analysis/source.csv'
const entries = [
  'project.md', 'experiments/', scope + '/', scope + '/raw/', scope + '/raw/sample.csv',
  scope + '/plan.md', scope + '/sop.md', other, 'experiments/TEST-0001/private.txt',
].map(path => ({ path: path.replace(/\/$/, ''), folder: path.endsWith('/'), size: 0, modified: 0 }))

test('Experiment tree starts inside the experiment and keeps only explicitly linked external files', () => {
  const { tree, references } = fileTree(entries, scope, [other, scope + '/plan.md'], '', true)
  assert.deepEqual([...tree.keys()], [scope, scope + '/raw'])
  assert.deepEqual(tree.get(scope)?.map(e => e.path.slice(scope.length)), ['/raw', '/plan.md', '/sop.md'])
  assert.deepEqual(references, [other])
  assert.deepEqual(fileTree(entries, scope, [other], 'source', true).references, [other])
  assert.equal(fileTree(entries, scope, [other], 'private', true).tree.size, 0)
  assert.equal(fileTree(entries, scope, [], 'sample', true).tree.get(scope)?.[0]?.path, scope + '/raw')
})

test('Project tree and legacy linked-only views preserve their roots', () => {
  assert.deepEqual(fileTree(entries, '', undefined, '', true).tree.get('')?.map(e => e.path), ['experiments', 'project.md'])
  assert.deepEqual(fileTree(entries, '', ['project.md'], '', true).tree.get('')?.map(e => e.path), ['project.md'])
})
