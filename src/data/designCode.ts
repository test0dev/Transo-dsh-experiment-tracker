import type { Design, Kind } from './design.ts'

const prefixes: Record<Kind, string> = { plate: 'PL', gel: 'GE', flow: 'FL', doc: 'DOC' }

export function normalizeCode(value: string) {
  return value.trim().replace(/[a-z]/g, (letter) => letter.toUpperCase())
}

export const validCode = (code: string) => /^[A-Z]{1,3}[0-9]{4}$/.test(code)

export function codeError(code: string, items: { id: string; code?: string }[], exceptId?: string) {
  if (!validCode(code)) return 'format'
  if (items.some((item) => item.id !== exceptId && item.code === code)) return 'duplicate'
  return null
}

export function designTitle(d: Pick<Design, 'name' | 'code'>) {
  return d.code ? d.name + ' · ' + d.code : d.name
}

// Keep the allocation independent of UUIDs. Continue with a new prefix after 9999.
function codeAllocator(used: Set<string>) {
  const cursors = new Map<string, number>()
  return (base: string) => {
    for (let group = 0; group <= 26 * 26 * 26; group++) {
      const n = group - 1
      const prefix =
        group === 0
          ? base
          : String.fromCharCode(65 + Math.floor(n / 676), 65 + (Math.floor(n / 26) % 26), 65 + (n % 26))
      for (let i = cursors.get(prefix) ?? 1; i <= 9999; i++) {
        const code = prefix + String(i).padStart(4, '0')
        if (used.has(code)) continue
        cursors.set(prefix, i + 1)
        used.add(code)
        return code
      }
    }
    throw new Error('No design codes available')
  }
}

export function nextCode(kind: Kind, items: {code: string}[], avoid = '') {
  return codeAllocator(new Set([avoid, ...items.map((item) => item.code)]))(prefixes[kind])
}

// Reserve valid codes first so a legacy row cannot take a later record's code.
export function numberDesigns(items: Design[], reserved: Iterable<string> = []) {
  const used = new Set(reserved)
  const pending: Design[] = []
  for (const item of items) {
    const code = typeof item.code === 'string' ? normalizeCode(item.code) : ''
    if (validCode(code) && !used.has(code)) {
      item.code = code
      used.add(code)
    } else pending.push(item)
  }
  const allocate = codeAllocator(used)
  for (const item of pending) item.code = allocate(prefixes[item.kind])
  return items
}

export function protocolCodeAllocator(codes: Iterable<string>) {
  const allocate = codeAllocator(new Set(codes))
  return () => allocate('PR')
}
