import { initial, plateSample } from './designFixtures.ts'
import { test } from 'node:test'
import { wellReadings, readingSeries, cellReading, readingColor } from '../src/client/design/readings.ts'
import { notesText } from '../src/client/design/notes.ts'
import assert from 'node:assert/strict'
import {
  plateGrid,
  wellsInBox,
  plateSummary,
  kinds,
  make,
  sizes,
  rectangle,
  removeLabel,
  load,
} from '../src/client/design/model.ts'

test('each layout makes a blank, correctly sized, independent design', () => {
  for (const kind of kinds)
    for (const [i, [rows, cols]] of sizes[kind].entries()) {
      const d = make(kind, 'mock', true, i)
      assert.equal(d.marks.length, rows * cols)
      assert.equal(d.rowNames.length, rows)
      assert.equal(d.colNames.length, cols)
      assert.ok(d.marks.every((m) => m === 0))
      assert.notEqual(d.id, make(kind, 'mock', true, i).id)
    }
})
test('drag rectangle works in both directions across columns', () => {
  const d = make('plate', '', true, 0)
  assert.deepEqual(rectangle(d, 2, 4), [1, 2, 4, 5])
  assert.deepEqual(rectangle(d, 4, 2), [1, 2, 4, 5])
  assert.deepEqual(rectangle(d, 5, 5), [5])
})
test('removing a group retains the other colors and preserves undo source', () => {
  const d = make('plate', '', true, 0)
  d.marks = [1, 2, 3, 4, 0, 2]
  const out = removeLabel(d, 1)
  assert.deepEqual(out.marks, [1, 0, 2, 3, 0, 0])
  assert.equal(out.labels[1]?.color, d.labels[2]?.color)
  assert.deepEqual(d.marks, [1, 2, 3, 4, 0, 2])
})
test('roundtrip persisted designs, empty collection and malformed storage', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const designs = initial(true)
  let raw = JSON.stringify(designs)
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => raw } })
  try {
    assert.deepEqual(load(true), { items: designs, error: false })
    const custom = plateSample(true)
    custom.labels[0]!.color = '#fFaB03'
    raw = JSON.stringify([custom])
    assert.deepEqual(load(true), { items: [custom], error: false })
    custom.labels[0]!.color = 'invalid'
    raw = JSON.stringify([custom])
    assert.equal(load(true).error, true)
    raw = '[]'
    assert.deepEqual(load(true).items, [])
    raw = '[{'
    assert.equal(load(true).error, true)
    raw = JSON.stringify([{ ...designs[0], marks: [55] }])
    assert.equal(load(true).error, true)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

import { parseGelScale, newGel, validScale, tick, unit } from '../src/client/design/model.ts'
import { gelGeometry } from '../src/client/design/gelDrawing.ts'
test('gel presets have independent scales and unit switching preserves bp values', () => {
  const a = newGel('protein'),
    b = newGel('nucleic')
  assert.equal(unit(a), 'kDa')
  assert.equal(unit(b), 'bp')
  assert.ok(validScale(a.scale) && validScale(b.scale))
  const old = tick(b, 3)
  b.kb = true
  assert.equal(unit(b), 'kb')
  assert.equal(Number(tick(b, 3)) * 1000, Number(old))
  assert.ok(!validScale([0]) && !validScale(Array(12).fill(1)))
  assert.ok(!validScale([...a.scale].reverse()))
})
test('all gel grids leave reference rails outside editable cells', () => {
  for (const family of ['protein', 'nucleic'] as const)
    for (const n of sizes.gel.keys()) {
      const d = make('gel', 'Demo', false, n, family)
      assert.equal(d.gel?.family, family)
      for (const [w, h] of [
        [750, 380],
        [1000, 650],
      ] as const) {
        const { left, top, dx, dy } = gelGeometry(d, w, h, false)
        assert.ok(left > 0 && top > 0 && dx > 0 && dy > 0)
        assert.ok(left + dx * d.cols < w && top + dy * d.rows < h)
      }
    }
})
test('old gel opens without dropping the original marks, no automatic write', () => {
  const old = make('gel', 'old', true, 0)
  old.marks[1] = 1
  delete old.gel
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => JSON.stringify([old]) },
  })
  try {
    const state = load(true)
    assert.equal(state.error, false)
    assert.equal(state.items[0]?.gel?.family, 'protein')
    assert.deepEqual(state.items[0]?.marks, old.marks)
    assert.equal(state.items[0]?.id, old.id)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

import { moveMarks, home, zoomAt, cellName } from '../src/client/design/model.ts'

test('group move is atomic across overlaps, collisions and row boundaries', () => {
  const d = make('plate', 'test', true, 0)
  d.marks = [1, 2, 0, 0, 0, 3]
  assert.deepEqual(moveMarks(d, [0, 1], 0, 1), { targets: [1, 2], marks: [0, 1, 2, 0, 0, 3] })
  assert.equal(moveMarks(d, [0, 1], 0, 2), undefined)
  assert.equal(moveMarks(d, [0, 1], 0, 4), undefined)
  assert.equal(moveMarks(d, [0, 1], 0, -1), undefined)
  assert.deepEqual(d.marks, [1, 2, 0, 0, 0, 3])
})
test('all graphics support moving into a free cell and reading its identity', () => {
  for (const kind of ['plate', 'flow', 'gel'] as const) {
    const d = make(kind, 'Demo', false, 0)
    d.marks[0] = 1
    const last = d.marks.length - 1
    assert.notEqual(cellName(d, 0), cellName(d, last))
    const out = moveMarks(d, [0], 0, last)!
    assert.equal(out.marks[last], 1)
    assert.equal(out.marks[0], 0)
    assert.equal(moveMarks(d, [last], last, 1), undefined)
  }
})
test('zoom keeps the pointed object fixed after panning and clamps both limits', () => {
  const p = { x: 31, y: -11, scale: 1 }
  const v = zoomAt(p, 2, 71, 9)
  assert.equal(v.x + 40 * v.scale, 71)
  assert.equal(v.y + 20 * v.scale, 9)
  assert.deepEqual(zoomAt(v, 1, 71, 9), p)
  assert.equal(zoomAt(home, 0.01, 0, 0).scale, 0.4)
  assert.equal(zoomAt(home, 12, 0, 0).scale, 6)
})

import {
  assign,
  conditions,
  erase,
  patchWells,
  countMarks,
  concentration,
} from '../src/client/design/model.ts'
test('multiple conditions survive label deletion and promote the next condition', () => {
  const d = make('plate', 'test', true, 0)
  Object.assign(d, assign(d, [0, 1], 1))
  Object.assign(d, assign(d, [0, 1], 3, 'add'))
  Object.assign(d, patchWells(d, [0], { name: 'A', note: 'note', sampled: true }))
  assert.deepEqual(conditions(d, 0), [1, 3])
  const next = removeLabel(d, 0)
  assert.deepEqual(conditions(next, 0), [2])
  assert.equal(next.wells?.[0]?.note, 'note')
  assert.deepEqual(conditions(d, 0), [1, 3])
  assert.equal(
    concentration({ ...d.labels[0]!, concentration: 'X', numeratorUnit: 'a', denominatorUnit: 'b' }),
    'X a/b',
  )
})
test('well metadata moves with marks and prevents collisions even without groups', () => {
  const d = make('plate', 'test', true, 0)
  Object.assign(d, patchWells(d, [0], { name: 'left' }))
  Object.assign(d, patchWells(d, [1], { name: 'right' }))
  Object.assign(d, patchWells(d, [0, 1], { sampled: true, color: '#abcdef' }))
  assert.equal(countMarks(d), 2)
  assert.equal(moveMarks(d, [0], 0, 1), undefined)
  const moved = moveMarks(d, [0, 1], 0, 3)!
  assert.equal(moved.wells?.[3]?.name, 'left')
  assert.equal(moved.wells?.[4]?.name, 'right')
  assert.equal(moved.wells?.[3]?.sampled, true)
  assert.equal(moved.wells?.[0], undefined)
  assert.equal(countMarks({ ...d, ...erase(d, [0, 1]) }), 0)
})

import { withConcentration, labelUnit } from '../src/client/design/model.ts'
test('concentration annotations support simple and compound units, zero and clearing', () => {
  const original = { name: 'Alpha', color: '#20897f' }
  const compound = withConcentration(original, ' 0 ', 'μg/mL')
  assert.equal(labelUnit(compound), 'μg/mL')
  assert.equal(concentration(compound), '0 μg/mL')
  const simple = withConcentration(compound, 'X', 'mM')
  assert.equal(concentration(simple), 'X mM')
  assert.equal(simple.denominatorUnit, '')
  const cleared = withConcentration(simple, '  ', 'mM')
  assert.equal(concentration(cleared), '')
  assert.equal(labelUnit(cleared), '')
  assert.equal(cleared.color, original.color)
})
test('all plate layouts expose unique coordinates including both corners', () => {
  const last = ['B3', 'C4', 'D6', 'F8', 'H12', 'P24']
  for (const index of sizes.plate.keys()) {
    const d = make('plate', 'Demo', true, index)
    const names = d.marks.map((_, i) => cellName(d, i))
    assert.equal(names[0], 'A1')
    assert.equal(names.at(-1), last[index])
    assert.equal(new Set(names).size, d.marks.length)
  }
})

test('plate example keeps annotations and condition settings independent', () => {
  const d = plateSample(true)
  assert.equal(countMarks(d), 82)
  assert.equal(Object.values(d.wells!).filter((w) => w.sampled).length, 16)
  assert.deepEqual(conditions(d, 1), [1, 6])
  assert.ok(
    d.labels.every(
      (l) => concentration(l) && l.stockUnit && l.stock && l.additionUL && l.note && !l.colorGroupName,
    ),
  )
  assert.ok(Object.values(d.wells!).every((w) => w.name && w.note && w.color))
  assert.match(plateSummary(d, true), /DEMO-096.*100 μL.*10%/)
  assert.equal(removeLabel(d, 0).labels[0]?.additionUL, 2)
  assert.equal(withConcentration(d.labels[0]!, '', '').stock, 100)
  assert.notEqual(d.id, plateSample(true).id)
})

test('plate names and notes stay independent from legacy groups', () => {
  const plate = make('plate', '', true, 0)
  assert.equal(plate.labels[0]!.name, '条件 A')
  assert.equal(make('flow', '', true, 0).labels[0]!.name, '分组 A')
  const old = {
    ...plate.labels[0]!,
    name: '自定义',
    colorGroupName: '旧色组',
    colorGroupHex: '#64788e',
    note: '测试',
  }
  assert.deepEqual(withConcentration(old, '2', 'nM'), {
    ...old,
    concentration: '2',
    numeratorUnit: 'nM',
    denominatorUnit: '',
  })
})

test('reading tiles and marquee selection use the full cell center without the layout caption offset', () => {
  const d = plateSample(true)
  const view = { scale: 1.4, x: -30, y: 18 }
  for (const width of [372, 722]) {
    const grid = plateGrid(d, width, 395, true)
    assert.equal(grid.offset, 0)
    assert.ok(plateGrid(d, width, 395).offset > 0)
    for (const i of [0, 40, 95]) {
      const x = view.x + view.scale * (grid.left + (i % d.cols + 0.5) * grid.dx)
      const y = view.y + view.scale * (grid.top + (Math.floor(i / d.cols) + 0.5) * grid.dy)
      assert.deepEqual(wellsInBox(d, grid, view, { left: x - 1, top: y - 1, width: 2, height: 2 }), [i])
    }
  }
})

test('marquee uses visible well centers at every plate size after zoom and pan', () => {
  for (const size of sizes.plate.keys()) {
    const d = make('plate', '', true, size)
    const grid = plateGrid(d, 800, 560)
    const view = { scale: 1.4, x: -30, y: 18 }
    const box = {
      left: view.x + view.scale * grid.left,
      top: view.y + view.scale * grid.top,
      width: grid.dx * 2 * view.scale,
      height: grid.dy * 2 * view.scale,
    }
    assert.deepEqual(wellsInBox(d, grid, view, box), [0, 1, d.cols, d.cols + 1])
    assert.deepEqual(wellsInBox(d, grid, view, { ...box, width: 1 }), [])
  }
})

import { recordEdit, stepHistory, type DesignHistory } from '../src/client/design/history.ts'

test('history restores design and selection together and preserves current pin', () => {
  const design = plateSample(true)
  const before = { design, selection: [1, 2] }
  const after = { design: { ...design, ...erase(design, before.selection), pinned: true }, selection: [] }
  const stack = recordEdit({ past: [], future: [] }, before)
  const undo = stepHistory(stack, after, false)!
  assert.deepEqual(undo.selection, [1, 2])
  assert.deepEqual(undo.design, { ...design, pinned: true })
  assert.equal(stepHistory(undo.stack, undo, false), undefined)
  const redo = stepHistory(undo.stack, undo, true)!
  assert.deepEqual(redo.design, after.design)
  assert.deepEqual(redo.selection, [])
  assert.equal(recordEdit(undo.stack, undo).future.length, 0)
})
test('history retains only the last 60 edits', () => {
  let stack: DesignHistory = { past: [], future: [] }
  const d = make('doc', '', true, 0)
  for (let i = 0; i < 70; i++)
    stack = recordEdit(stack, { design: { ...d, notes: String(i) }, selection: [] })
  assert.equal(stack.past.length, 60)
  assert.equal(stack.past[0]!.design.notes, '10')
})

test('gel scales round-trip in the displayed unit and reject incomplete values', () => {
  for (const g of [newGel('protein'), newGel('nucleic'), { ...newGel('nucleic'), kb: true }]) {
    const text = g.scale.map((_, i) => tick(g, i)).join('，')
    assert.deepEqual(parseGelScale(g, text), g.scale)
    assert.equal(parseGelScale(g, '2,1'), null)
    if (g.kb) assert.equal(parseGelScale(g, text.replace(/^5/, '5.0005')), null)
  }
})
test('gel marquee excludes reference rails and selects lane centers', () => {
  for (const family of ['protein', 'nucleic'] as const) {
    const d = make('gel', '', true, 2, family)
    const grid = { ...gelGeometry(d, 800, 450, false), offset: 0 }
    assert.deepEqual(wellsInBox(d, grid, home, { left: 0, top: 0, width: grid.left, height: 450 }), [])
    assert.deepEqual(
      wellsInBox(d, grid, home, {
        left: 0,
        top: 0,
        width: grid.left + grid.dx * 2,
        height: grid.top + grid.dy * 2,
      }),
      [0, 1, 12, 13],
    )
  }
})

test('legacy notes have readable headings and bullets without changing Markdown or times', () => {
  const rendered = notesText('【示例】\r\n目的：展示\n· 第一项\n• 第二项\n12:30\nhttps://example.org')
  assert.match(rendered, /^\*\*示例\*\*/)
  assert.match(rendered, /\*\*目的\*\*　展示/)
  assert.match(rendered, /- 第一项\n- 第二项\n12:30\nhttps:\/\/example.org$/)
  const markdown = '## 示例\n```\n标签：内容\n```'
  assert.equal(notesText(markdown), markdown)
})

test('plate comparison separates units and repeated readings, retaining zero and missing wells', () => {
  const d = plateSample(true)
  assert.deepEqual(readingSeries(d).map(s => s.values.size), [82, 82])
  d.wells = {
    0: { readings: [
      { metric: 'X', value: 0, unit: 'AU' },
      { metric: 'X', value: 9, unit: 'AU' },
      { metric: 'X', value: 10, unit: 'mV' },
    ] },
    2: { readings: [{ metric: 'Y', value: 4 }, { metric: 'X', value: -3, unit: 'AU' }] },
  }
  const series = readingSeries(d)
  assert.deepEqual(series.map(row => row.label), ['X (AU) #1', 'X (AU) #2', 'X (mV)', 'Y'])
  const x = series[0]!
  assert.deepEqual([x.min, x.max], [-3, 0])
  assert.equal(x.values.get(0), 0)
  assert.equal(x.values.get(1), undefined)
  assert.equal(series[1]!.values.get(0), 9)
  assert.notEqual(readingColor(x, 0), readingColor(x, -3))
  assert.match(readingColor(series[1]!, 9), /^#[0-9a-f]{6}$/)
  assert.equal(cellReading(0.5650000000000001, 28), '0.565')
  assert.notEqual(cellReading(0.00000004, 28), '0')
})

test('legacy readings only use explicit note segments and respect edits and deletions', () => {
  const note = '空白（稀释液 100 μL）· 复孔 R2 · 模拟读数 14.7 a.u.'
  const d = plateSample(true)
  d.wells = { 0: { note }, 1: { note: '色卡 S01 · 复孔 R1 · 模拟读数 0 a.u.' } }
  const before = JSON.stringify(d)
  const [series] = readingSeries(d)
  assert.equal(series?.label, '模拟读数 (a.u.)')
  assert.equal(series?.fromNotes, true)
  assert.deepEqual([...series!.values], [[0, 14.7], [1, 0]])
  assert.equal(JSON.stringify(d), before)
  assert.deepEqual(wellReadings({ note: 'S01 · 100 μL · 复孔 R2 · 读数待测' }), [])
  assert.deepEqual(wellReadings({ note, readings: [] }), [])
  const readings = [{ metric: 'X', value: 1 }]
  assert.deepEqual(wellReadings({ note, readings }), readings)
})

test('library examples have two simulated metrics per marked position without populating new designs', () => {
  for (const zh of [true, false]) {
    for (const d of initial(zh)) {
      if (d.kind === 'doc') continue
      assert.deepEqual(readingSeries(d).map(row => row.values.size), [countMarks(d), countMarks(d)])
      assert.match(d.notes, /模拟|Simulated/)
      assert.equal(readingSeries(make(d.kind, 'empty', zh, 0)).length, 0)
    }
  }
})
