import type { SampleStatus, Sample, SampleFilter, SavedView } from '../../data/lab.ts'
export type { SampleStatus, Sample, SampleFilter, SavedView } from '../../data/lab.ts'
import { matchText, page, sortByUpdated, type Ctx, type Page } from './context.ts'
import { badState, conflict, invalid, notFound, type Params } from './errors.ts'
import { coerceFields, loadCustomFields } from './fields.ts'
import { stamp, touch } from './store.ts'
import { assertPositionFree, loadNodes, pathOf, subtreeIds, type StorageNode } from './storage-tree.ts'

import { SAMPLE_STATUSES } from './enums.ts'

export { SAMPLE_STATUSES }

export type SampleAction = 'store' | 'dispense' | 'transfer' | 'return' | 'discard'

const ID_PREFIX = 'SMP'

export function filterFromParams(p: Params): SampleFilter {
  return {
    status: p.oneOf('status', SAMPLE_STATUSES),
    type: p.str('type'),
    q: p.str('q'),
    location: p.str('location'),
    holder: p.str('holder'),
    project: p.str('project'),
    tag: p.str('tag'),
    parent: p.str('parent'),
    limit: p.num('limit'),
    offset: p.num('offset'),
  }
}

export async function getSample(ctx: Ctx, idOrBarcode: string): Promise<Sample> {
  const direct = await ctx.store.get<Sample>('samples', idOrBarcode)
  if (direct !== undefined) return direct
  const hit = (await ctx.store.list<Sample>('samples')).find((s) => s.barcode === idOrBarcode)
  if (hit === undefined) return notFound('sample', idOrBarcode)
  return hit
}

export async function listSamples(ctx: Ctx, f: SampleFilter): Promise<Page<Sample>> {
  const [all, nodes] = await Promise.all([ctx.store.list<Sample>('samples'), loadNodes(ctx.store)])
  const sub = f.location === undefined ? undefined : subtreeIds(nodes, f.location)
  const rows = all.filter(
    (s) =>
      (f.status === undefined || s.status === f.status) &&
      (f.type === undefined || s.type === f.type) &&
      (f.holder === undefined || s.holder === f.holder) &&
      (f.project === undefined || s.projectId === f.project) &&
      (f.tag === undefined || s.tags.includes(f.tag)) &&
      (f.parent === undefined || s.parentId === f.parent) &&
      (sub === undefined || (s.locationId !== undefined && sub.has(s.locationId))) &&
      matchText(
        f.q,
        s.id,
        s.barcode,
        s.name,
        s.tags,
        s.fields,
        s.locationPath,
        s.holder,
        s.projectId,
        s.note,
      ),
  )
  return page(sortByUpdated(rows), f.limit, f.offset)
}

export function occupancyMap(samples: readonly Sample[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of samples) {
    if (s.locationId !== undefined && s.status !== 'discarded')
      m.set(s.locationId, (m.get(s.locationId) ?? 0) + 1)
  }
  return m
}

async function typeDef(ctx: Ctx, type: string): Promise<{ fields: import('./fields.ts').FieldDef[] }> {
  const cfg = await loadCustomFields(ctx.store)
  const def = cfg.sampleTypes[type]
  if (def === undefined)
    return invalid(`unknown sample type "${type}"; known: ${Object.keys(cfg.sampleTypes).join(', ')}`)
  return def
}

function placeIn(
  nodes: readonly StorageNode[],
  all: readonly Sample[],
  locationId: string,
  exceptId: string | undefined,
): { locationId: string; locationPath: string } {
  const others = all.filter(
    (s) => s.id !== exceptId && s.status !== 'discarded' && s.locationId === locationId,
  ).length
  assertPositionFree(nodes, locationId, others)
  return { locationId, locationPath: pathOf(nodes, locationId) }
}

export interface RegisterInput {
  name: string
  type?: string | undefined
  barcode?: string | undefined
  fields?: Record<string, unknown> | undefined
  location?: string | undefined
  project?: string | undefined
  quantity?: number | undefined
  unit?: string | undefined
  tags?: string[] | undefined
  note?: string | undefined
  parentId?: string | undefined
  holder?: string | undefined
}

async function registerOne(
  ctx: Ctx,
  input: RegisterInput,
  all: Sample[],
  nodes: StorageNode[],
  defaultType: string,
): Promise<Sample> {
  const type = input.type ?? defaultType
  const def = await typeDef(ctx, type)
  if (input.name.trim() === '') return invalid('name is required')
  const id = await ctx.store.newId(ID_PREFIX, 6)
  const barcode = input.barcode ?? id
  if (all.some((s) => s.barcode === barcode || s.id === barcode))
    return conflict(`barcode already in use: ${barcode}`)
  const place = input.location === undefined ? undefined : placeIn(nodes, all, input.location, undefined)
  const sample: Sample = stamp(ctx.operator, {
    id,
    barcode,
    name: input.name.trim(),
    type,
    status: (place === undefined ? 'registered' : 'in_stock') as SampleStatus,
    fields: coerceFields(def.fields, input.fields ?? {}),
    tags: input.tags ?? [],
    ...(place ?? {}),
    ...(input.project !== undefined ? { projectId: input.project } : {}),
    ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
    ...(input.unit !== undefined ? { unit: input.unit } : {}),
    ...(input.note !== undefined ? { note: input.note } : {}),
    ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
    ...(input.holder !== undefined ? { holder: input.holder } : {}),
  })
  await ctx.store.put('samples', sample)
  all.push(sample)
  await ctx.store.appendEvent({
    entity: 'sample',
    entityId: id,
    action: input.parentId === undefined ? 'register' : 'derive',
    operator: ctx.operator,
    toStatus: sample.status,
    toLocation: sample.locationPath,
    data: { barcode, type, ...(input.parentId !== undefined ? { parentId: input.parentId } : {}) },
  })
  return sample
}

export async function registerSamples(ctx: Ctx, input: RegisterInput, count = 1): Promise<Sample[]> {
  if (!Number.isInteger(count) || count < 1 || count > 500)
    return invalid('count must be an integer between 1 and 500')
  if (count > 1 && input.barcode !== undefined) return invalid('barcode cannot be combined with count > 1')
  if (count > 1 && input.location !== undefined)
    return invalid('location cannot be combined with count > 1; store samples individually')
  return ctx.store.tx(async () => {
    const [all, nodes, cfg] = await Promise.all([
      ctx.store.list<Sample>('samples'),
      loadNodes(ctx.store),
      loadCustomFields(ctx.store),
    ])
    const defaultType = Object.keys(cfg.sampleTypes)[0] as string
    const out: Sample[] = []
    for (let i = 0; i < count; i += 1) out.push(await registerOne(ctx, input, all, nodes, defaultType))
    return out
  })
}

export async function updateSample(
  ctx: Ctx,
  idOrBarcode: string,
  patch: {
    name?: string | undefined
    fields?: Record<string, unknown> | undefined
    tags?: string[] | undefined
    note?: string | undefined
    project?: string | undefined
    quantity?: number | undefined
    unit?: string | undefined
  },
): Promise<Sample> {
  return ctx.store.tx(async () => {
    const s = await getSample(ctx, idOrBarcode)
    if (s.status === 'discarded') return badState('a discarded sample cannot be edited')
    if (patch.name !== undefined) {
      if (patch.name.trim() === '') return invalid('name is required')
      s.name = patch.name.trim()
    }
    if (patch.fields !== undefined)
      s.fields = coerceFields((await typeDef(ctx, s.type)).fields, patch.fields, s.fields)
    if (patch.tags !== undefined) s.tags = patch.tags
    if (patch.note !== undefined) s.note = patch.note
    if (patch.project !== undefined) s.projectId = patch.project
    if (patch.quantity !== undefined) s.quantity = patch.quantity
    if (patch.unit !== undefined) s.unit = patch.unit
    await ctx.store.put('samples', touch(s))
    await ctx.store.appendEvent({
      entity: 'sample',
      entityId: s.id,
      action: 'update',
      operator: ctx.operator,
      toStatus: s.status,
      toLocation: s.locationPath,
    })
    return s
  })
}

export interface ActionInput {
  location?: string | undefined
  to?: string | undefined
  purpose?: string | undefined
  reason?: string | undefined
  note?: string | undefined
  project?: string | undefined
}

const FROM: Record<SampleAction, readonly SampleStatus[]> = {
  store: ['registered', 'in_stock', 'returned', 'in_transit'],
  dispense: ['registered', 'in_stock', 'returned'],
  transfer: ['in_stock', 'dispensed', 'in_transit', 'registered', 'returned'],
  return: ['dispensed', 'in_transit'],
  discard: ['registered', 'in_stock', 'dispensed', 'in_transit', 'returned'],
}

async function applyOne(
  ctx: Ctx,
  idOrBarcode: string,
  action: SampleAction,
  input: ActionInput,
  all: Sample[],
  nodes: StorageNode[],
): Promise<Sample> {
  const s = await getSample(ctx, idOrBarcode)
  const prev = { status: s.status, location: s.locationPath }
  if (!FROM[action].includes(s.status))
    return badState(`cannot ${action} a sample in status "${s.status}" (${s.id})`)
  const free = (): void => {
    delete s.locationId
    delete s.locationPath
  }
  switch (action) {
    case 'store': {
      if (input.location === undefined) return invalid('location is required')
      Object.assign(s, placeIn(nodes, all, input.location, s.id))
      s.status = 'in_stock'
      delete s.holder
      break
    }
    case 'dispense': {
      if (input.to === undefined) return invalid('"to" (recipient) is required')
      free()
      s.status = 'dispensed'
      s.holder = input.to
      break
    }
    case 'transfer': {
      if (input.to === undefined && input.location === undefined)
        return invalid('"to" or "location" is required')
      if (input.location !== undefined) {
        Object.assign(s, placeIn(nodes, all, input.location, s.id))
        s.status = 'in_stock'
        delete s.holder
        if (input.to !== undefined) {
          free()
          s.status = 'in_transit'
          s.holder = input.to
        }
      } else {
        free()
        s.status = 'in_transit'
        s.holder = input.to as string
      }
      break
    }
    case 'return': {
      delete s.holder
      if (input.location !== undefined) {
        Object.assign(s, placeIn(nodes, all, input.location, s.id))
        s.status = 'in_stock'
      } else {
        s.status = 'returned'
      }
      break
    }
    case 'discard': {
      if (input.reason === undefined) return invalid('reason is required')
      free()
      delete s.holder
      s.status = 'discarded'
      s.discardReason = input.reason
      break
    }
  }
  if (input.project !== undefined) s.projectId = input.project
  await ctx.store.put('samples', touch(s))
  const idx = all.findIndex((x) => x.id === s.id)
  if (idx >= 0) all[idx] = s
  await ctx.store.appendEvent({
    entity: 'sample',
    entityId: s.id,
    action,
    operator: ctx.operator,
    fromStatus: prev.status,
    toStatus: s.status,
    fromLocation: prev.location,
    toLocation: s.locationPath,
    note: input.note ?? input.purpose ?? input.reason,
    data: {
      ...(s.holder !== undefined ? { holder: s.holder } : {}),
      ...(input.purpose !== undefined ? { purpose: input.purpose } : {}),
    },
  })
  return s
}

export async function sampleAction(
  ctx: Ctx,
  idOrBarcode: string,
  action: SampleAction,
  input: ActionInput,
): Promise<Sample> {
  return ctx.store.tx(async () => {
    const [all, nodes] = await Promise.all([ctx.store.list<Sample>('samples'), loadNodes(ctx.store)])
    return applyOne(ctx, idOrBarcode, action, input, all, nodes)
  })
}

export interface BulkResult {
  id: string
  ok: boolean
  sample?: Sample
  error?: string
}

export async function bulkSampleAction(
  ctx: Ctx,
  ids: string[],
  action: SampleAction,
  inputs: ActionInput | ActionInput[],
): Promise<BulkResult[]> {
  if (ids.length === 0) return invalid('ids is required')
  if (Array.isArray(inputs) && inputs.length !== ids.length)
    return invalid('per-sample inputs must match ids length')
  return ctx.store.tx(async () => {
    const [all, nodes] = await Promise.all([ctx.store.list<Sample>('samples'), loadNodes(ctx.store)])
    const out: BulkResult[] = []
    for (const [i, id] of ids.entries()) {
      const input = Array.isArray(inputs) ? (inputs[i] as ActionInput) : inputs
      try {
        out.push({ id, ok: true, sample: await applyOne(ctx, id, action, input, all, nodes) })
      } catch (error) {
        out.push({ id, ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    }
    return out
  })
}

export async function deriveSamples(
  ctx: Ctx,
  parentIdOrBarcode: string,
  count: number,
  overrides: Omit<RegisterInput, 'parentId'>,
): Promise<Sample[]> {
  if (!Number.isInteger(count) || count < 1 || count > 200)
    return invalid('count must be an integer between 1 and 200')
  if (count > 1 && overrides.location !== undefined)
    return invalid('location cannot be combined with count > 1; store samples individually')
  return ctx.store.tx(async () => {
    const [all, nodes] = await Promise.all([ctx.store.list<Sample>('samples'), loadNodes(ctx.store)])
    const parent = await getSample(ctx, parentIdOrBarcode)
    if (parent.status === 'discarded') return badState('cannot derive from a discarded sample')
    const out: Sample[] = []
    for (let i = 1; i <= count; i += 1) {
      const child = await registerOne(
        ctx,
        {
          ...overrides,
          name: overrides.name === '' ? `${parent.name}-${String(i)}` : overrides.name,
          type: overrides.type ?? parent.type,
          parentId: parent.id,
          ...(overrides.project === undefined && parent.projectId !== undefined
            ? { project: parent.projectId }
            : {}),
          fields: overrides.fields ?? parent.fields,
        },
        all,
        nodes,
        parent.type,
      )
      out.push(child)
    }
    await ctx.store.appendEvent({
      entity: 'sample',
      entityId: parent.id,
      action: 'derive-parent',
      operator: ctx.operator,
      toStatus: parent.status,
      data: { children: out.map((c) => c.id) },
    })
    return out
  })
}

export async function lineage(
  ctx: Ctx,
  idOrBarcode: string,
): Promise<{ ancestors: Sample[]; descendants: Sample[] }> {
  const all = await ctx.store.list<Sample>('samples')
  const byId = new Map(all.map((s) => [s.id, s]))
  const self = await getSample(ctx, idOrBarcode)
  const ancestors: Sample[] = []
  let cur = self.parentId === undefined ? undefined : byId.get(self.parentId)
  while (cur !== undefined && ancestors.length < 50) {
    ancestors.unshift(cur)
    cur = cur.parentId === undefined ? undefined : byId.get(cur.parentId)
  }
  const descendants: Sample[] = []
  const queue = [self.id]
  while (queue.length > 0 && descendants.length < 1000) {
    const pid = queue.shift() as string
    for (const s of all) {
      if (s.parentId === pid) {
        descendants.push(s)
        queue.push(s.id)
      }
    }
  }
  return { ancestors, descendants }
}

export async function listViews(ctx: Ctx): Promise<SavedView[]> {
  return (await ctx.store.getConfig<{ samples: SavedView[] }>('views', { samples: [] })).samples
}

export async function saveView(ctx: Ctx, view: SavedView): Promise<SavedView[]> {
  if (view.name.trim() === '') return invalid('name is required')
  return ctx.store.tx(async () => {
    const views = (await listViews(ctx)).filter((v) => v.name !== view.name)
    views.push(view)
    await ctx.store.setConfig('views', { samples: views })
    return views
  })
}

export async function deleteView(ctx: Ctx, name: string): Promise<SavedView[]> {
  return ctx.store.tx(async () => {
    const views = (await listViews(ctx)).filter((v) => v.name !== name)
    await ctx.store.setConfig('views', { samples: views })
    return views
  })
}
