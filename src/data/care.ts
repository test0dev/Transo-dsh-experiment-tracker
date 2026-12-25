/** 档案与架位图共用的类别，仅同类之间可移动。 */
export type Kind = 'animal' | 'cell'

/** 空间管理中的动物笼架或细胞培养架，行列数决定架位范围。 */
export type Rack = {
  id: string
  /** 界面显示的架号，旧数据可能为空。关联使用 id。 */
  code?: string
  name: string
  kind: Kind
  rows: number
  columns: number
}

/** 动物或细胞档案的当前信息和位置。 */
export type Entry = {
  id: string
  kind: Kind
  code: string
  name: string
  /** 设置中选择的负责人姓名。 */
  responsible: string
  /** 关联的 Project.id。 */
  project?: string
  note: string
  /** 当前 Rack.id，未分配时与 slot 一起留空。 */
  rack: string
  /** 架内坐标（如 A1），同一架位仅可由一份在用档案占用。 */
  slot: string
  /** 归档后释放架位，保留历史记录。 */
  archived: boolean
}

/** 一次档案变更，保留当时的位置描述。 */
export type Change = {
  /** 变更时刻，Unix 毫秒。 */
  time: number
  action: 'create' | 'move' | 'edit' | 'archive' | 'restore'
  location: string
}

/** 带变更历史的完整饲养或培养档案，最近变更排在前面。 */
export type RecordItem = Entry & { history: Change[] }

/** 本地整册保存的架位图和档案，位置占用由档案推算。 */
export type Registry = { racks: Rack[]; records: RecordItem[] }

export function nextRackCode(racks: Rack[], kind: Kind) {
  const used = new Set(racks.map((r) => r.code?.toUpperCase()))
  const prefix = kind === 'animal' ? 'AN-' : 'CL-'
  let index = 1
  while (used.has(prefix + String(index).padStart(3, '0'))) index++
  return prefix + String(index).padStart(3, '0')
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
