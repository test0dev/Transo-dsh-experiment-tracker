import assert from 'node:assert/strict'
import { test } from 'node:test'
import { call, callErr, tempLab } from './labHelpers.mjs'

test('batches, units, FEFO issue, return, stocktake, scrap and doctor', async () => {
  const { ctx, cleanup } = await tempLab()
  try {
    const mat = await call(ctx, 'materials.create', {
      code: 'NaCl',
      name: 'Sodium chloride',
      baseUnit: 'g',
      units: [{ name: 'kg', factor: 1000 }],
      minStock: 500,
    })
    const a = await call(ctx, 'batches.receive', {
      material: 'NaCl',
      lotNo: 'L1',
      qty: 1,
      unit: 'kg',
      expiry: '2099-02-01',
    })
    const b = await call(ctx, 'batches.receive', {
      material: mat.id,
      lotNo: 'L2',
      qty: 800,
      expiry: '2099-01-01',
    })
    assert.equal(a.batch.qty, 1000)
    const top = await call(ctx, 'batches.receive', { material: 'NaCl', lotNo: 'L1', qty: 500 })
    assert.equal(top.created, false)
    assert.equal(top.batch.qty, 1500)
    const issued = await call(ctx, 'stock.issue', { material: 'NaCl', qty: 100, project: 'P1' })
    assert.equal(issued.status, 'issued')
    assert.equal(issued.batch.id, b.batch.id)
    assert.equal(issued.batch.qty, 700)
    assert.equal((await callErr(ctx, 'stock.issue', { batch: b.batch.id, qty: 5000 })).code, 'state')
    assert.equal((await callErr(ctx, 'stock.return', { batch: b.batch.id, qty: 200 })).code, 'state')
    const ret = await call(ctx, 'stock.return', { batch: b.batch.id, qty: 100 })
    assert.equal(ret.batch.qty, 800)
    const take = await call(ctx, 'stock.stocktake', { batch: b.batch.id, counted: 790 })
    assert.equal(take.diff, -10)
    const sc = await call(ctx, 'stock.scrap', { batch: b.batch.id, reason: 'spilled' })
    assert.equal(sc.batch.status, 'scrapped')
    assert.equal(sc.batch.qty, 0)
    const listed = await call(ctx, 'materials.list')
    assert.equal(listed.items[0].stock, 1500)
    const report = await call(ctx, 'doctor')
    assert.equal(report.ok, true, JSON.stringify(report.issues))
  } finally {
    await cleanup()
  }
})

test('critical materials need approval and alerts surface problems', async () => {
  const { ctx, cleanup } = await tempLab('req')
  try {
    await call(ctx, 'materials.create', {
      code: 'TOX',
      name: 'Toxin',
      baseUnit: 'mg',
      critical: true,
      minStock: 100,
    })
    const lot = await call(ctx, 'batches.receive', {
      material: 'TOX',
      lotNo: 'T1',
      qty: 50,
      expiry: '2000-01-01',
    })
    assert.equal((await callErr(ctx, 'stock.issue', { batch: lot.batch.id, qty: 1 })).code, 'state')
    const lot2 = await call(ctx, 'batches.receive', {
      material: 'TOX',
      lotNo: 'T2',
      qty: 50,
      expiry: '2099-01-01',
    })
    const pending = await call(ctx, 'stock.issue', { batch: lot2.batch.id, qty: 10, project: 'P9' })
    assert.equal(pending.status, 'pending_approval')
    assert.equal((await call(ctx, 'batches.get', { id: lot2.batch.id })).batch.qty, 50)
    const approved = await call(ctx, 'approvals.approve', { id: pending.approval.id })
    assert.equal(approved.batch.qty, 40)
    assert.equal(approved.approval.decidedBy, 'req')
    assert.equal((await callErr(ctx, 'approvals.approve', { id: pending.approval.id })).code, 'state')
    const second = await call(ctx, 'stock.issue', { batch: lot2.batch.id, qty: 10 })
    assert.equal((await callErr(ctx, 'approvals.reject', { id: second.approval.id })).code, 'invalid')
    await call(ctx, 'approvals.reject', { id: second.approval.id, reason: 'no' })
    const alerts = await call(ctx, 'alerts')
    assert.equal(alerts.expired.length, 1)
    assert.equal(alerts.lowStock.length, 1)
    assert.equal(alerts.pendingApprovals.length, 0)
  } finally {
    await cleanup()
  }
})

test('custom fields on master data, batches and documents', async () => {
  const { ctx, cleanup } = await tempLab()
  try {
    await call(ctx, 'config.set', {
      name: 'custom-fields',
      value: {
        material: [{ key: 'cas', type: 'text' }],
        batch: [{ key: 'coa', type: 'bool' }],
        document: [{ key: 'ticket', type: 'text', required: true }],
      },
    })
    await call(ctx, 'materials.create', {
      code: 'M',
      name: 'M',
      baseUnit: 'ml',
      fields: { cas: '7647-14-5' },
    })
    assert.equal(
      (await callErr(ctx, 'batches.receive', { material: 'M', lotNo: 'a', qty: 1 })).code,
      'invalid',
    )
    const r = await call(ctx, 'batches.receive', {
      material: 'M',
      lotNo: 'a',
      qty: 1,
      fields: { coa: 'true' },
      docFields: { ticket: 'T-1' },
    })
    assert.equal(r.batch.fields.coa, true)
    assert.equal(r.tx.fields.ticket, 'T-1')
  } finally {
    await cleanup()
  }
})

test('material location defaults apply to new lots only and stock is searchable by actual location', async () => {
  const { ctx, cleanup } = await tempLab()
  try {
    const { id } = await call(ctx, 'materials.create', {
      code: 'BOX', name: 'Boxes', baseUnit: 'pcs', location: 'Cabinet A',
    })
    const receive = async (lotNo, location) =>
      (await call(ctx, 'batches.receive', { material: id, lotNo, qty: 1, location })).batch
    assert.equal((await receive('L1')).locationText, 'Cabinet A')
    assert.equal((await receive('L2', 'Shelf B')).locationText, 'Shelf B')
    await call(ctx, 'materials.update', { id, location: 'Shelf C' })
    assert.equal((await call(ctx, 'materials.update', { id, name: 'Boxes 2' })).locationText, 'Shelf C')
    assert.equal((await receive('L1')).locationText, 'Cabinet A')
    assert.equal((await receive('L3')).locationText, 'Shelf C')
    await receive('L4', 'Shelf B')
    const { items } = await call(ctx, 'materials.list', { q: 'Cabinet A' })
    assert.deepEqual(items[0].locations.sort(), ['Cabinet A', 'Shelf B', 'Shelf C'])
    await call(ctx, 'materials.update', { id, location: '' })
    assert.equal((await receive('L5')).locationText, undefined)
    assert.equal((await receive('L3')).locationText, 'Shelf C')
  } finally {
    await cleanup()
  }
})

test('inventory demo resolves both batch positions in the shared tree and avoids duplicate imports', async () => {
  const { inventoryExample } = await import('../examples/inventory.mjs')
  const { ctx, cleanup } = tempLab()
  try {
    const run = (command, params) => call(ctx, command, params)
    const { material, batches } = await inventoryExample(run)
    assert.match(material.locationText, /A01$/)
    assert.deepEqual(batches.map(b => b.locationText.slice(-3)).sort(), ['A01', 'A02'])
    assert.equal((await run('storage.tree')).tree[0].occupied, 2)
    await assert.rejects(inventoryExample(run), /已存在/)
    assert.equal((await run('doctor')).ok, true)
  } finally {
    cleanup()
  }
})
