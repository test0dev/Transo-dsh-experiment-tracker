import { encodeDesign, readDesign } from '../src/data/designFile.ts'
import { designCsv } from '../src/client/design/designCsv.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  assign,
  markerFreeSize,
  moveMarks,
  make,
  load,
  validTemplate,
  parseGelScale,
  tick,
} from '../src/client/design/model.ts'
import {
  preferredLane,
  removeReference,
  applyTemplate,
  builtins,
  readTemplates,
  templateKey,
} from '../src/client/design/gelTemplates.ts'
import { recordEdit, stepHistory } from '../src/client/design/history.ts'

for (const family of ['protein', 'nucleic'] as const) {
  test(family + ' template imports by value and isolates snapshots across edits, undo and redo', () => {
    const d = make('gel', 'sample', true, 1, true, family)
    const item = builtins(family)[1]!
    d.gel!.kb = family === 'nucleic'
    d.gel!.guides = [0, 9]
    const next = { ...d, ...applyTemplate(d, item) }
    assert.equal(next.rowNames.length, next.rows)
    assert.equal(next.marks.length, next.rows * d.cols)
    assert.equal(next.marks.filter(Boolean).length, d.marks.filter(Boolean).length)
    for (const [i, m] of d.marks.entries()) {
      if (!m) continue
      const r = next.gel!.scale.indexOf(d.gel!.scale[Math.floor(i / d.cols)]!)
      assert.equal(next.marks[r * d.cols + (i % d.cols)], m)
    }
    assert.deepEqual(
      next.gel!.guides.map((i) => next.gel!.scale[i]),
      d.gel!.guides.map((i) => d.gel!.scale[i]),
    )
    item.bands[0]!.color = '#000000'
    assert.notEqual(next.gel!.template!.bands[0]!.color, item.bands[0]!.color)
    const before = { design: d, selection: [15] }
    const undo = stepHistory(
      recordEdit({ past: [], future: [] }, before),
      { design: next, selection: [] },
      false,
    )!
    assert.deepEqual(undo.design, d)
    assert.deepEqual(undo.selection, [15])
    assert.deepEqual(stepHistory(undo.stack, undo, true)!.design, next)
  })
  test(family + ' variable length scale and custom styling survive storage and unit display', () => {
    const d = make('gel', 'sample', true, 1, false, family)
    d.gel!.kb = family === 'nucleic'
    const item = builtins(family)[1]!
    const next = { ...d, ...applyTemplate(d, item) }
    assert.equal(next.rows, item.bands.length)
    assert.deepEqual(
      parseGelScale(next.gel!, item.bands.map((_, i) => tick(next.gel!, i)).join(',')),
      next.gel!.scale,
    )
    const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    try {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: { getItem: (k: string) => JSON.stringify(k === templateKey ? [item] : [next]) },
      })
      assert.deepEqual(readTemplates(), [{ ...item, ownerId: 'local-owner' }])
      assert.deepEqual(load(true), { error: false, items: [next] })
    } finally {
      if (old) Object.defineProperty(globalThis, 'localStorage', old)
      else Reflect.deleteProperty(globalThis, 'localStorage')
    }
  })
}
test('reject wrong family, duplicate values, invalid color, fractional bp and nonpositive values', () => {
  const item = builtins('nucleic')[0]!
  assert.throws(() => applyTemplate(make('gel', 'x', true, 1), item))
  for (const patch of [{ value: 0 }, { value: 6000.5 }, { value: item.bands[1]!.value }, { color: 'red' }]) {
    const v = structuredClone(item)
    Object.assign(v.bands[0]!, patch)
    assert.equal(validTemplate(v), false)
  }
})

test('reference catalog preserves distinct variants, colors and bright bands on import', () => {
  const markers = builtins('protein')
  const ladders = builtins('nucleic')
  assert.equal(markers.length, 12)
  assert.equal(ladders.length, 11)
  const all = [...markers, ...ladders]
  assert.equal(new Set(all.map((x) => x.id)).size, 23)
  assert.deepEqual(
    markers.filter((x) => x.name === '26616').map((x) => x.version),
    ['180 kDa', '170 kDa'],
  )
  const colors = markers.flatMap((x) => x.bands.map((b) => b.color))
  assert.equal(colors.length, 123)
  assert.deepEqual([...new Set(colors)].sort(), ['#329B69', '#367FC2', '#C95B91', '#D95961', '#DB7A39'])
  const bands = ladders.flatMap((x) => x.bands)
  assert.equal(bands.length, 120)
  assert.equal(bands.filter((b) => b.highlight).length, 18)
  for (const x of all) {
    const result = applyTemplate(make('gel', 'test', true, 0, false, x.family), x)
    assert.deepEqual(result.gel?.template, x)
    assert.deepEqual(
      result.gel?.scale,
      x.bands.map((b) => b.value),
    )
  }
})

for (const family of ['protein', 'nucleic'] as const) {
  test(family + ' lane imports protect sample columns, carry metadata and survive reload', () => {
    const d = make('gel', 'test', true, 0, false, family)
    const [first, second] = builtins(family)
    d.marks[0] = 1
    d.colNames[0] = 'Sample'
    assert.equal(preferredLane(d, []), 1)
    assert.equal(preferredLane(d, [0, d.cols]), 0)
    const one = { ...d, ...applyTemplate(d, first!, 1) }
    assert.equal(one.cols, d.cols)
    assert.equal(one.gel!.references![1]!.brand, first!.brand)
    assert.equal(assign(one, [1], 1).marks[1], 0)
    assert.equal(moveMarks(one, [0], 0, 1), undefined)
    const two = { ...one, ...applyTemplate(one, second!, 0) }
    assert.equal(two.cols, d.cols + 1)
    assert.equal(two.colNames[1], 'Sample')
    assert.equal(two.marks[two.gel!.scale.indexOf(d.gel!.scale[0]!) * two.cols + 1], 1)
    assert.deepEqual(two.gel!.references, { 0: second, 2: first })
    for (const template of [first!, second!])
      assert.ok(template.bands.every((b) => two.gel!.scale.includes(b.value)))
    const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    try {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: { getItem: () => JSON.stringify([two]) },
      })
      assert.deepEqual(load(true).items[0]?.gel?.references, two.gel!.references)
    } finally {
      if (old) Object.defineProperty(globalThis, 'localStorage', old)
      else Reflect.deleteProperty(globalThis, 'localStorage')
    }
    assert.deepEqual(removeReference(two, 0).gel!.references, { 2: first })
    assert.equal(applyTemplate(two, first!, 0).cols, two.cols)
    assert.throws(() => applyTemplate(two, first!, -1))
  })
}

for (const family of ['protein', 'nucleic'] as const) {
  test(family + ' reference insertion keeps readings in the original lane and at their scale value', () => {
    const d = make('gel', 'mock', true, 1, false, family)
    const values = [{ metric: 'Mock', value: 0, unit: 'AU' }]
    d.readings = { [2 * d.cols + 1]: values }
    const next = { ...d, ...applyTemplate(d, builtins(family)[0]!, 1) }
    assert.equal(next.cols, d.cols + 1)
    assert.equal(markerFreeSize(next), next.rows * d.cols)
    const row = next.gel!.scale.indexOf(d.gel!.scale[2]!)
    assert(row >= 0)
    assert.deepEqual(next.readings, { [row * next.cols + 2]: values })
    assert.deepEqual(readDesign(encodeDesign(next), 'test.gel').readings, next.readings)
    assert.throws(() => readDesign(encodeDesign({ ...next, readings: { 1: values } }), 'test.gel'))
    const csv = designCsv(next, true)
    assert(!csv.includes('"L2",'))
    assert.equal(csv.trim().split('\n').length, 1 + next.rows * (next.cols - 1))
    assert.equal(moveMarks(next, [row * next.cols + 2], row * next.cols + 2, row * next.cols + 1), undefined)
  })
}
