import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parsePreferences } from '../src/client/preferences.ts'
import {
  careKey,
  moveRecord,
  parseRegistry,
  saveRack,
  saveEntry,
  slots,
  locationOf,
  type Rack,
  type Entry,
} from '../src/client/careModel.ts'
const rack: Rack = { kind: 'animal', name: 'Room 1', id: 'r', rows: 2, columns: 3 }
const record: Entry = {
  kind: 'animal',
  id: '1',
  code: 'A',
  name: 'One',
  responsible: '',
  note: '',
  rack: 'r',
  slot: 'B2',
  archived: false,
}
const db = saveEntry(saveRack(parseRegistry(null), rack), record, 10)
test('care supports default home and local round trip', () => {
  assert.equal(parsePreferences({ home: 'care' }).home, 'care')
  assert.deepEqual(parseRegistry(JSON.stringify(db)), db)
  assert.deepEqual(slots(rack), ['A1', 'A2', 'A3', 'B1', 'B2', 'B3'])
  assert.throws(() => parseRegistry('{"racks":[],"records":[{}]}'))
})
test('position cannot be reused or assigned to an incompatible record', () => {
  assert.throws(() => saveEntry(db, { ...record, id: '2', code: 'B' }), /occupied/)
  assert.throws(() => saveEntry(db, { ...record, id: '2', kind: 'cell' }), /position/)
  assert.throws(() => saveEntry(db, { ...record, slot: 'B4' }), /position/)
  assert.throws(() => saveEntry(db, { ...record, id: '2', code: ' a ', slot: 'A1' }), /code/)
  assert.throws(() => saveRack(db, { ...rack, rows: 1 }), /occupied/)
  assert.throws(() => saveRack(db, { ...rack, kind: 'cell' }), /occupied/)
  assert.throws(() => saveRack(db, { ...rack, columns: 1.5 }), /size/)
})
test('moving and archiving release positions, restore keeps history and cannot displace a new record', () => {
  const moved = saveEntry(db, { ...record, slot: 'A1' }, 20)
  assert.equal(locationOf(moved, moved.records[0]!), 'Room 1 · A1')
  const archived = saveEntry(moved, { ...moved.records[0]!, archived: true }, 30)
  assert.equal(archived.records[0]?.slot, '')
  const filled = saveEntry(archived, { ...record, id: '2', code: 'B', slot: 'A1' })
  assert.throws(() => saveEntry(filled, { ...record, slot: 'A1' }), /occupied/)
  const restored = saveEntry(filled, { ...record, rack: '', slot: '' }, 40)
  assert.deepEqual(
    restored.records[0]?.history.map((e) => e.action),
    ['restore', 'archive', 'move', 'create'],
  )
  assert.equal(restored.records[0]?.history[1]?.location, 'Room 1 · A1')
  assert.equal(db.records[0]?.slot, 'B2')
})

test('drag within a rack and between same-kind racks keeps occupancy and history consistent', () => {
  const source = saveRack(db, { ...rack, id: 'a3', name: 'Room 2' })
  const item = source.records[0]!
  const find = (data: typeof source) => data.records.find((i) => i.id === item.id)!
  const moved = moveRecord(source, item, 'r', 'A3')
  assert.equal(find(moved).slot, 'A3')
  assert.ok(!moved.records.some((i) => i.rack === 'r' && i.slot === 'B2'))
  const other = moveRecord(moved, find(moved), 'a3', 'B2')
  assert.equal(locationOf(other, find(other)), 'Room 2 · B2')
  assert.equal(find(other).history.length, item.history.length + 2)
  assert.equal(find(other).history[0]?.action, 'move')
  assert.equal(other.records.length, source.records.length)
  assert.equal(moveRecord(source, item, 'r', 'B2'), source)
  assert.throws(() => moveRecord(source, item, 'missing', 'A2'), /position/)
  assert.throws(() => moveRecord(moved, item, 'a3', 'B1'), /conflict/)
})

test('person and project survive a rack move, archive and reload without changing older records', () => {
  assert.equal(parseRegistry(JSON.stringify(db)).records[0]?.project, undefined)
  const linked = saveEntry(db, { ...record, responsible: '陈一', project: 'P-123' })
  const moved = moveRecord(linked, linked.records[0]!, 'r', 'B2')
  const archived = saveEntry(moved, { ...moved.records[0]!, archived: true })
  const item = parseRegistry(JSON.stringify(archived)).records[0]!
  assert.equal(item.responsible, '陈一')
  assert.equal(item.project, 'P-123')
  assert.throws(() => parseRegistry(JSON.stringify({ ...db, records: [{ ...item, project: 123 }] })))
})

test('legacy racks acquire stable codes and reject duplicate edits', () => {
  const data = parseRegistry(
    JSON.stringify({
      racks: [
        rack,
        { ...rack, id: 's', name: 'Room 2', code: 'AN-001' },
        { ...rack, id: 'c', name: 'Room 3', kind: 'cell' },
      ],
      records: [],
    }),
  )
  assert.deepEqual(
    data.racks.map((r) => r.code),
    ['AN-002', 'AN-001', 'CL-001'],
  )
  assert.throws(() => saveRack(data, { ...rack, code: ' an-001 ' }), /rackCode/)
  const updated = saveRack(data, { ...data.racks[0]!, name: 'Renamed' })
  assert.equal(parseRegistry(JSON.stringify(updated)).racks.find((r) => r.id === 'r')?.code, 'AN-002')
})
