import { check } from './mapping.mjs'

export type Group = { id: string; name: string; color: string }
export type Item = {
  id: string
  kind: 0 | 1 | 2
  parent: string
  code: string
  name: string
  group: string
  note: string
}
export type SampleMap = { name: string; groups: Group[]; nodes: Item[] }
export function checkMap(data: unknown): SampleMap {
  return check(data) as SampleMap
}
export function asMapping(d: SampleMap) {
  return JSON.stringify({ kind: 'sampleMapping', schemaVersion: 1, design: d }, null, 2)
}
