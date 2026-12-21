import { localOwner } from './members.ts'

export const careKey = 'transo.experiment-tracker.care.v1.' + localOwner.id
export type Kind = 'animal' | 'cell'
export type Rack = { id: string; code?: string; name: string; kind: Kind; rows: number; columns: number }
export type Entry = {
  id: string
  kind: Kind
  code: string
  name: string
  responsible: string
  project?: string
  note: string
  rack: string
  slot: string
  archived: boolean
}
export type Change = {
  time: number
  action: 'create' | 'move' | 'edit' | 'archive' | 'restore'
  location: string
}
export type RecordItem = Entry & { history: Change[] }
export type Registry = { racks: Rack[]; records: RecordItem[] }

export function slots(rack: Rack) {
  return Array.from(
    { length: rack.rows * rack.columns },
    (_, i) => String.fromCharCode(65 + Math.floor(i / rack.columns)) + ((i % rack.columns) + 1),
  )
}

export function locationOf(db: Registry, item: Entry) {
  const rack = db.racks.find((r) => r.id === item.rack)
  return rack ? rack.name + ' · ' + item.slot : ''
}

export function nextRackCode(racks: Rack[], kind: Kind) {
  const used = new Set(racks.map((r) => r.code?.toUpperCase()))
  const prefix = kind === 'animal' ? 'AN-' : 'CL-'
  let index = 1
  while (used.has(prefix + String(index).padStart(3, '0'))) index++
  return prefix + String(index).padStart(3, '0')
}

export function saveRack(db: Registry, rack: Rack): Registry {
  const old = db.racks.find((r) => r.id === rack.id)
  const code = rack.code?.trim() || old?.code || nextRackCode(db.racks, rack.kind)
  if (db.racks.some((r) => r.id !== rack.id && r.code?.toUpperCase() === code.toUpperCase()))
    throw Error('rackCode')
  if (
    !rack.name.trim() ||
    db.racks.some((r) => r.id !== rack.id && r.name.toLowerCase() === rack.name.trim().toLowerCase())
  )
    throw Error('name')
  if (![rack.rows, rack.columns].every((n) => Number.isInteger(n) && n >= 1 && n <= 24)) throw Error('size')
  if (
    old &&
    db.records.some((i) => i.rack === rack.id && (i.kind !== rack.kind || !slots(rack).includes(i.slot)))
  )
    throw Error('occupied')
  return {
    ...db,
    racks: [...db.racks.filter((r) => r.id !== rack.id), { ...rack, code, name: rack.name.trim() }],
  }
}

export function saveEntry(db: Registry, draft: Entry, time = Date.now()): Registry {
  const old = db.records.find((i) => i.id === draft.id)
  const item = { ...draft, code: draft.code.trim(), name: draft.name.trim() }
  if (!item.code || !item.name || (old && old.kind !== item.kind)) throw Error('required')
  if (
    db.records.some(
      (i) => i.id !== item.id && i.kind === item.kind && i.code.toLowerCase() === item.code.toLowerCase(),
    )
  )
    throw Error('code')
  if (item.archived) {
    item.rack = ''
    item.slot = ''
  }
  if (item.rack || item.slot) {
    const rack = db.racks.find((r) => r.id === item.rack)
    if (!rack || rack.kind !== item.kind || !slots(rack).includes(item.slot)) throw Error('position')
    if (db.records.some((i) => i.id !== item.id && i.rack === item.rack && i.slot === item.slot))
      throw Error('occupied')
  }
  const action: Change['action'] = !old
    ? 'create'
    : old.archived !== item.archived
      ? item.archived
        ? 'archive'
        : 'restore'
      : old.rack !== item.rack || old.slot !== item.slot
        ? 'move'
        : 'edit'
  const event = { time, action, location: locationOf(db, item.archived && old ? old : item) }
  return {
    ...db,
    records: [
      { ...item, history: [event, ...(old?.history ?? [])] },
      ...db.records.filter((i) => i.id !== item.id),
    ],
  }
}

export function moveRecord(db: Registry, source: Entry, rack: string, slot: string): Registry {
  const item = db.records.find((i) => i.id === source.id)
  if (!item || item.archived || !item.rack || item.rack !== source.rack || item.slot !== source.slot)
    throw Error('conflict')
  if (!rack || !slot) throw Error('position')
  if (item.rack === rack && item.slot === slot) return db
  return saveEntry(db, { ...item, rack, slot })
}

export function parseRegistry(raw: string | null): Registry {
  if (raw === null) return { racks: [], records: [] }
  const db: Registry = JSON.parse(raw)
  const strings = (...values: unknown[]) => values.every((v) => typeof v === 'string')
  const valid = (r: Rack | Entry) =>
    r.id && typeof r.id === 'string' && (r.kind === 'animal' || r.kind === 'cell')
  if (
    !Array.isArray(db.racks) ||
    !Array.isArray(db.records) ||
    !db.racks.every(
      (r) =>
        valid(r) &&
        strings(r.name) &&
        (r.code === undefined || strings(r.code)) &&
        [r.rows, r.columns].every((n) => Number.isInteger(n) && n >= 1 && n <= 24),
    ) ||
    !db.records.every(
      (i) =>
        valid(i) &&
        strings(i.code, i.name, i.responsible, i.rack, i.slot, i.note) &&
        (i.project === undefined || typeof i.project === 'string') &&
        typeof i.archived === 'boolean' &&
        Array.isArray(i.history) &&
        i.history.every(
          (e) =>
            Number.isFinite(e.time) &&
            strings(e.location) &&
            ['create', 'edit', 'move', 'archive', 'restore'].includes(e.action),
        ),
    )
  )
    throw Error('storage')
  for (const rack of db.racks) if (!rack.code?.trim()) rack.code = nextRackCode(db.racks, rack.kind)
  return db
}
