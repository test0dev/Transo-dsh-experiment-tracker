import type { Body, Drawing } from '../../data/protocol/model.ts'
import type { Design } from '../design/model.ts'

type Reference = NonNullable<Body['designRef']>

export function referenceDesign(designId: string, designs: Design[], previous?: Reference): Reference {
  const design = designs.find((d) => d.id === designId)
  const revision = previous?.designId === designId ? previous.revision + 1 : 1
  return design ? { designId, revision, snapshot: structuredClone(design) } : { designId, revision }
}

export function resolveDesigns(body: Body, designs: Design[], zh: boolean) {
  const ref = body.designRef
  if (!ref) {
    if (body.designs.length) return { figures: body.designs, status: 'embedded' as const }
    return { figures: [], status: 'default' as const }
  }
  const latest = designs.find((d) => d.id === ref.designId)
  const snapshot = ref.snapshot ?? latest
  const status = !latest
    ? 'missing'
    : ref.snapshot && ref.snapshot.updated !== latest.updated
      ? 'changed'
      : 'linked'
  const figures: Drawing[] = snapshot
    ? [
        {
          id: ref.designId,
          label: snapshot.name,
          rev: ref.revision,
          source: zh ? '设计库' : 'Design library',
          // Numbers identify the current record in the UI; the saved layout stays immutable.
          model: latest && latest.code !== snapshot.code ? { ...snapshot, code: latest.code } : snapshot,
        },
      ]
    : []
  return { figures, status }
}
