import type { Ctx } from './context.ts'
import type { Equipment } from './equipment.ts'
import type { Batch, Material } from './materials.ts'
import type { Sample } from './samples.ts'

export type EntityKind = 'sample' | 'material' | 'batch' | 'equipment'

export interface SearchHit {
  entity: EntityKind
  id: string
  title: string
  subtitle: string
  score: number
}

interface Candidate {
  entity: EntityKind
  id: string
  exact: string[]
  fuzzy: unknown[]
  title: string
  subtitle: string
}

async function candidates(ctx: Ctx, kinds: readonly EntityKind[] | undefined): Promise<Candidate[]> {
  const want = (k: EntityKind): boolean => kinds === undefined || kinds.includes(k)
  const out: Candidate[] = []
  if (want('sample')) {
    for (const s of await ctx.store.list<Sample>('samples')) {
      out.push({
        entity: 'sample',
        id: s.id,
        exact: [s.id, s.barcode],
        fuzzy: [s.name, s.tags, s.fields, s.locationPath, s.holder, s.projectId],
        title: s.name,
        subtitle: `${s.status} ${s.locationPath ?? s.holder ?? ''}`.trim(),
      })
    }
  }
  if (want('material')) {
    for (const m of await ctx.store.list<Material>('materials')) {
      out.push({
        entity: 'material',
        id: m.id,
        exact: [m.id, m.code],
        fuzzy: [m.name, m.category, m.supplier, m.locationText, m.fields],
        title: m.name,
        subtitle: m.code,
      })
    }
  }
  if (want('batch')) {
    for (const b of await ctx.store.list<Batch>('batches')) {
      out.push({
        entity: 'batch',
        id: b.id,
        exact: [b.id, b.barcode, b.lotNo],
        fuzzy: [b.supplier, b.locationText, b.fields],
        title: `${b.lotNo}`,
        subtitle: `${b.materialId} ${b.status}`,
      })
    }
  }
  if (want('equipment')) {
    for (const e of await ctx.store.list<Equipment>('equipment')) {
      out.push({
        entity: 'equipment',
        id: e.id,
        exact: [e.id, e.barcode, ...(e.serial === undefined ? [] : [e.serial])],
        fuzzy: [e.name, e.model, e.category, e.owner, e.locationText, e.fields],
        title: e.name,
        subtitle: e.status,
      })
    }
  }
  return out
}

function haystack(values: readonly unknown[]): string {
  return values
    .map((v) => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)))
    .join(' ')
    .toLowerCase()
}

export async function search(
  ctx: Ctx,
  q: string,
  kinds?: readonly EntityKind[],
  limit = 50,
): Promise<SearchHit[]> {
  const needle = q.trim().toLowerCase()
  if (needle === '') return []
  const hits: SearchHit[] = []
  for (const c of await candidates(ctx, kinds)) {
    let score = 0
    if (c.exact.some((e) => e.toLowerCase() === needle)) score = 100
    else if (c.exact.some((e) => e.toLowerCase().includes(needle))) score = 60
    else if (c.title.toLowerCase().includes(needle)) score = 50
    else if (haystack(c.fuzzy).includes(needle)) score = 20
    if (score > 0) hits.push({ entity: c.entity, id: c.id, title: c.title, subtitle: c.subtitle, score })
  }
  return hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit)
}

export async function scan(
  ctx: Ctx,
  code: string,
): Promise<{ entity: EntityKind; id: string; record: unknown } | undefined> {
  const needle = code.trim()
  for (const c of await candidates(ctx, undefined)) {
    if (c.exact.includes(needle)) {
      const coll = {
        sample: 'samples',
        material: 'materials',
        batch: 'batches',
        equipment: 'equipment',
      } as const
      return { entity: c.entity, id: c.id, record: await ctx.store.get(coll[c.entity], c.id) }
    }
  }
  return undefined
}
