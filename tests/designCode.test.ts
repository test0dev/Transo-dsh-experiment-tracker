import { initial } from './designFixtures.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  codeError,
  designTitle,
  nextCode,
  normalizeCode,
  numberDesigns,
  validCode,
} from '../src/data/designCode.ts'
import { make } from '../src/client/design/model.ts'
import { stepHistory } from '../src/client/design/history.ts'
import { referenceDesign, resolveDesigns } from '../src/client/templates/designLink.ts'
import { emptyBody } from '../src/data/protocol/model.ts'

test('design codes require one to three ASCII letters and exactly four digits', () => {
  for (const v of ['a0000', ' ab0012 ', 'XYZ9999']) assert.ok(validCode(normalizeCode(v)))
  for (const v of ['', '1234', 'A123', 'ABCD0000', 'B00000', 'A 1234', 'ß0001', '甲1234', 'A０１２３'])
    assert.equal(validCode(normalizeCode(v)), false)
  assert.equal(normalizeCode('xYz0003'), 'XYZ0003')
})
test('legacy numbering reserves existing codes, keeps IDs and is stable on reload', () => {
  const items = initial(true)
  const ids = items.map((d) => d.id)
  Reflect.deleteProperty(items[0]!, 'code')
  items[1]!.code = 'pl0001'
  items[2]!.code = 'PL0001'
  numberDesigns(items)
  assert.deepEqual(
    items.map((d) => d.id),
    ids,
  )
  assert.equal(items[1]!.code, 'PL0001')
  assert.equal(items[0]!.code, 'PL0002')
  assert.equal(new Set(items.map((d) => d.code)).size, items.length)
  assert.deepEqual(numberDesigns(structuredClone(items)), items)
  assert.equal(codeError('PL0001', items), 'duplicate')
  assert.equal(codeError('PL0001', items, items[1]!.id), null)
  assert.equal(nextCode('plate', items), 'PL0003')
  assert.equal(nextCode('plate', items, 'PL0003'), 'PL0004')
})
test('renumbering keeps undo history and protocol links on the same design ID', () => {
  const original = make('plate', 'Sample', true, 0)
  const current = { ...original, code: 'Z0012', updated: original.updated + 1 }
  const result = stepHistory(
    { past: [{ design: original, selection: [] }], future: [] },
    { design: current, selection: [] },
    false,
  )
  assert.equal(result?.design.code, current.code)
  const body = emptyBody('Example')
  body.designRef = referenceDesign(original.id, [original])
  const model = resolveDesigns(body, [current], true).figures[0]!.model!
  assert.equal(model.id, original.id)
  assert.equal(designTitle(model), 'Sample · Z0012')
  assert.equal(body.designRef.snapshot?.code, original.code)
})
