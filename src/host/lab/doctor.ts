import type { Issue, DoctorReport } from '../../data/lab.ts'
import type { Ctx } from './context.ts'
import type { Equipment, Reservation } from './equipment.ts'
import type { Approval, Batch, StockTx } from './materials.ts'
import type { Sample } from './samples.ts'
import { occupancyMap, capacityOf, loadNodes } from './storage-tree.ts'
import { touch } from './store.ts'

const EPS = 1e-6

export async function doctor(ctx: Ctx, fix: boolean): Promise<DoctorReport> {
  const issues: Issue[] = []
  const add = (
    severity: Issue['severity'],
    check: string,
    entity: string,
    id: string,
    message: string,
    fixed = false,
  ): void => {
    issues.push({ severity, check, entity, id, message, ...(fixed ? { fixed } : {}) })
  }
  const [samples, batches, txs, approvals, equipment, reservations, nodes, materials] = await Promise.all([
    ctx.store.list<Sample>('samples'),
    ctx.store.list<Batch>('batches'),
    ctx.store.list<StockTx>('stock-tx'),
    ctx.store.list<Approval>('approvals'),
    ctx.store.list<Equipment>('equipment'),
    ctx.store.list<Reservation>('reservations'),
    loadNodes(ctx.store),
    ctx.store.list<{ id: string; locationId?: string }>('materials'),
  ])
  const sampleById = new Map(samples.map((s) => [s.id, s]))
  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const materialIds = new Set(materials.map((m) => m.id))

  for (const b of batches) {
    if (!materialIds.has(b.materialId))
      add('error', 'batch-material', 'batch', b.id, `material ${b.materialId} missing`)
    const transactions = txs.filter((t) => t.batchId === b.id)
    if (
      !transactions.length ||
      !transactions.every((t) => Number.isFinite(t.qty)) ||
      !Number.isFinite(b.qty)
    ) {
      add(
        'error',
        'batch-ledger',
        'batch',
        b.id,
        'Missing or invalid stock ledger. No balance changes applied.',
      )
      continue
    }
    const sum = transactions.reduce((s, t) => s + t.qty, 0)
    if (Math.abs(sum - b.qty) > EPS) {
      const oldQty = b.qty
      if (fix) {
        b.qty = Math.round(sum * 1e9) / 1e9
        await ctx.store.put('batches', touch(b))
      }
      add(
        'error',
        'batch-balance',
        'batch',
        b.id,
        `cached qty ${String(oldQty)} differs from transactions ${String(sum)}`,
        fix,
      )
    }
    if (b.qty > EPS && b.status !== 'active')
      add('warn', 'batch-status', 'batch', b.id, `has stock but status is ${b.status}`)
  }
  for (const t of txs) {
    if (!batches.some((b) => b.id === t.batchId))
      add('error', 'tx-batch', 'stock-tx', t.id, `batch ${t.batchId} missing`)
  }
  for (const a of approvals) {
    if (a.status === 'pending' && !batches.some((b) => b.id === a.batchId))
      add('error', 'approval-batch', 'approval', a.id, `batch ${a.batchId} missing`)
  }

  for (const m of materials) {
    if (m.locationId && nodeById.get(m.locationId)?.kind !== 'position')
      add('error', 'material-location', 'material', m.id, 'invalid default storage position')
  }
  const occ = occupancyMap(samples, batches)
  for (const [loc, n] of occ) {
    const node = nodeById.get(loc)
    if (node === undefined)
      add('error', 'sample-location', 'storage', loc, 'referenced storage position does not exist')
    else if (n > capacityOf(node))
      add(
        'error',
        'position-overflow',
        'storage',
        loc,
        `${String(n)} items exceed capacity ${String(capacityOf(node))}`,
      )
  }
  for (const s of samples) {
    if (s.parentId !== undefined && !sampleById.has(s.parentId))
      add('error', 'sample-parent', 'sample', s.id, `parent ${s.parentId} missing`)
    if (s.status === 'discarded' && s.locationId !== undefined)
      add('warn', 'sample-status', 'sample', s.id, 'discarded sample still holds a location')
  }

  for (const eq of equipment) {
    if (eq.status === 'in_use' && eq.currentUsageId === undefined)
      add('error', 'equipment-usage', 'equipment', eq.id, 'in_use without currentUsageId')
    if (eq.status === 'maintenance' && eq.currentMaintenanceId === undefined)
      add('error', 'equipment-maintenance', 'equipment', eq.id, 'maintenance without currentMaintenanceId')
    const booked = reservations
      .filter((r) => r.equipmentId === eq.id && r.status === 'booked')
      .sort((a, b) => a.start.localeCompare(b.start))
    for (let i = 1; i < booked.length; i += 1) {
      const prev = booked[i - 1] as Reservation
      const cur = booked[i] as Reservation
      if (cur.start < prev.end)
        add('error', 'reservation-overlap', 'equipment', eq.id, `${prev.id} and ${cur.id} overlap`)
    }
  }

  const counts = {
    samples: samples.length,
    materials: materials.length,
    batches: batches.length,
    'stock-tx': txs.length,
    approvals: approvals.length,
    equipment: equipment.length,
    reservations: reservations.length,
    'storage-nodes': nodes.length,
  }
  return { ok: issues.every((i) => i.severity !== 'error' || i.fixed === true), issues, counts }
}
