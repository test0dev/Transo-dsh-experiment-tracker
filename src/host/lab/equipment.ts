import type { EquipmentStatus, Equipment, Maintenance, Usage, Reservation } from '../../data/lab.ts'
export type { EquipmentStatus, Equipment, Maintenance, Usage, Reservation } from '../../data/lab.ts'
import { matchText, page, sortByUpdated, type Ctx, type Page } from './context.ts'
import { badState, conflict, invalid, notFound } from './errors.ts'
import { coerceFields, loadCustomFields } from './fields.ts'
import { nowIso, stamp, touch } from './store.ts'

import { EQUIPMENT_STATUSES } from './enums.ts'

export { EQUIPMENT_STATUSES }

export interface EquipmentRow extends Equipment {
  currentUser?: string
  currentProject?: string
  nextReservation?: Reservation
}

export async function getEquipment(ctx: Ctx, idOrBarcode: string): Promise<Equipment> {
  const direct = await ctx.store.get<Equipment>('equipment', idOrBarcode)
  if (direct !== undefined) return direct
  const hit = (await ctx.store.list<Equipment>('equipment')).find(
    (e) => e.barcode === idOrBarcode || e.serial === idOrBarcode,
  )
  if (hit === undefined) return notFound('equipment', idOrBarcode)
  return hit
}

export interface EquipmentInput {
  name: string
  model?: string | undefined
  serial?: string | undefined
  category?: string | undefined
  location?: string | undefined
  owner?: string | undefined
  barcode?: string | undefined
  fields?: Record<string, unknown> | undefined
  note?: string | undefined
}

export async function registerEquipment(ctx: Ctx, input: EquipmentInput): Promise<Equipment> {
  return ctx.store.tx(async () => {
    if (input.name.trim() === '') return invalid('name is required')
    const all = await ctx.store.list<Equipment>('equipment')
    const id = await ctx.store.newId('EQP', 4)
    const barcode = input.barcode ?? id
    if (all.some((e) => e.barcode === barcode || e.id === barcode))
      return conflict(`barcode already in use: ${barcode}`)
    if (input.serial !== undefined && all.some((e) => e.serial === input.serial))
      return conflict(`serial already registered: ${input.serial}`)
    const eq: Equipment = stamp(ctx.operator, {
      id,
      barcode,
      name: input.name.trim(),
      status: 'available' as EquipmentStatus,
      fields: coerceFields((await loadCustomFields(ctx.store)).equipment, input.fields ?? {}),
      ...(input.model !== undefined ? { model: input.model } : {}),
      ...(input.serial !== undefined ? { serial: input.serial } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.location !== undefined ? { locationText: input.location } : {}),
      ...(input.owner !== undefined ? { owner: input.owner } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    })
    await ctx.store.put('equipment', eq)
    await ctx.store.appendEvent({
      entity: 'equipment',
      entityId: id,
      action: 'register',
      operator: ctx.operator,
      toStatus: 'available',
    })
    return eq
  })
}

export async function updateEquipment(
  ctx: Ctx,
  idOrBarcode: string,
  patch: Partial<EquipmentInput>,
): Promise<Equipment> {
  return ctx.store.tx(async () => {
    const eq = await getEquipment(ctx, idOrBarcode)
    if (eq.status === 'retired') return badState('retired equipment cannot be edited')
    if (patch.name !== undefined) eq.name = patch.name
    if (patch.model !== undefined) eq.model = patch.model
    if (patch.serial !== undefined) eq.serial = patch.serial
    if (patch.category !== undefined) eq.category = patch.category
    if (patch.location !== undefined) eq.locationText = patch.location
    if (patch.owner !== undefined) eq.owner = patch.owner
    if (patch.note !== undefined) eq.note = patch.note
    if (patch.fields !== undefined)
      eq.fields = coerceFields((await loadCustomFields(ctx.store)).equipment, patch.fields, eq.fields)
    await ctx.store.put('equipment', touch(eq))
    await ctx.store.appendEvent({
      entity: 'equipment',
      entityId: eq.id,
      action: 'update',
      operator: ctx.operator,
      toStatus: eq.status,
    })
    return eq
  })
}

async function setStatus(
  ctx: Ctx,
  eq: Equipment,
  to: EquipmentStatus,
  action: string,
  note?: string,
  data?: Record<string, unknown>,
): Promise<void> {
  const from = eq.status
  eq.status = to
  await ctx.store.put('equipment', touch(eq))
  await ctx.store.appendEvent({
    entity: 'equipment',
    entityId: eq.id,
    action,
    operator: ctx.operator,
    fromStatus: from,
    toStatus: to,
    note,
    data,
  })
}

export async function startMaintenance(
  ctx: Ctx,
  idOrBarcode: string,
  input: { kind: string; note?: string | undefined },
): Promise<{ equipment: Equipment; maintenance: Maintenance }> {
  return ctx.store.tx(async () => {
    const eq = await getEquipment(ctx, idOrBarcode)
    if (eq.status !== 'available')
      return badState(`equipment ${eq.id} is ${eq.status}; maintenance needs "available"`)
    const id = await ctx.store.newId('MNT', 5)
    const m: Maintenance = stamp(ctx.operator, {
      id,
      equipmentId: eq.id,
      kind: input.kind,
      startedAt: nowIso(),
      ...(input.note !== undefined ? { note: input.note } : {}),
    })
    await ctx.store.put('maintenance', m)
    eq.currentMaintenanceId = id
    await setStatus(ctx, eq, 'maintenance', 'maintain-start', input.note, {
      maintenanceId: id,
      kind: input.kind,
    })
    return { equipment: eq, maintenance: m }
  })
}

export async function endMaintenance(
  ctx: Ctx,
  idOrBarcode: string,
  input: { result?: string | undefined; cost?: number | undefined; note?: string | undefined },
): Promise<{ equipment: Equipment; maintenance: Maintenance }> {
  return ctx.store.tx(async () => {
    const eq = await getEquipment(ctx, idOrBarcode)
    if (eq.status !== 'maintenance' || eq.currentMaintenanceId === undefined)
      return badState(`equipment ${eq.id} is not under maintenance`)
    const m = await ctx.store.get<Maintenance>('maintenance', eq.currentMaintenanceId)
    if (m === undefined) return notFound('maintenance', eq.currentMaintenanceId)
    m.endedAt = nowIso()
    if (input.result !== undefined) m.result = input.result
    if (input.cost !== undefined) m.cost = input.cost
    if (input.note !== undefined) m.note = [m.note, input.note].filter(Boolean).join('; ')
    await ctx.store.put('maintenance', touch(m))
    delete eq.currentMaintenanceId
    await setStatus(ctx, eq, 'available', 'maintain-end', input.note, {
      maintenanceId: m.id,
      result: input.result,
    })
    return { equipment: eq, maintenance: m }
  })
}

export async function retireEquipment(ctx: Ctx, idOrBarcode: string, reason: string): Promise<Equipment> {
  return ctx.store.tx(async () => {
    const eq = await getEquipment(ctx, idOrBarcode)
    if (reason.trim() === '') return invalid('reason is required')
    if (eq.status === 'retired') return badState(`equipment ${eq.id} is already retired`)
    if (eq.status === 'in_use') return badState('end the current usage before retiring')
    if (eq.status === 'maintenance') return badState('finish the current maintenance before retiring')
    const booked = (await ctx.store.list<Reservation>('reservations')).filter(
      (r) => r.equipmentId === eq.id && r.status === 'booked' && r.end > nowIso(),
    )
    for (const r of booked) {
      r.status = 'cancelled'
      await ctx.store.put('reservations', touch(r))
    }
    eq.retiredAt = nowIso()
    eq.retireReason = reason
    await setStatus(ctx, eq, 'retired', 'retire', reason, { cancelledReservations: booked.map((r) => r.id) })
    return eq
  })
}

function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && bStart < aEnd
}

export async function startUse(
  ctx: Ctx,
  idOrBarcode: string,
  input: {
    user: string
    project?: string | undefined
    purpose?: string | undefined
    sampleIds?: string[] | undefined
    reservation?: string | undefined
    force?: boolean | undefined
    note?: string | undefined
  },
): Promise<{ equipment: Equipment; usage: Usage }> {
  return ctx.store.tx(async () => {
    const eq = await getEquipment(ctx, idOrBarcode)
    if (eq.status !== 'available') return badState(`equipment ${eq.id} is ${eq.status}`)
    const now = nowIso()
    const booked = (await ctx.store.list<Reservation>('reservations')).filter(
      (r) => r.equipmentId === eq.id && r.status === 'booked',
    )
    let reservation: Reservation | undefined
    if (input.reservation !== undefined) {
      reservation = booked.find((r) => r.id === input.reservation)
      if (reservation === undefined) return notFound('reservation', input.reservation)
      if (reservation.user !== input.user && input.force !== true)
        return conflict(`reservation belongs to ${reservation.user}`)
    } else {
      const clash = booked.find((r) => r.user !== input.user && r.start <= now && now < r.end)
      if (clash !== undefined && input.force !== true)
        return conflict(`reserved by ${clash.user} until ${clash.end} (${clash.id}); use force to override`)
      reservation = booked.find((r) => r.user === input.user && r.start <= now && now < r.end)
    }
    const id = await ctx.store.newId('USE', 6)
    const usage: Usage = stamp(ctx.operator, {
      id,
      equipmentId: eq.id,
      user: input.user,
      startedAt: now,
      sampleIds: input.sampleIds ?? [],
      ...(input.project !== undefined ? { projectId: input.project } : {}),
      ...(input.purpose !== undefined ? { purpose: input.purpose } : {}),
      ...(reservation !== undefined ? { reservationId: reservation.id } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    })
    await ctx.store.put('usage', usage)
    eq.currentUsageId = id
    await setStatus(ctx, eq, 'in_use', 'use-start', input.purpose, {
      usageId: id,
      user: input.user,
      projectId: input.project,
    })
    return { equipment: eq, usage }
  })
}

export async function endUse(
  ctx: Ctx,
  idOrBarcode: string,
  note?: string,
): Promise<{ equipment: Equipment; usage: Usage }> {
  return ctx.store.tx(async () => {
    const eq = await getEquipment(ctx, idOrBarcode)
    if (eq.status !== 'in_use' || eq.currentUsageId === undefined)
      return badState(`equipment ${eq.id} is not in use`)
    const usage = await ctx.store.get<Usage>('usage', eq.currentUsageId)
    if (usage === undefined) return notFound('usage', eq.currentUsageId)
    usage.endedAt = nowIso()
    if (note !== undefined) usage.note = [usage.note, note].filter(Boolean).join('; ')
    await ctx.store.put('usage', touch(usage))
    if (usage.reservationId !== undefined) {
      const r = await ctx.store.get<Reservation>('reservations', usage.reservationId)
      if (r !== undefined && r.status === 'booked') {
        r.status = 'done'
        await ctx.store.put('reservations', touch(r))
      }
    }
    delete eq.currentUsageId
    await setStatus(ctx, eq, 'available', 'use-end', note, { usageId: usage.id, user: usage.user })
    return { equipment: eq, usage }
  })
}

export async function reserve(
  ctx: Ctx,
  idOrBarcode: string,
  input: {
    user: string
    start: string
    end: string
    project?: string | undefined
    note?: string | undefined
    force?: boolean | undefined
  },
): Promise<{ reservation: Reservation; overridden: string[] }> {
  return ctx.store.tx(async () => {
    const eq = await getEquipment(ctx, idOrBarcode)
    const start = new Date(input.start).toISOString()
    const end = new Date(input.end).toISOString()
    if (!(start < end)) return invalid('end must be after start')
    if (eq.status === 'retired') return badState(`equipment ${eq.id} is retired`)
    if (eq.status === 'maintenance' && start < nowIso()) return conflict('equipment is under maintenance now')
    const clashes = (await ctx.store.list<Reservation>('reservations')).filter(
      (r) => r.equipmentId === eq.id && r.status === 'booked' && overlaps(start, end, r.start, r.end),
    )
    if (clashes.length > 0 && input.force !== true) {
      return conflict(
        `time conflict with ${clashes.map((r) => `${r.id} (${r.user} ${r.start} - ${r.end})`).join(', ')}`,
      )
    }
    for (const c of clashes) {
      c.status = 'cancelled'
      await ctx.store.put('reservations', touch(c))
      await ctx.store.appendEvent({
        entity: 'reservation',
        entityId: c.id,
        action: 'override-cancel',
        operator: ctx.operator,
        fromStatus: 'booked',
        toStatus: 'cancelled',
      })
    }
    const id = await ctx.store.newId('RSV', 6)
    const reservation: Reservation = stamp(ctx.operator, {
      id,
      equipmentId: eq.id,
      user: input.user,
      start,
      end,
      status: 'booked' as const,
      ...(input.project !== undefined ? { projectId: input.project } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    })
    await ctx.store.put('reservations', reservation)
    await ctx.store.appendEvent({
      entity: 'reservation',
      entityId: id,
      action: 'reserve',
      operator: ctx.operator,
      toStatus: 'booked',
      data: { equipmentId: eq.id, user: input.user, start, end },
    })
    return { reservation, overridden: clashes.map((c) => c.id) }
  })
}

export async function cancelReservation(ctx: Ctx, id: string): Promise<Reservation> {
  return ctx.store.tx(async () => {
    const r = await ctx.store.get<Reservation>('reservations', id)
    if (r === undefined) return notFound('reservation', id)
    if (r.status !== 'booked') return badState(`reservation ${id} is ${r.status}`)
    r.status = 'cancelled'
    await ctx.store.put('reservations', touch(r))
    await ctx.store.appendEvent({
      entity: 'reservation',
      entityId: id,
      action: 'cancel',
      operator: ctx.operator,
      fromStatus: 'booked',
      toStatus: 'cancelled',
    })
    return r
  })
}

export async function listEquipment(
  ctx: Ctx,
  f: {
    status?: string | undefined
    category?: string | undefined
    q?: string | undefined
    limit?: number | undefined
    offset?: number | undefined
  },
): Promise<Page<EquipmentRow>> {
  const [all, usage, resv] = await Promise.all([
    ctx.store.list<Equipment>('equipment'),
    ctx.store.list<Usage>('usage'),
    ctx.store.list<Reservation>('reservations'),
  ])
  const now = nowIso()
  const rows: EquipmentRow[] = all
    .filter(
      (e) =>
        (f.status === undefined || e.status === f.status) &&
        (f.category === undefined || e.category === f.category) &&
        matchText(
          f.q,
          e.id,
          e.barcode,
          e.name,
          e.model,
          e.serial,
          e.category,
          e.owner,
          e.locationText,
          e.fields,
        ),
    )
    .map((e) => {
      const u = e.currentUsageId === undefined ? undefined : usage.find((x) => x.id === e.currentUsageId)
      const next = resv
        .filter((r) => r.equipmentId === e.id && r.status === 'booked' && r.end > now)
        .sort((a, b) => a.start.localeCompare(b.start))[0]
      return {
        ...e,
        ...(u !== undefined
          ? { currentUser: u.user, ...(u.projectId !== undefined ? { currentProject: u.projectId } : {}) }
          : {}),
        ...(next !== undefined ? { nextReservation: next } : {}),
      }
    })
  return page(sortByUpdated(rows), f.limit, f.offset)
}

export async function listUsage(
  ctx: Ctx,
  f: {
    equipment?: string | undefined
    user?: string | undefined
    project?: string | undefined
    openOnly?: boolean | undefined
    limit?: number | undefined
  },
): Promise<Page<Usage>> {
  const eqId = f.equipment === undefined ? undefined : (await getEquipment(ctx, f.equipment)).id
  const rows = (await ctx.store.list<Usage>('usage')).filter(
    (u) =>
      (eqId === undefined || u.equipmentId === eqId) &&
      (f.user === undefined || u.user === f.user) &&
      (f.project === undefined || u.projectId === f.project) &&
      (f.openOnly !== true || u.endedAt === undefined),
  )
  return page(
    rows.sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    f.limit,
    undefined,
  )
}

export async function listReservations(
  ctx: Ctx,
  f: {
    equipment?: string | undefined
    user?: string | undefined
    status?: string | undefined
    from?: string | undefined
    to?: string | undefined
    limit?: number | undefined
  },
): Promise<Page<Reservation>> {
  const eqId = f.equipment === undefined ? undefined : (await getEquipment(ctx, f.equipment)).id
  const rows = (await ctx.store.list<Reservation>('reservations')).filter(
    (r) =>
      (eqId === undefined || r.equipmentId === eqId) &&
      (f.user === undefined || r.user === f.user) &&
      (f.status === undefined || r.status === f.status) &&
      (f.from === undefined || r.end >= new Date(f.from).toISOString()) &&
      (f.to === undefined || r.start <= new Date(f.to).toISOString()),
  )
  return page(
    rows.sort((a, b) => a.start.localeCompare(b.start)),
    f.limit,
    undefined,
  )
}

export async function listMaintenance(ctx: Ctx, equipment?: string): Promise<Maintenance[]> {
  const eqId = equipment === undefined ? undefined : (await getEquipment(ctx, equipment)).id
  return (await ctx.store.list<Maintenance>('maintenance'))
    .filter((m) => eqId === undefined || m.equipmentId === eqId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}
