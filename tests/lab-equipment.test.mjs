import assert from 'node:assert/strict'
import { test } from 'node:test'
import { call, callErr, tempLab } from './labHelpers.mjs'

test('equipment lifecycle, usage records and status view', async () => {
  const { ctx, cleanup } = await tempLab()
  try {
    const eq = await call(ctx, 'equipment.register', { name: 'Centrifuge', serial: 'SN1' })
    assert.equal(eq.status, 'available')
    assert.equal(
      (await callErr(ctx, 'equipment.register', { name: 'again', serial: 'SN1' })).code,
      'conflict',
    )
    const used = await call(ctx, 'equipment.use-start', {
      id: eq.id,
      user: 'bob',
      project: 'P1',
      purpose: 'spin',
    })
    assert.equal(used.equipment.status, 'in_use')
    assert.equal(
      (await callErr(ctx, 'equipment.maintain-start', { id: eq.id, kind: 'calibration' })).code,
      'state',
    )
    assert.equal((await call(ctx, 'equipment.list', { status: 'in_use' })).items[0].currentUser, 'bob')
    const ended = await call(ctx, 'equipment.use-end', { id: eq.id })
    assert.ok(ended.usage.endedAt)
    await call(ctx, 'equipment.maintain-start', { id: eq.id, kind: 'calibration' })
    assert.equal((await callErr(ctx, 'equipment.use-start', { id: eq.id, user: 'bob' })).code, 'state')
    await call(ctx, 'equipment.maintain-end', { id: eq.id, result: 'ok' })
    const retired = await call(ctx, 'equipment.retire', { id: eq.id, reason: 'old' })
    assert.equal(retired.status, 'retired')
    assert.equal(
      (
        await callErr(ctx, 'reservations.create', {
          equipment: eq.id,
          user: 'x',
          start: '2099-01-01T08:00:00Z',
          end: '2099-01-01T09:00:00Z',
        })
      ).code,
      'state',
    )
    assert.equal((await call(ctx, 'equipment.usage', { project: 'P1' })).total, 1)
  } finally {
    await cleanup()
  }
})

test('reservations reject time conflicts unless forced', async () => {
  const { ctx, cleanup } = await tempLab()
  try {
    const eq = await call(ctx, 'equipment.register', { name: 'HPLC' })
    const a = await call(ctx, 'reservations.create', {
      equipment: eq.id,
      user: 'a',
      start: '2099-01-01T08:00:00Z',
      end: '2099-01-01T10:00:00Z',
    })
    assert.equal(
      (
        await callErr(ctx, 'reservations.create', {
          equipment: eq.id,
          user: 'b',
          start: '2099-01-01T09:00:00Z',
          end: '2099-01-01T11:00:00Z',
        })
      ).code,
      'conflict',
    )
    await call(ctx, 'reservations.create', {
      equipment: eq.id,
      user: 'b',
      start: '2099-01-01T10:00:00Z',
      end: '2099-01-01T11:00:00Z',
    })
    const forced = await call(ctx, 'reservations.create', {
      equipment: eq.id,
      user: 'c',
      start: '2099-01-01T07:00:00Z',
      end: '2099-01-01T08:30:00Z',
      force: true,
    })
    assert.deepEqual(forced.overridden, [a.reservation.id])
    assert.equal((await call(ctx, 'reservations.list', { equipment: eq.id, status: 'booked' })).total, 2)
    assert.equal((await call(ctx, 'doctor')).ok, true)
  } finally {
    await cleanup()
  }
})
