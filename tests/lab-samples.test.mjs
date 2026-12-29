import assert from 'node:assert/strict'
import { test } from 'node:test'
import { call, callErr, tempLab } from './labHelpers.mjs'

async function seedTree(ctx) {
  const fridge = await call(ctx, 'storage.add', { name: 'Fridge A' })
  const cab = await call(ctx, 'storage.add', { parent: fridge.id, name: 'Cabinet 1' })
  const shelf = await call(ctx, 'storage.add', { parent: cab.id, name: 'Shelf 2' })
  const pos = await call(ctx, 'storage.add-positions', { parent: shelf.id, names: 'P1,P2' })
  return pos.items.map((p) => p.id)
}

test('storage tree enforces four levels and exposes paths', async () => {
  const { ctx, cleanup } = await tempLab()
  try {
    const [p1] = await seedTree(ctx)
    const tree = await call(ctx, 'storage.tree')
    assert.equal(tree.tree[0].children[0].children[0].children[0].path, 'Fridge A / Cabinet 1 / Shelf 2 / P1')
    assert.equal((await callErr(ctx, 'storage.add', { parent: p1, name: 'x' })).code, 'state')
    assert.equal((await callErr(ctx, 'storage.add', { name: 'Fridge A' })).code, 'conflict')
  } finally {
    await cleanup()
  }
})

test('sample lifecycle writes a circulation log', async () => {
  const { ctx, cleanup } = await tempLab('alice')
  try {
    const [p1, p2] = await seedTree(ctx)
    const created = await call(ctx, 'samples.create', { name: 'Plasma 1', location: p1, tags: 'a,b' })
    const s = created.items[0]
    assert.equal(s.status, 'in_stock')
    assert.equal(s.barcode, s.id)
    assert.equal((await callErr(ctx, 'samples.create', { name: 'dup', location: p1 })).code, 'conflict')
    const dispensed = await call(ctx, 'samples.dispense', { id: s.id, to: 'bob', purpose: 'assay' })
    assert.equal(dispensed.status, 'dispensed')
    assert.equal(dispensed.locationId, undefined)
    assert.equal((await callErr(ctx, 'samples.dispense', { id: s.id, to: 'carol' })).code, 'state')
    const transit = await call(ctx, 'samples.transfer', { id: s.id, to: 'carol' })
    assert.equal(transit.status, 'in_transit')
    const returned = await call(ctx, 'samples.return', { id: s.id, location: p2 })
    assert.equal(returned.status, 'in_stock')
    assert.equal(returned.locationPath, 'Fridge A / Cabinet 1 / Shelf 2 / P2')
    const kids = await call(ctx, 'samples.derive', { id: s.id, count: 2, name: 'Aliquot' })
    assert.equal(kids.items.length, 2)
    assert.equal(kids.items[0].parentId, s.id)
    const discarded = await call(ctx, 'samples.discard', { id: s.id, reason: 'expired' })
    assert.equal(discarded.status, 'discarded')
    const got = await call(ctx, 'samples.get', { id: s.barcode })
    assert.deepEqual(got.events.map((e) => e.action).reverse(), [
      'register',
      'dispense',
      'transfer',
      'return',
      'derive-parent',
      'discard',
    ])
    assert.equal(
      got.events.every((e) => e.operator === 'alice'),
      true,
    )
    assert.equal(got.lineage.descendants.length, 2)
    const first = got.events[got.events.length - 1]
    assert.equal(first.toLocation, 'Fridge A / Cabinet 1 / Shelf 2 / P1')
  } finally {
    await cleanup()
  }
})

test('custom sample type fields are validated', async () => {
  const { ctx, cleanup } = await tempLab()
  try {
    await call(ctx, 'config.set', {
      name: 'custom-fields',
      value: {
        sampleTypes: {
          blood: {
            label: 'Blood',
            fields: [
              { key: 'volume', label: 'Volume', type: 'number', required: true, unit: 'mL' },
              { key: 'tube', type: 'select', options: ['EDTA', 'Heparin'] },
            ],
          },
        },
      },
    })
    assert.equal((await callErr(ctx, 'samples.create', { name: 'x', type: 'blood' })).code, 'invalid')
    assert.equal(
      (await callErr(ctx, 'samples.create', { name: 'x', type: 'blood', fields: { volume: 'abc' } })).code,
      'invalid',
    )
    const ok = await call(ctx, 'samples.create', {
      name: 'x',
      type: 'blood',
      fields: { volume: '3.5', tube: 'EDTA' },
    })
    assert.equal(ok.items[0].fields.volume, 3.5)
    const found = await call(ctx, 'samples.list', { q: 'heparin' })
    assert.equal(found.total, 0)
    assert.equal((await call(ctx, 'samples.list', { q: 'edta' })).total, 1)
  } finally {
    await cleanup()
  }
})

test('position capacity and bulk actions', async () => {
  const { ctx, cleanup } = await tempLab()
  try {
    const [p1, p2] = await seedTree(ctx)
    const made = await call(ctx, 'samples.create', { name: 'tube', count: 3 })
    const ids = made.items.map((s) => s.id)
    const res = await call(ctx, 'samples.bulk', { ids, action: 'store', locations: [p1, p1, p2] })
    assert.deepEqual(
      res.results.map((r) => r.ok),
      [true, false, true],
    )
    assert.match(res.results[1].error, /full/)
    const view = await call(ctx, 'samples.view-save', { name: 'in fridge', filter: { status: 'in_stock' } })
    assert.equal(view.views.length, 1)
    const list = await call(ctx, 'samples.list', { status: 'in_stock', location: p1 })
    assert.equal(list.total, 1)
    assert.equal((await callErr(ctx, 'storage.remove', { id: p1 })).code, 'conflict')
  } finally {
    await cleanup()
  }
})

test('sample and stock share positions, paths and capacity without reserving defaults', async () => {
  const { ctx, cleanup } = tempLab()
  try {
    const [p1, p2] = await seedTree(ctx)
    const tree = async () => (await call(ctx, 'storage.tree')).tree[0].children[0].children[0]
    const { id } = await call(ctx, 'materials.create', {
      code: 'DEMO-BOX', name: 'Demo box', baseUnit: 'pcs', locationId: p1,
    })
    assert.equal((await tree()).children[0].occupied, 0)
    assert.equal((await callErr(ctx, 'storage.remove', { id: p1 })).code, 'conflict')
    await callErr(ctx, 'materials.update', { id, locationId: (await tree()).id })
    const receive = { material: id, lotNo: 'demo', qty: 10 }
    const { batch } = await call(ctx, 'batches.receive', receive)
    assert.equal(batch.locationId, p1)
    await call(ctx, 'batches.receive', receive)
    assert.equal((await tree()).children[0].occupied, 1)
    assert.equal((await callErr(ctx, 'samples.create', { name: 'Box', location: p1 })).code, 'conflict')
    await call(ctx, 'storage.update', { id: (await tree()).id, name: 'Renamed' })
    const detail = await call(ctx, 'materials.get', { id })
    assert.match(detail.material.locationText, /Renamed \/ P1$/)
    assert.equal(detail.batches[0].locationText, detail.material.locationText)
    await call(ctx, 'batches.update', { id: batch.id, locationId: p2 })
    await call(ctx, 'samples.create', { name: 'Box', location: p1 })
    assert.equal((await callErr(ctx, 'batches.update', { id: batch.id, locationId: p1 })).code, 'conflict')
    assert.equal((await callErr(ctx, 'batches.receive', { ...receive, lotNo: 'other' })).code, 'conflict')
    await call(ctx, 'stock.issue', { batch: batch.id, qty: 20 })
    assert.equal((await tree()).children[1].occupied, 0)
    await call(ctx, 'samples.create', { name: 'Box 2', location: p2 })
    assert.equal((await callErr(ctx, 'stock.return', { batch: batch.id, qty: 1 })).code, 'conflict')
    await call(ctx, 'materials.update', { id, locationId: '' })
    assert.equal((await call(ctx, 'materials.get', { id })).material.locationText, undefined)
    assert.equal((await call(ctx, 'doctor')).ok, true)
  } finally {
    await cleanup()
  }
})
