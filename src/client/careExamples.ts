import {
  careKey,
  parseRegistry,
  saveEntry,
  slots,
  type Entry,
  type Rack,
  type Registry,
} from './careModel.ts'

export { exampleKey, modeKey } from '../data/keys.ts'
import { modeKey } from '../data/keys.ts'

export function initialExampleMode(storage: Pick<Storage, 'getItem'>) {
  const mode = storage.getItem(modeKey)
  if (mode !== null) return mode === 'examples'
  return parseRegistry(storage.getItem(careKey)).records.length === 0
}

// A separate fictional register. Reuse the normal transitions so archived records
// release their positions and every history entry matches the grid.
export function careExamples(now = Date.now()): Registry {
  const racks: Rack[] = [
    { id: 'a1', kind: 'animal', name: '东区 · 01 号笼架', rows: 3, columns: 6 },
    { id: 'a2', kind: 'animal', name: '东区 · 02 号笼架', rows: 2, columns: 3 },
    { id: 'a3', kind: 'animal', name: '西区 · 备用笼架', rows: 2, columns: 4 },
    { id: 'c1', kind: 'cell', name: '影像室 · A 架', rows: 4, columns: 6 },
    { id: 'c2', kind: 'cell', name: '影像室 · B 架', rows: 3, columns: 4 },
    { id: 'c3', kind: 'cell', name: '共享室 · C 架', rows: 2, columns: 4 },
  ]
  let db: Registry = { racks, records: [] }
  const hour = 3600000
  const staff = ['林清', '陈舟', '宋雨晴', '周扬', '方宁']
  const animals = ['小鼠 · 白桦', '小鼠 · 青松', '大鼠 · 银杏', '豚鼠 · 海棠']
  const cells = ['上皮细胞 · 形态图谱', '成纤维细胞 · 影像对照', '内皮细胞 · 结构观察', '神经细胞 · 图像归档']
  for (const kind of ['animal', 'cell'] as const) {
    const animal = kind === 'animal'
    const group = racks.filter((r) => r.kind === kind)
    const first = group[0]!
    const prefix = animal ? 'AN' : 'CL'
    const names = animal ? animals : cells
    let index = 0
    function create(rack: string, slot: string, note: string) {
      const n = index++
      const code = prefix + '-' + String(n + 1).padStart(3, '0')
      const entry: Entry = {
        id: 'example-' + code,
        code,
        kind,
        name: names[Math.floor(n / 8)] + ' ' + String((n % 8) + 1).padStart(2, '0'),
        responsible: staff[n % staff.length]!,
        note,
        rack,
        slot,
        archived: false,
      }
      db = saveEntry(db, entry, now - (36 - n) * 24 * hour)
      return entry
    }
    const archived: Entry[] = []
    for (const slot of animal ? ['A1', 'A2', 'A3'] : ['A1', 'A2', 'A3', 'A4']) {
      const item = create(first.id, slot, '原项目已结束，历史位置见变更记录。')
      db = saveEntry(db, { ...item, archived: true }, now - (37 - index) * 24 * hour + 12 * hour)
      archived.push(item)
    }
    const positions = group.flatMap((rack) => {
      const free: Record<string, string[]> = {
        a1: ['A3', 'A6', 'B1', 'B5', 'C2', 'C4'],
        c1: ['A2', 'A5', 'B3', 'B5', 'C1', 'C4', 'C6', 'D2', 'D5'],
      }
      const used =
        rack.id === 'a3'
          ? []
          : rack.id === 'c2'
            ? ['A2', 'C4']
            : slots(rack).filter((slot) => !free[rack.id]?.includes(slot))
      return used.map((slot) => ({ rack: rack.id, slot }))
    })
    for (const [i, pos] of positions.entries()) {
      const note = ['已核对编号和位置。', '由共享组代管，负责人已确认。', '已补齐项目交接记录。', ''][i % 4]!
      if (i === 0) {
        const item = create(first.id, animal ? 'B5' : 'C4', '位置已调整，原架位已释放。')
        db = saveEntry(db, { ...item, ...pos }, now - 4 * hour)
      } else if (i === 1) {
        const item = create(pos.rack, pos.slot, '')
        db = saveEntry(db, { ...item, note: '交接已完成，更新负责人。', responsible: '顾言' }, now - 2 * hour)
      } else create(pos.rack, pos.slot, note)
    }
    const waiting = create('', '', '原档案重新启用，等待分配位置。')
    db = saveEntry(db, { ...waiting, archived: true }, now - 25 * hour)
    db = saveEntry(db, waiting, now - 5 * hour)
    create('', '', '已登记，待确认所属区域。')
    create('', '', '待分配架位。')
    const recent = archived[0]!
    db = saveEntry(
      db,
      { ...recent, archived: false, rack: '', slot: '', note: '补录交接信息。' },
      now - 8 * hour,
    )
    db = saveEntry(
      db,
      { ...recent, archived: true, rack: '', slot: '', note: '交接记录已补齐，归档完成。' },
      now - 3 * hour,
    )
  }
  db.records.sort((a, b) => b.history[0]!.time - a.history[0]!.time)
  return db
}
