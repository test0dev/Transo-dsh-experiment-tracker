import type { LabStore } from './store.ts'

export interface Ctx {
  store: LabStore
  operator: string
}

export interface Page<T> {
  items: T[]
  total: number
}

export function page<T>(rows: T[], limit: number | undefined, offset: number | undefined): Page<T> {
  const start = offset ?? 0
  return { items: rows.slice(start, start + (limit ?? 500)), total: rows.length }
}

export function matchText(q: string | undefined, ...values: unknown[]): boolean {
  if (q === undefined || q === '') return true
  const needle = q.toLowerCase()
  return values.some((v) => {
    if (v === undefined || v === null) return false
    const text = typeof v === 'object' ? JSON.stringify(v) : String(v)
    return text.toLowerCase().includes(needle)
  })
}

export function sortByUpdated<T extends { updatedAt: string; id: string }>(rows: T[]): T[] {
  return rows.sort((a, b) =>
    a.updatedAt === b.updatedAt ? b.id.localeCompare(a.id) : b.updatedAt.localeCompare(a.updatedAt),
  )
}
