import {
  computeAlerts,
  createMaterial,
  decideApproval,
  getBatch,
  getMaterial,
  issue,
  listApprovals,
  listBatches,
  listMaterials,
  listTx,
  receive,
  returnStock,
  scrap,
  stocktake,
  updateBatch,
  updateMaterial,
} from './materials.ts'
import type { Ctx } from './context.ts'
import { doctor } from './doctor.ts'
import {
  cancelReservation,
  endMaintenance,
  endUse,
  getEquipment,
  listEquipment,
  listMaintenance,
  listReservations,
  listUsage,
  registerEquipment,
  reserve,
  retireEquipment,
  startMaintenance,
  startUse,
  updateEquipment,
  EQUIPMENT_STATUSES,
} from './equipment.ts'
import { invalid, notFound, Params } from './errors.ts'
import { loadCustomFields, mergePresets, validateCustomFieldsConfig } from './fields.ts'
import {
  bulkSampleAction,
  deleteView,
  deriveSamples,
  filterFromParams,
  getSample,
  lineage,
  listSamples,
  listViews,
  registerSamples,
  sampleAction,
  saveView,
  updateSample,
  SAMPLE_STATUSES,
  type ActionInput,
  type SampleAction,
} from './samples.ts'
import { scan, search, type EntityKind } from './search.ts'
import { storageOccupancy, addNode, addPositions, buildTree, loadNodes, removeNode, updateNode } from './storage-tree.ts'
import { COLLECTIONS, SCHEMA_VERSION } from './store.ts'

export interface CommandDef {
  summary: string
  params: string
  write: boolean
  run(ctx: Ctx, p: Params): Promise<unknown>
}

const registry = new Map<string, CommandDef>()

function def(key: string, summary: string, params: string, write: boolean, run: CommandDef['run']): void {
  registry.set(key, { summary, params, write, run })
}

function actionInput(p: Params): ActionInput {
  return {
    location: p.str('location'),
    to: p.str('to'),
    purpose: p.str('purpose'),
    reason: p.str('reason'),
    note: p.str('note'),
    project: p.str('project'),
  }
}

const SAMPLE_ACTIONS: readonly SampleAction[] = ['store', 'dispense', 'transfer', 'return', 'discard']

def(
  'samples.list',
  'List/filter samples',
  'status type q location holder project tag parent limit offset',
  false,
  (ctx, p) => listSamples(ctx, filterFromParams(p)),
)
def('samples.get', 'Get a sample by id or barcode with lineage and history', 'id*', false, async (ctx, p) => {
  const sample = await getSample(ctx, p.req('id'))
  return {
    sample,
    lineage: await lineage(ctx, sample.id),
    events: await ctx.store.queryEvents({ entity: 'sample', entityId: sample.id, limit: 200 }),
  }
})
def('samples.history', 'Circulation log of a sample', 'id* limit', false, async (ctx, p) => {
  const sample = await getSample(ctx, p.req('id'))
  return ctx.store.queryEvents({ entity: 'sample', entityId: sample.id, limit: p.num('limit') ?? 500 })
})
def(
  'samples.create',
  'Register one or more samples (barcode defaults to the id)',
  'name* type barcode fields(json) location project quantity unit tags note holder count',
  true,
  async (ctx, p) => {
    const items = await registerSamples(
      ctx,
      {
        name: p.req('name'),
        type: p.str('type'),
        barcode: p.str('barcode'),
        fields: p.obj('fields'),
        location: p.str('location'),
        project: p.str('project'),
        quantity: p.num('quantity'),
        unit: p.str('unit'),
        tags: p.list('tags'),
        note: p.str('note'),
        holder: p.str('holder'),
      },
      p.num('count') ?? 1,
    )
    return { items }
  },
)
def(
  'samples.update',
  'Edit sample metadata (status and location change through actions)',
  'id* name fields(json) tags note project quantity unit',
  true,
  (ctx, p) =>
    updateSample(ctx, p.req('id'), {
      name: p.str('name'),
      fields: p.has('fields') ? p.obj('fields') : undefined,
      tags: p.has('tags') ? p.list('tags') : undefined,
      note: p.str('note'),
      project: p.str('project'),
      quantity: p.num('quantity'),
      unit: p.str('unit'),
    }),
)
for (const action of SAMPLE_ACTIONS) {
  const params = {
    store: 'id* location* note',
    dispense: 'id* to* purpose project note',
    transfer: 'id* to location note',
    return: 'id* location note',
    discard: 'id* reason*',
  }[action]
  const summary = {
    store: 'Put a sample into a storage position',
    dispense: 'Hand a sample out to a person',
    transfer: 'Move a sample to a person (in transit) or a position',
    return: 'Return a sample; with location it is stored again',
    discard: 'Discard a sample',
  }[action]
  def(`samples.${action}`, summary, params, true, (ctx, p) =>
    sampleAction(ctx, p.req('id'), action, actionInput(p)),
  )
}
def(
  'samples.derive',
  'Derive child samples from a parent',
  'id* count name type fields(json) location tags note project',
  true,
  async (ctx, p) => {
    const items = await deriveSamples(ctx, p.req('id'), p.num('count') ?? 1, {
      name: p.str('name') ?? '',
      type: p.str('type'),
      fields: p.has('fields') ? p.obj('fields') : undefined,
      location: p.str('location'),
      tags: p.has('tags') ? p.list('tags') : undefined,
      note: p.str('note'),
      project: p.str('project'),
    })
    return { items }
  },
)
def(
  'samples.bulk',
  'Apply one action to many samples; per-sample results',
  'ids* action* (store|dispense|transfer|return|discard) locations to purpose reason note project',
  true,
  async (ctx, p) => {
    const action = p.oneOf('action', SAMPLE_ACTIONS)
    if (action === undefined) return invalid('action is required')
    const ids = p.list('ids')
    const locations = p.list('locations')
    const inputs =
      locations.length > 0
        ? ids.map((_, i) => ({ ...actionInput(p), location: locations[i] }))
        : actionInput(p)
    return { results: await bulkSampleAction(ctx, ids, action, inputs) }
  },
)
def('samples.views', 'Saved sample filter views', '', false, async (ctx) => ({ views: await listViews(ctx) }))
def('samples.view-save', 'Save a filter view', 'name* filter(json)', true, async (ctx, p) => ({
  views: await saveView(ctx, { name: p.req('name'), filter: p.obj('filter') }),
}))
def('samples.view-delete', 'Delete a saved view', 'name*', true, async (ctx, p) => ({
  views: await deleteView(ctx, p.req('name')),
}))

def(
  'storage.tree',
  'Storage tree (fridge > cabinet > shelf > position) with occupancy',
  '',
  false,
  async (ctx) => {
    const [nodes, occ] = await Promise.all([loadNodes(ctx.store), storageOccupancy(ctx.store)])
    return { tree: buildTree(nodes, occ) }
  },
)
def(
  'storage.add',
  'Add a node under a parent (no parent = fridge)',
  'parent name* capacity note',
  true,
  (ctx, p) =>
    addNode(ctx, {
      parentId: p.str('parent'),
      name: p.req('name'),
      capacity: p.num('capacity'),
      note: p.str('note'),
    }),
)
def(
  'storage.add-positions',
  'Add several positions to a shelf',
  'parent* names* capacity',
  true,
  async (ctx, p) => ({ items: await addPositions(ctx, p.req('parent'), p.list('names'), p.num('capacity')) }),
)
def('storage.update', 'Rename a node or change capacity', 'id* name capacity note', true, async (ctx, p) => {
  const occ = await storageOccupancy(ctx.store)
  return updateNode(
    ctx,
    p.req('id'),
    { name: p.str('name'), capacity: p.num('capacity'), note: p.str('note') },
    (id) => occ.get(id) ?? 0,
  )
})
def('storage.remove', 'Remove an empty leaf node', 'id*', true, async (ctx, p) => {
  const occ = await storageOccupancy(ctx.store)
  const id = p.req('id')
  await removeNode(ctx, id, (nodeId) => occ.get(nodeId) ?? 0)
  return { removed: id }
})

def(
  'materials.list',
  'List materials with stock totals',
  'q category critical low(bool) status limit offset',
  false,
  (ctx, p) =>
    listMaterials(ctx, {
      q: p.str('q'),
      category: p.str('category'),
      critical: p.has('critical') ? p.bool('critical') : undefined,
      lowOnly: p.bool('low'),
      status: p.str('status'),
      limit: p.num('limit'),
      offset: p.num('offset'),
    }),
)
def('materials.get', 'Material with batches and recent transactions', 'id*', false, async (ctx, p) => {
  const material = await getMaterial(ctx, p.req('id'))
  return {
    material,
    batches: (await listBatches(ctx, { material: material.id })).items,
    transactions: (await listTx(ctx, { material: material.id, limit: 50 })).items,
  }
})
def(
  'materials.create',
  'Create material master data',
  'code* name* baseUnit* units(json [{name,factor}]) category critical(bool) minStock shelfLifeDays supplier locationId(storage.tree position ID) location(legacy) fields(json) note',
  true,
  (ctx, p) =>
    createMaterial(ctx, {
      code: p.req('code'),
      name: p.req('name'),
      baseUnit: p.req('baseUnit'),
      units: p.has('units') ? parseJson(p.raw.units) : undefined,
      category: p.str('category'),
      critical: p.has('critical') ? p.bool('critical') : undefined,
      minStock: p.num('minStock'),
      shelfLifeDays: p.num('shelfLifeDays'),
      supplier: p.str('supplier'),
      locationId: p.raw.locationId === '' ? '' : p.str('locationId'),
      location: p.str('location'),
      fields: p.obj('fields'),
      note: p.str('note'),
    }),
)
def(
  'materials.update',
  'Edit material master data',
  'id* name category units(json) critical(bool) minStock shelfLifeDays supplier locationId(storage.tree position ID) location(legacy) fields(json) note status(active|inactive)',
  true,
  (ctx, p) =>
    updateMaterial(ctx, p.req('id'), {
      name: p.str('name'),
      category: p.str('category'),
      units: p.has('units') ? parseJson(p.raw.units) : undefined,
      critical: p.has('critical') ? p.bool('critical') : undefined,
      minStock: p.num('minStock'),
      shelfLifeDays: p.num('shelfLifeDays'),
      supplier: p.str('supplier'),
      locationId: p.raw.locationId === '' ? '' : p.str('locationId'),
      location: p.raw.location === '' ? '' : p.str('location'),
      fields: p.has('fields') ? p.obj('fields') : undefined,
      note: p.str('note'),
      status: p.oneOf('status', ['active', 'inactive'] as const),
    }),
)
def('batches.list', 'List batches', 'material status q expiringDays limit offset', false, (ctx, p) =>
  listBatches(ctx, {
    material: p.str('material'),
    status: p.str('status'),
    q: p.str('q'),
    expiringDays: p.num('expiringDays'),
    limit: p.num('limit'),
    offset: p.num('offset'),
  }),
)
def('batches.get', 'Batch (id, barcode) with its transactions', 'id*', false, async (ctx, p) => {
  const batch = await getBatch(ctx, p.req('id'))
  return {
    batch,
    material: await getMaterial(ctx, batch.materialId),
    transactions: (await listTx(ctx, { batch: batch.id })).items,
  }
})
def(
  'batches.receive',
  'Receive stock; creates a batch or tops up the batch with the same lotNo',
  'material* lotNo* qty* unit supplier mfgDate expiry locationId(storage.tree position ID) location(legacy) barcode fields(json) docFields(json) project ref note',
  true,
  (ctx, p) =>
    receive(ctx, {
      material: p.req('material'),
      lotNo: p.req('lotNo'),
      qty: p.reqNum('qty'),
      unit: p.str('unit'),
      supplier: p.str('supplier'),
      mfgDate: p.str('mfgDate'),
      expiry: p.str('expiry'),
      locationId: p.raw.locationId === '' ? '' : p.str('locationId'),
      location: p.str('location'),
      barcode: p.str('barcode'),
      fields: p.obj('fields'),
      docFields: p.obj('docFields'),
      project: p.str('project'),
      ref: p.str('ref'),
      note: p.str('note'),
    }),
)
def(
  'batches.update',
  'Edit batch expiry/location/supplier/fields',
  'id* expiry locationId(storage.tree position ID) location(legacy) supplier fields(json)',
  true,
  (ctx, p) =>
    updateBatch(ctx, p.req('id'), {
      expiry: p.str('expiry'),
      locationId: p.raw.locationId === '' ? '' : p.str('locationId'),
      location: p.str('location'),
      supplier: p.str('supplier'),
      fields: p.has('fields') ? p.obj('fields') : undefined,
    }),
)
def(
  'stock.issue',
  'Issue stock (FEFO batch if only material is given); critical materials create a pending approval',
  'batch|material qty* unit project note docFields(json) allowExpired(bool)',
  true,
  (ctx, p) =>
    issue(ctx, {
      batch: p.str('batch'),
      material: p.str('material'),
      qty: p.reqNum('qty'),
      unit: p.str('unit'),
      project: p.str('project'),
      note: p.str('note'),
      docFields: p.obj('docFields'),
      allowExpired: p.bool('allowExpired'),
    }),
)
def(
  'stock.return',
  'Return previously issued stock to a batch',
  'batch* qty* unit project note',
  true,
  (ctx, p) =>
    returnStock(ctx, {
      batch: p.req('batch'),
      qty: p.reqNum('qty'),
      unit: p.str('unit'),
      project: p.str('project'),
      note: p.str('note'),
    }),
)
def(
  'stock.stocktake',
  'Record a counted quantity; the difference becomes an adjustment transaction',
  'batch* counted* unit note',
  true,
  (ctx, p) =>
    stocktake(ctx, {
      batch: p.req('batch'),
      counted: p.reqNum('counted'),
      unit: p.str('unit'),
      note: p.str('note'),
    }),
)
def(
  'stock.scrap',
  'Scrap stock (all of the batch when qty is omitted)',
  'batch* qty unit reason*',
  true,
  (ctx, p) =>
    scrap(ctx, { batch: p.req('batch'), qty: p.num('qty'), unit: p.str('unit'), reason: p.req('reason') }),
)
def('stock.tx', 'Stock transactions', 'batch material type project limit', false, (ctx, p) =>
  listTx(ctx, {
    batch: p.str('batch'),
    material: p.str('material'),
    type: p.str('type'),
    project: p.str('project'),
    limit: p.num('limit'),
  }),
)
def('approvals.list', 'Issue approvals', 'status material limit', false, (ctx, p) =>
  listApprovals(ctx, { status: p.str('status'), material: p.str('material'), limit: p.num('limit') }),
)
def('approvals.approve', 'Approve a pending issue; stock is booked now', 'id* reason', true, (ctx, p) =>
  decideApproval(ctx, p.req('id'), 'approved', p.str('reason')),
)
def('approvals.reject', 'Reject a pending issue', 'id* reason*', true, (ctx, p) =>
  decideApproval(ctx, p.req('id'), 'rejected', p.req('reason')),
)

def(
  'equipment.list',
  'Equipment ledger with live status',
  'status category q limit offset',
  false,
  (ctx, p) =>
    listEquipment(ctx, {
      status: p.oneOf('status', EQUIPMENT_STATUSES),
      category: p.str('category'),
      q: p.str('q'),
      limit: p.num('limit'),
      offset: p.num('offset'),
    }),
)
def('equipment.get', 'Equipment with usage, maintenance and reservations', 'id*', false, async (ctx, p) => {
  const equipment = await getEquipment(ctx, p.req('id'))
  return {
    equipment,
    usage: (await listUsage(ctx, { equipment: equipment.id, limit: 50 })).items,
    maintenance: await listMaintenance(ctx, equipment.id),
    reservations: (await listReservations(ctx, { equipment: equipment.id, status: 'booked' })).items,
    events: await ctx.store.queryEvents({ entity: 'equipment', entityId: equipment.id, limit: 100 }),
  }
})
def(
  'equipment.register',
  'Register equipment',
  'name* model serial category location owner barcode fields(json) note',
  true,
  (ctx, p) =>
    registerEquipment(ctx, {
      name: p.req('name'),
      model: p.str('model'),
      serial: p.str('serial'),
      category: p.str('category'),
      location: p.str('location'),
      owner: p.str('owner'),
      barcode: p.str('barcode'),
      fields: p.obj('fields'),
      note: p.str('note'),
    }),
)
def(
  'equipment.update',
  'Edit equipment',
  'id* name model serial category location owner fields(json) note',
  true,
  (ctx, p) =>
    updateEquipment(ctx, p.req('id'), {
      name: p.str('name'),
      model: p.str('model'),
      serial: p.str('serial'),
      category: p.str('category'),
      location: p.str('location'),
      owner: p.str('owner'),
      fields: p.has('fields') ? p.obj('fields') : undefined,
      note: p.str('note'),
    }),
)
def('equipment.maintain-start', 'Start maintenance/calibration', 'id* kind* note', true, (ctx, p) =>
  startMaintenance(ctx, p.req('id'), { kind: p.req('kind'), note: p.str('note') }),
)
def('equipment.maintain-end', 'Finish maintenance', 'id* result cost note', true, (ctx, p) =>
  endMaintenance(ctx, p.req('id'), { result: p.str('result'), cost: p.num('cost'), note: p.str('note') }),
)
def('equipment.retire', 'Retire equipment', 'id* reason*', true, async (ctx, p) =>
  retireEquipment(ctx, p.req('id'), p.req('reason')),
)
def(
  'equipment.use-start',
  'Start using equipment',
  'id* user* project purpose sampleIds reservation force(bool) note',
  true,
  (ctx, p) =>
    startUse(ctx, p.req('id'), {
      user: p.req('user'),
      project: p.str('project'),
      purpose: p.str('purpose'),
      sampleIds: p.list('sampleIds'),
      reservation: p.str('reservation'),
      force: p.bool('force'),
      note: p.str('note'),
    }),
)
def('equipment.use-end', 'Finish using equipment', 'id* note', true, (ctx, p) =>
  endUse(ctx, p.req('id'), p.str('note')),
)
def('equipment.usage', 'Usage records', 'id user project open(bool) limit', false, (ctx, p) =>
  listUsage(ctx, {
    equipment: p.str('id'),
    user: p.str('user'),
    project: p.str('project'),
    openOnly: p.bool('open'),
    limit: p.num('limit'),
  }),
)
def('equipment.maintenance', 'Maintenance records', 'id', false, async (ctx, p) => ({
  items: await listMaintenance(ctx, p.str('id')),
}))
def('reservations.list', 'Reservations', 'equipment user status from to limit', false, (ctx, p) =>
  listReservations(ctx, {
    equipment: p.str('equipment'),
    user: p.str('user'),
    status: p.str('status'),
    from: p.str('from'),
    to: p.str('to'),
    limit: p.num('limit'),
  }),
)
def(
  'reservations.create',
  'Reserve equipment; overlapping bookings are rejected unless force',
  'equipment* user* start* end* project note force(bool)',
  true,
  (ctx, p) =>
    reserve(ctx, p.req('equipment'), {
      user: p.req('user'),
      start: p.reqDate('start'),
      end: p.reqDate('end'),
      project: p.str('project'),
      note: p.str('note'),
      force: p.bool('force'),
    }),
)
def('reservations.cancel', 'Cancel a reservation', 'id*', true, (ctx, p) =>
  cancelReservation(ctx, p.req('id')),
)

const CONFIG_NAMES = ['custom-fields', 'people', 'projects', 'alerts'] as const

def(
  'config.get',
  'Read a configuration document',
  `name* (${CONFIG_NAMES.join('|')})`,
  false,
  async (ctx, p) => {
    const name = p.oneOf('name', CONFIG_NAMES)
    if (name === undefined) return invalid('name is required')
    if (name === 'custom-fields') return loadCustomFields(ctx.store)
    if (name === 'people') return ctx.store.getConfig('people', { people: [] })
    if (name === 'projects') return ctx.store.getConfig('projects', { projects: [] })
    return ctx.store.getConfig('alerts', { expiringDays: 30 })
  },
)
def(
  'config.set',
  'Replace a configuration document',
  `name* (${CONFIG_NAMES.join('|')}) value*(json)`,
  true,
  async (ctx, p) => {
    const name = p.oneOf('name', CONFIG_NAMES)
    if (name === undefined) return invalid('name is required')
    const value = p.obj('value')
    return ctx.store.tx(async () => {
      if (name === 'custom-fields') {
        const v = validateCustomFieldsConfig(value)
        await ctx.store.setConfig(name, v)
        return v
      }
      if (name === 'alerts') {
        const days = Number(value.expiringDays)
        if (!Number.isInteger(days) || days < 0 || days > 3650)
          return invalid('expiringDays must be an integer between 0 and 3650')
        await ctx.store.setConfig(name, { expiringDays: days })
        return { expiringDays: days }
      }
      const list = value[name]
      if (!Array.isArray(list)) return invalid(`value must be {"${name}": [...]}`)
      await ctx.store.setConfig(name, { [name]: list })
      return { [name]: list }
    })
  },
)
def(
  'fields.apply-presets',
  'Add the preset sample types and custom fields that are missing (nothing is overwritten)',
  '',
  true,
  async (ctx) =>
    ctx.store.tx(async () => {
      const next = mergePresets(await loadCustomFields(ctx.store))
      await ctx.store.setConfig('custom-fields', next)
      return next
    }),
)
def(
  'events.list',
  'Audit log (newest first)',
  'entity id action operator since until limit',
  false,
  async (ctx, p) => ({
    items: await ctx.store.queryEvents({
      entity: p.str('entity'),
      entityId: p.str('id'),
      action: p.str('action'),
      operator: p.str('operator'),
      since: p.str('since'),
      until: p.str('until'),
      limit: p.num('limit'),
    }),
  }),
)

def(
  'search',
  'Search all entities by barcode, id or keyword',
  'q* kinds(sample,material,batch,equipment) limit',
  false,
  async (ctx, p) => ({
    hits: await search(
      ctx,
      p.req('q'),
      p.has('kinds') ? (p.list('kinds') as EntityKind[]) : undefined,
      p.num('limit'),
    ),
  }),
)
def('scan', 'Resolve a scanned barcode/QR payload to its record', 'code*', false, async (ctx, p) => {
  const hit = await scan(ctx, p.req('code'))
  if (hit === undefined) return notFound('code', p.req('code'))
  return hit
})
def('alerts', 'Expired / expiring batches, low stock, pending approvals', 'expiringDays', false, (ctx, p) =>
  computeAlerts(ctx, p.num('expiringDays')),
)
def(
  'doctor',
  'Check data integrity (balances, links, locations); fix=true repairs derivable issues',
  'fix(bool)',
  false,
  (ctx, p) => doctor(ctx, p.bool('fix')),
)
def('init', 'Initialize the local ledger', '', true, async (ctx) => ({
  dataDir: ctx.store.dir,
  schema: SCHEMA_VERSION,
}))
def('info', 'Data directory, schema and counters', '', false, async (ctx) => ({
  dataDir: ctx.store.dir,
  schema: SCHEMA_VERSION,
  counters: await ctx.store.counters(),
  operator: ctx.operator,
}))
def('export', 'Dump every collection and config as one JSON document', '', false, async (ctx) => {
  const data: Record<string, unknown> = {}
  for (const c of COLLECTIONS) data[c] = await ctx.store.list(c)
  return {
    schema: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
    config: {
      customFields: await loadCustomFields(ctx.store),
      storageTree: await loadNodes(ctx.store),
      people: await ctx.store.getConfig('people', { people: [] }),
      projects: await ctx.store.getConfig('projects', { projects: [] }),
    },
    events: await ctx.store.queryEvents({ limit: Number.MAX_SAFE_INTEGER }),
  }
})
def(
  'schema',
  'Self-description: commands, enums, custom field definitions, reference data',
  '',
  false,
  async (ctx) => ({
    commands: [...registry.entries()].map(([command, d]) => ({
      command,
      summary: d.summary,
      params: d.params,
      write: d.write,
    })),
    enums: { sampleStatus: SAMPLE_STATUSES, equipmentStatus: EQUIPMENT_STATUSES },
    customFields: await loadCustomFields(ctx.store),
    people: (await ctx.store.getConfig<{ people: unknown[] }>('people', { people: [] })).people,
    projects: (await ctx.store.getConfig<{ projects: unknown[] }>('projects', { projects: [] })).projects,
  }),
)

function parseJson(v: unknown): unknown {
  if (typeof v !== 'string') return v
  try {
    return JSON.parse(v) as unknown
  } catch {
    return invalid('value is not valid JSON')
  }
}

export async function runCommand(ctx: Ctx, command: string, raw: Record<string, unknown>): Promise<unknown> {
  const d = registry.get(command)
  if (d === undefined) {
    const known = [...registry.keys()].filter((k) => k.split('.')[0] === command.split('.')[0])
    return invalid(
      `unknown command "${command}"${known.length > 0 ? `; try: ${known.join(', ')}` : '; run "schema" to list commands'}`,
    )
  }
  return d.run(ctx, new Params(raw))
}
