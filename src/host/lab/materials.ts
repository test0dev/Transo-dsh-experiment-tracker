import type {
  UnitDef,
  Material,
  BatchStatus,
  Batch,
  TxType,
  StockTx,
  Approval,
  AlertConfig,
} from '../../data/lab.ts'
export type {
  UnitDef,
  Material,
  BatchStatus,
  Batch,
  TxType,
  StockTx,
  Approval,
  AlertConfig,
} from '../../data/lab.ts'
import { matchText, page, sortByUpdated, type Ctx, type Page } from './context.ts'
import { badState, conflict, invalid, notFound } from './errors.ts'
import { coerceFields, loadCustomFields } from './fields.ts'
import { assertPositionFree, loadNodes, pathOf, requirePosition, storageOccupancy } from './storage-tree.ts'
import { stamp, touch } from './store.ts'

const EPS = 1e-9

function round(n: number): number {
  return Math.round(n * 1e9) / 1e9
}

export function toBase(m: Material, qty: number, unit: string | undefined): number {
  if (!(qty > 0) && qty !== 0) return invalid('quantity must be a number')
  if (unit === undefined || unit === m.baseUnit) return qty
  const u = m.units.find((x) => x.name === unit)
  if (u === undefined)
    return invalid(
      `unit "${unit}" is not defined for ${m.code}; known: ${[m.baseUnit, ...m.units.map((x) => x.name)].join(', ')}`,
    )
  return round(qty * u.factor)
}

export async function getMaterial(ctx: Ctx, idOrCode: string): Promise<Material> {
  const direct = await ctx.store.get<Material>('materials', idOrCode)
  if (direct !== undefined) return direct
  const hit = (await ctx.store.list<Material>('materials')).find((m) => m.code === idOrCode)
  if (hit === undefined) return notFound('material', idOrCode)
  return hit
}

export async function getBatch(ctx: Ctx, idOrBarcode: string): Promise<Batch> {
  const direct = await ctx.store.get<Batch>('batches', idOrBarcode)
  if (direct !== undefined) return direct
  const hit = (await ctx.store.list<Batch>('batches')).find((b) => b.barcode === idOrBarcode)
  if (hit === undefined) return notFound('batch', idOrBarcode)
  return hit
}

function parseUnits(raw: unknown, baseUnit: string): UnitDef[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) return invalid('units must be an array of {name, factor}')
  const names = new Set<string>([baseUnit])
  return raw.map((item) => {
    const u = item as Record<string, unknown>
    const name = typeof u.name === 'string' ? u.name.trim() : ''
    const factor = Number(u.factor)
    if (name === '' || !(factor > 0))
      return invalid('each unit needs a name and a positive factor (base units per 1 unit)')
    if (names.has(name)) return invalid(`duplicate unit "${name}"`)
    names.add(name)
    return { name, factor }
  })
}

async function setLocation(ctx: Ctx, row: Material | Batch, input: Pick<MaterialInput, 'locationId' | 'location'>) {
  const { locationId, location } = input
  if (locationId === undefined && location === undefined) return
  if (locationId) {
    const nodes = await loadNodes(ctx.store)
    requirePosition(nodes, locationId)
    row.locationId = locationId
    row.locationText = pathOf(nodes, locationId)
  } else {
    delete row.locationId
    if (location) row.locationText = location
    else delete row.locationText
  }
}

async function checkBatchSpace(ctx: Ctx, batch: Batch) {
  if (!batch.locationId || batch.status !== 'active') return
  const occupied = await storageOccupancy(ctx.store, batch.id)
  assertPositionFree(await loadNodes(ctx.store), batch.locationId, occupied.get(batch.locationId) ?? 0)
}

export interface MaterialInput {
  code: string
  name: string
  category?: string | undefined
  baseUnit: string
  units?: unknown
  critical?: boolean | undefined
  minStock?: number | undefined
  shelfLifeDays?: number | undefined
  supplier?: string | undefined
  locationId?: string | undefined
  location?: string | undefined
  fields?: Record<string, unknown> | undefined
  note?: string | undefined
}

export async function createMaterial(ctx: Ctx, input: MaterialInput): Promise<Material> {
  return ctx.store.tx(async () => {
    if (input.code.trim() === '' || input.name.trim() === '' || input.baseUnit.trim() === '')
      return invalid('code, name and baseUnit are required')
    if ((await ctx.store.list<Material>('materials')).some((m) => m.code === input.code.trim()))
      return conflict(`material code already exists: ${input.code}`)
    const cfg = await loadCustomFields(ctx.store)
    const id = await ctx.store.newId('MAT', 4)
    const m: Material = stamp(ctx.operator, {
      id,
      code: input.code.trim(),
      name: input.name.trim(),
      baseUnit: input.baseUnit.trim(),
      units: parseUnits(input.units, input.baseUnit.trim()),
      critical: input.critical === true,
      minStock: input.minStock ?? 0,
      status: 'active' as const,
      fields: coerceFields(cfg.material, input.fields ?? {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.shelfLifeDays !== undefined ? { shelfLifeDays: input.shelfLifeDays } : {}),
      ...(input.supplier !== undefined ? { supplier: input.supplier } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    })
    await setLocation(ctx, m, input)
    await ctx.store.put('materials', m)
    await ctx.store.appendEvent({
      entity: 'material',
      entityId: id,
      action: 'create',
      operator: ctx.operator,
      data: { code: m.code },
    })
    return m
  })
}

export async function updateMaterial(
  ctx: Ctx,
  idOrCode: string,
  patch: Partial<Omit<MaterialInput, 'code' | 'baseUnit'>> & { status?: 'active' | 'inactive' | undefined },
): Promise<Material> {
  return ctx.store.tx(async () => {
    const m = await getMaterial(ctx, idOrCode)
    if (patch.name !== undefined) m.name = patch.name
    if (patch.category !== undefined) m.category = patch.category
    if (patch.units !== undefined) m.units = parseUnits(patch.units, m.baseUnit)
    if (patch.critical !== undefined) m.critical = patch.critical
    if (patch.minStock !== undefined) m.minStock = patch.minStock
    if (patch.shelfLifeDays !== undefined) m.shelfLifeDays = patch.shelfLifeDays
    if (patch.supplier !== undefined) m.supplier = patch.supplier
    await setLocation(ctx, m, patch)
    if (patch.note !== undefined) m.note = patch.note
    if (patch.status !== undefined) m.status = patch.status
    if (patch.fields !== undefined)
      m.fields = coerceFields((await loadCustomFields(ctx.store)).material, patch.fields, m.fields)
    await ctx.store.put('materials', touch(m))
    await ctx.store.appendEvent({
      entity: 'material',
      entityId: m.id,
      action: 'update',
      operator: ctx.operator,
    })
    return m
  })
}

export interface MaterialRow extends Material {
  stock: number
  batchCount: number
  locations: string[]
  nextExpiry?: string
  low: boolean
}

export async function listMaterials(
  ctx: Ctx,
  f: {
    q?: string | undefined
    category?: string | undefined
    critical?: boolean | undefined
    lowOnly?: boolean | undefined
    status?: string | undefined
    limit?: number | undefined
    offset?: number | undefined
  },
): Promise<Page<MaterialRow>> {
  const [mats, batches] = await Promise.all([
    ctx.store.list<Material>('materials'),
    ctx.store.list<Batch>('batches'),
  ])
  const rows: MaterialRow[] = mats
    .map((m) => {
      const live = batches.filter((b) => b.materialId === m.id && b.status === 'active')
      const stock = round(live.reduce((s, b) => s + b.qty, 0))
      const exp = live
        .map((b) => b.expiry)
        .filter((x): x is string => x !== undefined)
        .sort()[0]
      return {
        ...m,
        stock,
        batchCount: live.length,
        locations: [...new Set(live.flatMap(b => b.locationText ? [b.locationText] : []))],
        ...(exp !== undefined ? { nextExpiry: exp } : {}),
        low: m.minStock > 0 && stock < m.minStock,
      }
    })
    .filter(
      (r) =>
        (f.category === undefined || r.category === f.category) &&
        (f.critical === undefined || r.critical === f.critical) &&
        (f.status === undefined || r.status === f.status) &&
        (f.lowOnly !== true || r.low) &&
        matchText(f.q, r.id, r.code, r.name, r.category, r.supplier, r.locationText, r.locations, r.fields),
    )
  return page(sortByUpdated(rows), f.limit, f.offset)
}

export async function listBatches(
  ctx: Ctx,
  f: {
    material?: string | undefined
    status?: string | undefined
    q?: string | undefined
    expiringDays?: number | undefined
    limit?: number | undefined
    offset?: number | undefined
  },
): Promise<Page<Batch>> {
  const matId = f.material === undefined ? undefined : (await getMaterial(ctx, f.material)).id
  const horizon =
    f.expiringDays === undefined
      ? undefined
      : new Date(Date.now() + f.expiringDays * 86_400_000).toISOString().slice(0, 10)
  const rows = (await ctx.store.list<Batch>('batches')).filter(
    (b) =>
      (matId === undefined || b.materialId === matId) &&
      (f.status === undefined || b.status === f.status) &&
      (horizon === undefined || (b.expiry !== undefined && b.expiry.slice(0, 10) <= horizon)) &&
      matchText(f.q, b.id, b.barcode, b.lotNo, b.supplier, b.locationText, b.fields),
  )
  return page(sortByUpdated(rows), f.limit, f.offset)
}

async function writeTx(
  ctx: Ctx,
  batch: Batch,
  m: Material,
  type: TxType,
  qtyBase: number,
  unit: string,
  inputQty: number,
  extra: {
    projectId?: string | undefined
    ref?: string | undefined
    note?: string | undefined
    approvalId?: string | undefined
    fields?: Record<string, unknown> | undefined
  },
): Promise<StockTx> {
  const cfg = await loadCustomFields(ctx.store)
  const wasActive = batch.status === 'active'
  batch.qty = round(batch.qty + qtyBase)
  if (batch.qty < -EPS) return badState(`insufficient stock in ${batch.id}`)
  if (batch.qty <= EPS) {
    batch.qty = 0
    batch.status = type === 'scrap' ? 'scrapped' : 'depleted'
  } else if (batch.status !== 'active') {
    batch.status = 'active'
  }
  if (!wasActive || type === 'receive') await checkBatchSpace(ctx, batch)
  const id = await ctx.store.newId('TX', 6)
  const tx: StockTx = stamp(ctx.operator, {
    id,
    batchId: batch.id,
    materialId: m.id,
    type,
    qty: qtyBase,
    unit,
    inputQty,
    balanceAfter: batch.qty,
    fields: coerceFields(cfg.document, extra.fields ?? {}),
    ...(extra.projectId !== undefined ? { projectId: extra.projectId } : {}),
    ...(extra.ref !== undefined ? { ref: extra.ref } : {}),
    ...(extra.note !== undefined ? { note: extra.note } : {}),
    ...(extra.approvalId !== undefined ? { approvalId: extra.approvalId } : {}),
  })
  await ctx.store.put('stock-tx', tx)
  await ctx.store.put('batches', touch(batch))
  await ctx.store.appendEvent({
    entity: 'batch',
    entityId: batch.id,
    action: type,
    operator: ctx.operator,
    note: extra.note,
    data: { txId: id, qty: qtyBase, unit: m.baseUnit, balanceAfter: batch.qty, projectId: extra.projectId },
  })
  return tx
}

export interface ReceiveInput {
  material: string
  lotNo: string
  qty: number
  unit?: string | undefined
  supplier?: string | undefined
  mfgDate?: string | undefined
  expiry?: string | undefined
  locationId?: string | undefined
  location?: string | undefined
  barcode?: string | undefined
  fields?: Record<string, unknown> | undefined
  docFields?: Record<string, unknown> | undefined
  project?: string | undefined
  ref?: string | undefined
  note?: string | undefined
}

export async function receive(
  ctx: Ctx,
  input: ReceiveInput,
): Promise<{ batch: Batch; tx: StockTx; created: boolean }> {
  return ctx.store.tx(async () => {
    const m = await getMaterial(ctx, input.material)
    if (m.status !== 'active') return badState(`material ${m.code} is inactive`)
    if (!(input.qty > 0)) return invalid('qty must be greater than 0')
    if (input.lotNo.trim() === '') return invalid('lotNo is required')
    const base = toBase(m, input.qty, input.unit)
    const batches = await ctx.store.list<Batch>('batches')
    let batch = batches.find((b) => b.materialId === m.id && b.lotNo === input.lotNo.trim())
    const created = batch === undefined
    if (batch === undefined) {
      const cfg = await loadCustomFields(ctx.store)
      const id = await ctx.store.newId('BAT', 6)
      const barcode = input.barcode ?? id
      if (batches.some((b) => b.barcode === barcode || b.id === barcode))
        return conflict(`barcode already in use: ${barcode}`)
      let expiry = input.expiry
      if (expiry === undefined && input.mfgDate !== undefined && m.shelfLifeDays !== undefined) {
        expiry = new Date(Date.parse(input.mfgDate) + m.shelfLifeDays * 86_400_000).toISOString().slice(0, 10)
      }
      batch = stamp(ctx.operator, {
        id,
        barcode,
        materialId: m.id,
        lotNo: input.lotNo.trim(),
        qty: 0,
        initialQty: 0,
        status: 'active' as BatchStatus,
        fields: coerceFields(cfg.batch, input.fields ?? {}),
        ...(input.supplier !== undefined
          ? { supplier: input.supplier }
          : m.supplier !== undefined
            ? { supplier: m.supplier }
            : {}),
        ...(input.mfgDate !== undefined ? { mfgDate: input.mfgDate } : {}),
        ...(expiry !== undefined ? { expiry } : {}),
        ...(m.locationId ? { locationId: m.locationId } : {}),
        ...(m.locationText ? { locationText: m.locationText } : {}),
      })
    } else {
      if (input.fields !== undefined)
        batch.fields = coerceFields((await loadCustomFields(ctx.store)).batch, input.fields, batch.fields)
      if (input.expiry !== undefined) batch.expiry = input.expiry
    }
    await setLocation(ctx, batch, input)
    batch.initialQty = round(batch.initialQty + base)
    const tx = await writeTx(ctx, batch, m, 'receive', base, input.unit ?? m.baseUnit, input.qty, {
      projectId: input.project,
      ref: input.ref,
      note: input.note,
      fields: input.docFields,
    })
    return { batch, tx, created }
  })
}

export async function updateBatch(
  ctx: Ctx,
  idOrBarcode: string,
  patch: {
    expiry?: string | undefined
    locationId?: string | undefined
    location?: string | undefined
    supplier?: string | undefined
    fields?: Record<string, unknown> | undefined
  },
): Promise<Batch> {
  return ctx.store.tx(async () => {
    const b = await getBatch(ctx, idOrBarcode)
    if (patch.expiry !== undefined) b.expiry = patch.expiry
    await setLocation(ctx, b, patch)
    await checkBatchSpace(ctx, b)
    if (patch.supplier !== undefined) b.supplier = patch.supplier
    if (patch.fields !== undefined)
      b.fields = coerceFields((await loadCustomFields(ctx.store)).batch, patch.fields, b.fields)
    await ctx.store.put('batches', touch(b))
    await ctx.store.appendEvent({ entity: 'batch', entityId: b.id, action: 'update', operator: ctx.operator })
    return b
  })
}

function isExpired(b: Batch): boolean {
  return b.expiry !== undefined && b.expiry.slice(0, 10) < new Date().toISOString().slice(0, 10)
}

export interface IssueInput {
  batch?: string | undefined
  material?: string | undefined
  qty: number
  unit?: string | undefined
  project?: string | undefined
  note?: string | undefined
  docFields?: Record<string, unknown> | undefined
  allowExpired?: boolean | undefined
}

async function pickBatch(ctx: Ctx, input: IssueInput, m: Material, baseQty: number): Promise<Batch> {
  if (input.batch !== undefined) return getBatch(ctx, input.batch)
  const live = (await ctx.store.list<Batch>('batches'))
    .filter(
      (b) =>
        b.materialId === m.id &&
        b.status === 'active' &&
        b.qty + EPS >= baseQty &&
        (input.allowExpired === true || !isExpired(b)),
    )
    .sort((a, b) => (a.expiry ?? '9999').localeCompare(b.expiry ?? '9999') || a.id.localeCompare(b.id))
  const pick = live[0]
  if (pick === undefined)
    return badState(
      `no single batch of ${m.code} has ${String(baseQty)} ${m.baseUnit} available; specify a batch or reduce the quantity`,
    )
  return pick
}

function assertIssuable(batch: Batch, m: Material, baseQty: number, allowExpired: boolean): void {
  if (batch.status !== 'active') badState(`batch ${batch.id} is ${batch.status}`)
  if (!allowExpired && isExpired(batch)) badState(`batch ${batch.id} expired on ${batch.expiry ?? ''}`)
  if (batch.qty + EPS < baseQty)
    badState(`insufficient stock in ${batch.id}: ${String(batch.qty)} ${m.baseUnit} available`)
}

export type IssueResult =
  { status: 'issued'; batch: Batch; tx: StockTx } | { status: 'pending_approval'; approval: Approval }

export async function issue(ctx: Ctx, input: IssueInput): Promise<IssueResult> {
  return ctx.store.tx(async () => {
    if (input.batch === undefined && input.material === undefined)
      return invalid('batch or material is required')
    if (!(input.qty > 0)) return invalid('qty must be greater than 0')
    const m =
      input.batch !== undefined
        ? await ctx.store.get<Material>('materials', (await getBatch(ctx, input.batch)).materialId)
        : await getMaterial(ctx, input.material as string)
    if (m === undefined) return notFound('material', input.material ?? '')
    const base = toBase(m, input.qty, input.unit)
    const batch = await pickBatch(ctx, input, m, base)
    if (batch.materialId !== m.id) return invalid('batch does not belong to the material')
    assertIssuable(batch, m, base, input.allowExpired === true)
    if (m.critical) {
      const id = await ctx.store.newId('APR', 4)
      const approval: Approval = stamp(ctx.operator, {
        id,
        kind: 'issue' as const,
        status: 'pending' as const,
        materialId: m.id,
        batchId: batch.id,
        qty: base,
        unit: input.unit ?? m.baseUnit,
        inputQty: input.qty,
        fields: coerceFields((await loadCustomFields(ctx.store)).document, input.docFields ?? {}),
        ...(input.project !== undefined ? { projectId: input.project } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
      })
      await ctx.store.put('approvals', approval)
      await ctx.store.appendEvent({
        entity: 'approval',
        entityId: id,
        action: 'request',
        operator: ctx.operator,
        toStatus: 'pending',
        data: { batchId: batch.id, materialId: m.id, qty: base },
      })
      return { status: 'pending_approval', approval }
    }
    const tx = await writeTx(ctx, batch, m, 'issue', -base, input.unit ?? m.baseUnit, input.qty, {
      projectId: input.project,
      note: input.note,
      fields: input.docFields,
    })
    return { status: 'issued', batch, tx }
  })
}

export async function listApprovals(
  ctx: Ctx,
  f: { status?: string | undefined; material?: string | undefined; limit?: number | undefined },
): Promise<Page<Approval>> {
  const rows = (await ctx.store.list<Approval>('approvals')).filter(
    (a) =>
      (f.status === undefined || a.status === f.status) &&
      (f.material === undefined || a.materialId === f.material),
  )
  return page(sortByUpdated(rows), f.limit, undefined)
}

export async function decideApproval(
  ctx: Ctx,
  id: string,
  decision: 'approved' | 'rejected',
  reason?: string,
): Promise<{ approval: Approval; tx?: StockTx; batch?: Batch }> {
  return ctx.store.tx(async () => {
    const a = await ctx.store.get<Approval>('approvals', id)
    if (a === undefined) return notFound('approval', id)
    if (a.status !== 'pending') return badState(`approval ${id} is already ${a.status}`)
    if (decision === 'rejected' && reason === undefined) return invalid('reason is required to reject')
    a.status = decision
    a.decidedBy = ctx.operator
    a.decidedAt = new Date().toISOString()
    if (reason !== undefined) a.reason = reason
    let tx: StockTx | undefined
    let batch: Batch | undefined
    if (decision === 'approved') {
      const m = await ctx.store.get<Material>('materials', a.materialId)
      batch = await ctx.store.get<Batch>('batches', a.batchId)
      if (m === undefined || batch === undefined) return notFound('batch', a.batchId)
      assertIssuable(batch, m, a.qty, false)
      tx = await writeTx(ctx, batch, m, 'issue', -a.qty, a.unit, a.inputQty, {
        projectId: a.projectId,
        note: a.note,
        approvalId: a.id,
        fields: a.fields,
      })
      a.txId = tx.id
    }
    await ctx.store.put('approvals', touch(a))
    await ctx.store.appendEvent({
      entity: 'approval',
      entityId: id,
      action: decision === 'approved' ? 'approve' : 'reject',
      operator: ctx.operator,
      fromStatus: 'pending',
      toStatus: decision,
      note: reason,
    })
    return { approval: a, ...(tx !== undefined ? { tx } : {}), ...(batch !== undefined ? { batch } : {}) }
  })
}

export async function returnStock(
  ctx: Ctx,
  input: {
    batch: string
    qty: number
    unit?: string | undefined
    project?: string | undefined
    note?: string | undefined
    docFields?: Record<string, unknown> | undefined
  },
): Promise<{ batch: Batch; tx: StockTx }> {
  return ctx.store.tx(async () => {
    const batch = await getBatch(ctx, input.batch)
    const m = await ctx.store.get<Material>('materials', batch.materialId)
    if (m === undefined) return notFound('material', batch.materialId)
    if (batch.status === 'scrapped') return badState(`batch ${batch.id} is scrapped`)
    if (!(input.qty > 0)) return invalid('qty must be greater than 0')
    const base = toBase(m, input.qty, input.unit)
    const txs = (await ctx.store.list<StockTx>('stock-tx')).filter((t) => t.batchId === batch.id)
    const issued = txs.filter((t) => t.type === 'issue').reduce((s, t) => s - t.qty, 0)
    const returned = txs.filter((t) => t.type === 'return').reduce((s, t) => s + t.qty, 0)
    if (base > issued - returned + EPS)
      return badState(
        `cannot return more than was issued: ${String(round(issued - returned))} ${m.baseUnit} outstanding`,
      )
    const tx = await writeTx(ctx, batch, m, 'return', base, input.unit ?? m.baseUnit, input.qty, {
      projectId: input.project,
      note: input.note,
      fields: input.docFields,
    })
    return { batch, tx }
  })
}

export async function stocktake(
  ctx: Ctx,
  input: { batch: string; counted: number; unit?: string | undefined; note?: string | undefined },
): Promise<{ batch: Batch; tx: StockTx; diff: number }> {
  return ctx.store.tx(async () => {
    const batch = await getBatch(ctx, input.batch)
    const m = await ctx.store.get<Material>('materials', batch.materialId)
    if (m === undefined) return notFound('material', batch.materialId)
    if (batch.status === 'scrapped') return badState(`batch ${batch.id} is scrapped`)
    if (!(input.counted >= 0)) return invalid('counted must be 0 or greater')
    const counted = toBase(m, input.counted, input.unit)
    const diff = round(counted - batch.qty)
    const tx = await writeTx(ctx, batch, m, 'stocktake', diff, input.unit ?? m.baseUnit, input.counted, {
      note: input.note,
    })
    return { batch, tx, diff }
  })
}

export async function scrap(
  ctx: Ctx,
  input: { batch: string; qty?: number | undefined; unit?: string | undefined; reason: string },
): Promise<{ batch: Batch; tx: StockTx }> {
  return ctx.store.tx(async () => {
    if (input.reason.trim() === '') return invalid('reason is required')
    const batch = await getBatch(ctx, input.batch)
    const m = await ctx.store.get<Material>('materials', batch.materialId)
    if (m === undefined) return notFound('material', batch.materialId)
    if (batch.status === 'scrapped') return badState(`batch ${batch.id} is already scrapped`)
    const base = input.qty === undefined ? batch.qty : toBase(m, input.qty, input.unit)
    if (!(base > 0)) return badState('nothing to scrap')
    if (base > batch.qty + EPS)
      return badState(`cannot scrap more than on hand: ${String(batch.qty)} ${m.baseUnit}`)
    const tx = await writeTx(ctx, batch, m, 'scrap', -base, m.baseUnit, base, { note: input.reason })
    if (batch.qty === 0) batch.status = 'scrapped'
    await ctx.store.put('batches', batch)
    return { batch, tx }
  })
}

export async function listTx(
  ctx: Ctx,
  f: {
    batch?: string | undefined
    material?: string | undefined
    type?: string | undefined
    project?: string | undefined
    limit?: number | undefined
  },
): Promise<Page<StockTx>> {
  const matId = f.material === undefined ? undefined : (await getMaterial(ctx, f.material)).id
  const batchId = f.batch === undefined ? undefined : (await getBatch(ctx, f.batch)).id
  const rows = (await ctx.store.list<StockTx>('stock-tx')).filter(
    (t) =>
      (matId === undefined || t.materialId === matId) &&
      (batchId === undefined || t.batchId === batchId) &&
      (f.type === undefined || t.type === f.type) &&
      (f.project === undefined || t.projectId === f.project),
  )
  return page(sortByUpdated(rows), f.limit, undefined)
}

export interface Alerts {
  expired: Batch[]
  expiring: Batch[]
  lowStock: { material: Material; stock: number }[]
  pendingApprovals: Approval[]
  expiringDays: number
}

export async function computeAlerts(ctx: Ctx, expiringDays?: number): Promise<Alerts> {
  const cfg = await ctx.store.getConfig<AlertConfig>('alerts', { expiringDays: 30 })
  const days = expiringDays ?? cfg.expiringDays
  const today = new Date().toISOString().slice(0, 10)
  const horizon = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  const [mats, batches, approvals] = await Promise.all([
    ctx.store.list<Material>('materials'),
    ctx.store.list<Batch>('batches'),
    ctx.store.list<Approval>('approvals'),
  ])
  const live = batches.filter((b) => b.status === 'active')
  return {
    expiringDays: days,
    expired: live.filter((b) => b.expiry !== undefined && b.expiry.slice(0, 10) < today),
    expiring: live.filter(
      (b) => b.expiry !== undefined && b.expiry.slice(0, 10) >= today && b.expiry.slice(0, 10) <= horizon,
    ),
    lowStock: mats
      .filter((m) => m.status === 'active' && m.minStock > 0)
      .map((m) => ({
        material: m,
        stock: round(live.filter((b) => b.materialId === m.id).reduce((s, b) => s + b.qty, 0)),
      }))
      .filter((x) => x.stock < x.material.minStock),
    pendingApprovals: approvals.filter((a) => a.status === 'pending'),
  }
}
