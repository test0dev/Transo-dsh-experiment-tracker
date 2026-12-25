export type LabErrorCode = 'invalid' | 'not_found' | 'conflict' | 'state' | 'locked' | 'io'

export class LabError extends Error {
  readonly code: LabErrorCode

  constructor(code: LabErrorCode, message: string) {
    super(message)
    this.name = 'LabError'
    this.code = code
  }
}

export function invalid(message: string): never {
  throw new LabError('invalid', message)
}

export function notFound(entity: string, id: string): never {
  throw new LabError('not_found', `${entity} not found: ${id}`)
}

export function badState(message: string): never {
  throw new LabError('state', message)
}

export function conflict(message: string): never {
  throw new LabError('conflict', message)
}

export class Params {
  readonly raw: Readonly<Record<string, unknown>>

  constructor(raw: Record<string, unknown> = {}) {
    this.raw = raw
  }

  has(key: string): boolean {
    const v = this.raw[key]
    return v !== undefined && v !== null && v !== ''
  }

  str(key: string): string | undefined {
    const v = this.raw[key]
    if (v === undefined || v === null || v === '') return undefined
    if (typeof v === 'string') return v.trim()
    if (typeof v === 'number' || typeof v === 'boolean') return String(v)
    return invalid(`parameter "${key}" must be a string`)
  }

  req(key: string): string {
    const v = this.str(key)
    if (v === undefined) return invalid(`missing required parameter "${key}"`)
    return v
  }

  num(key: string): number | undefined {
    const v = this.raw[key]
    if (v === undefined || v === null || v === '') return undefined
    const n = typeof v === 'number' ? v : Number(v)
    if (!Number.isFinite(n)) return invalid(`parameter "${key}" must be a number`)
    return n
  }

  reqNum(key: string): number {
    const v = this.num(key)
    if (v === undefined) return invalid(`missing required parameter "${key}"`)
    return v
  }

  bool(key: string): boolean {
    const v = this.raw[key]
    if (typeof v === 'boolean') return v
    if (typeof v === 'string') return ['true', '1', 'yes', 'y'].includes(v.toLowerCase())
    return false
  }

  list(key: string): string[] {
    const v = this.raw[key]
    if (v === undefined || v === null || v === '') return []
    if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean)
    return String(v)
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
  }

  obj(key: string): Record<string, unknown> {
    const v = this.raw[key]
    if (v === undefined || v === null || v === '') return {}
    if (typeof v === 'string') {
      try {
        const parsed: unknown = JSON.parse(v)
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed))
          return parsed as Record<string, unknown>
      } catch {
        return invalid(`parameter "${key}" must be a JSON object`)
      }
      return invalid(`parameter "${key}" must be a JSON object`)
    }
    if (typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
    return invalid(`parameter "${key}" must be an object`)
  }

  oneOf<T extends string>(key: string, allowed: readonly T[]): T | undefined {
    const v = this.str(key)
    if (v === undefined) return undefined
    if (!(allowed as readonly string[]).includes(v))
      return invalid(`parameter "${key}" must be one of: ${allowed.join(', ')}`)
    return v as T
  }

  reqDate(key: string): string {
    const v = this.isoDate(key)
    if (v === undefined) return invalid(`missing required parameter "${key}"`)
    return v
  }

  isoDate(key: string): string | undefined {
    const v = this.str(key)
    if (v === undefined) return undefined
    const t = Date.parse(v)
    if (Number.isNaN(t)) return invalid(`parameter "${key}" must be an ISO date or datetime`)
    return v
  }
}
