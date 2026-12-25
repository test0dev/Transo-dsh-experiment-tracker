import test from 'node:test'
import assert from 'node:assert/strict'
import { newExperiment } from '../src/data/projects.ts'
import { emptyBody } from '../src/data/protocol/model.ts'
import { experimentDocuments, planPath, sopPath } from '../src/data/experimentDocuments.ts'

test('Protocol Markdown uses the current record without adding or replacing project files', () => {
  const e = newExperiment('p', 'Review')
  e.goal = 'Objective'
  e.plan = '1. A\n2. B'
  e.deliverable = 'Summary'
  e.files = ['plan.md', 'sop.md']
  const docs = experimentDocuments(e, true)
  assert.deepEqual(docs.map(d => d.path), [planPath])
  assert.match(docs[0]!.text, /Objective[\s\S]+1\. A\n2\. B[\s\S]+Summary/)
  e.plan = 'New plan'
  assert.match(experimentDocuments(e, true)[0]!.text, /New plan/)
  assert.deepEqual(e.files, ['plan.md', 'sop.md'])
})

test('SOP preview uses the pinned revision offline and skips empty sections', () => {
  const e = newExperiment('p', 'Review')
  const body = emptyBody('Review SOP')
  body.sections[9] = 'Pinned text'
  body.designRef = { designId: 'archived-design', revision: 1 }
  e.sop = { id: 'archived', revision: 2, body }
  e.status = 3
  const original = structuredClone(e)
  const doc = experimentDocuments(e, true).find(d => d.path === sopPath)!
  assert.match(doc.name, /Review SOP · v2/)
  assert.match(doc.text, /实验流程\n\nPinned text/)
  assert.match(doc.text, /archived-design/)
  assert.doesNotMatch(doc.text, /待填写/)
  assert.deepEqual(e, original)
})
