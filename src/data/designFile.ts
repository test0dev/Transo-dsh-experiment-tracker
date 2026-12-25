import { parseDesigns } from './designValidation.ts'
import type { Design } from './design.ts'
import { localOwner } from './identity.ts'

export const designExtensions = ['plate', 'gel', 'flow'] as const
export const isDesignFile = (path: string) =>
  designExtensions.some((ext) => path.toLowerCase().endsWith('.' + ext))

export function encodeDesign(design: Design) {
  const { id, name, kind, updated, created, pinned, ownerId, participantIds, file, ...data } = design
  return (
    JSON.stringify(
      {
        version: 1,
        kind,
        id,
        name,
        createdAt: new Date(created ?? updated).toISOString(),
        updatedAt: new Date(updated).toISOString(),
        data,
      },
      null,
      2,
    ) + '\n'
  )
}

export function readDesign(raw: string, path: string): Design {
  const input = JSON.parse(raw)
  if (!isDesignFile(path) || input.kind !== path.split('.').pop()?.toLowerCase()) throw Error('format')
  // Also accept the original flat JSON export if the user changed its extension.
  const legacy = input.schemaVersion === 1 && input.version === undefined
  if (!legacy && input.version !== 1) throw Error('version')
  const { schemaVersion, ...flat } = input
  const data = legacy ? flat : input.data
  const updated = legacy ? input.updated : Date.parse(input.updatedAt)
  const created = legacy ? updated : Date.parse(input.createdAt)
  if (
    !Number.isFinite(updated) ||
    !Number.isFinite(created) ||
    typeof input.id !== 'string' ||
    !input.id.trim() ||
    !data ||
    !Array.isArray(data.labels) ||
    !data.labels.length ||
    data.rows * data.cols > 100000
  )
    throw Error('format')
  const d = parseDesigns(
    JSON.stringify([
      {
        ...data,
        id: input.id,
        name: input.name,
        kind: input.kind,
        updated,
        created,
        ownerId: localOwner.id,
        pinned: false,
      },
    ]),
  )[0]!
  if (
    d.labels.some((l) =>
      [l.concentration, l.note, l.numeratorUnit, l.denominatorUnit, l.stockUnit].some(
        (v) => v !== undefined && typeof v !== 'string',
      ),
    ) ||
    (d.plate &&
      [d.plate.code, d.plate.date, d.plate.owner].some((v) => v !== undefined && typeof v !== 'string'))
  )
    throw Error('format')
  delete d.file
  delete d.participantIds
  return d
}
