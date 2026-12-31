import { nextCode } from './designCode.ts'
import { colors, sizes, newGel } from './designValidation.ts'
import { localOwner } from './identity.ts'
import type { Kind, GelFamily, Design } from './design.ts'

export const defaults = { plate: 4, gel: 2, flow: 1, doc: 0 }
export function make(
  kind: Kind,
  name: string,
  zh: boolean,
  size: number,
  family: GelFamily = 'protein',
): Design {
  const [rows, cols] = sizes[kind][size]!
  const prefix = kind === 'plate' ? (zh ? '条件 ' : 'Condition ') : zh ? '分组 ' : 'Group '
  const labels = colors
    .slice(0, kind === 'plate' ? 4 : 3)
    .map((color, i) => ({ color, name: prefix + String.fromCharCode(65 + i) }))
  const marks = Array<number>(rows * cols).fill(0)
  const names = (n: number, prefix: string) =>
    Array.from({ length: n }, (_, i) => prefix + String(i + 1).padStart(2, '0'))
  if (kind === 'gel')
    labels.forEach((label, i) => {
      const prefix = family === 'protein' ? (zh ? '蛋白 ' : 'Protein ') : zh ? '片段 ' : 'Fragment '
      label.name = prefix + String.fromCharCode(65 + i)
    })
  return {
    ...(kind === 'gel' ? { gel: newGel(family) } : {}),
    ownerId: localOwner.id,
    id: crypto.randomUUID(),
    code: nextCode(kind, []),
    kind,
    name,
    rows,
    cols,
    labels,
    marks,
    updated: Date.now(),
    pinned: false,
    rowNames: names(rows, 'S'),
    colNames: names(cols, kind === 'gel' ? 'L' : 'C'),
    notes: '',
  }
}
