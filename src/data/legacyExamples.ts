import { designKey, projectPrefix, timerKey, todoKey } from './keys.ts'

// Known records from the old bundled and desktop examples. Never infer origin from a user's title or path.
export const legacyProject = '4736c8be-3e4a-4193-b73a-34f73dd0443b'
export const legacyExperiments = [
  '1fda13b3-4d5e-403b-847f-e0c30e6c38d5',
  '6b1c62b0-fdb7-483f-be6a-1b521f91060c',
  '9f5cb90d-9276-48ac-b951-6055a55bbe86',
  'd79de579-fe9b-43d9-8e9d-e813b144697e',
]
export const legacyProtocols = [
  'be2e269a-49ad-484a-914d-d0767d740d4b',
  'eb5d162f-420a-4c77-b175-55185fa50b50',
  '36a818be-b765-4610-a460-d4e7b8391f99',
  '9c35d3a0-903d-4e11-85de-f65e23fc6c0b',
]
// The original desktop examples used UUIDs. Display codes change on each V1 import.
export const plateProject = 'f1f13c02-0f61-44d9-9749-ce5ae4b33913'
const planningIds = new Map([
  [todoKey, new Set([
    '01336a0e-b8b2-4439-b4db-adce085795fe',
    '509870e6-37a4-4566-9711-d956c308837b',
    '7b247389-cc1c-486c-a469-945346596020',
  ])],
  [timerKey, new Set([
    '3e09f3c8-5cd7-436f-a785-71c547a94a12',
    '527b0ba7-9cc8-44b7-accf-26a352d3dcf7',
    '5f475c4c-d083-43bf-a307-31016fffa0af',
  ])],
])
const designs = new Set([
  '93738514-fb43-445b-9246-8c495614aaa2',
  '289ce41e-2f74-411f-88f5-586e358a93a8',
  '53a151ab-e563-498b-9232-7ebbff25092e',
  'ba1a9c99-d3a2-4cba-92cd-52dbeb87bbff',
  '49737495-0dc5-4831-8a8e-2e8db9ee9abf',
  '24ebdf29-ec4e-44e4-8e2e-bc2530bc8ac4',
  '0a23f125-85de-4788-877c-a2a9ac8b47d2',
  'builtin-plate', 'builtin-protein', 'builtin-nucleic', 'builtin-flow', 'builtin-doc',
  '5c350543-b9d3-401b-9a73-50a71d1c62be',
  '40a4fe38-000e-40eb-a0ac-31f1e065c92b',
])
export function legacyDesign(d: { id?: string; plate?: { code?: string; date?: string; owner?: string } }) {
  // The old plate button generated a random ID, but wrote a fixed set of metadata.
  return designs.has(d?.id ?? '') || (d?.plate?.code === 'DEMO-096' && d.plate.date === '2026-12-18'
    && (d.plate.owner === '示例组' || d.plate.owner === 'Demo team'))
}

export const assignmentKeys = ['P0', 'P1', 'P2', 'P3'].map(id => projectPrefix() + id)

export const legacyListKeys = [...assignmentKeys, designKey, ...planningIds.keys()]
export const legacyProjectKeys = [legacyProject, plateProject].map(id => projectPrefix() + id)

// Both browser storage and SQLite may contain V1 lists. Leave malformed rows to normal validation.
export function cleanLegacyRow(key: string, raw: string): string | null {
  try {
    if (legacyProjectKeys.includes(key)) return null
    const ids = planningIds.get(key)
    if (ids) {
      const list = JSON.parse(raw)
      if (Array.isArray(list)) {
        const kept = list.filter(item => !ids.has(item?.id))
        if (kept.length !== list.length) return JSON.stringify(kept)
      }
    }
    if (assignmentKeys.includes(key)) {
      const value = JSON.parse(raw)
      if (value && typeof value === 'object' && !Array.isArray(value) &&
          Object.keys(value).every(k => k === 'responsible')) return null
    }
    if (key === designKey) {
      const data = JSON.parse(raw)
      const list = Array.isArray(data) ? data : data?.files
      if (Array.isArray(list)) {
        const kept = list.filter(d => !legacyDesign(d))
        if (kept.length !== list.length) return JSON.stringify(Array.isArray(data) ? kept : { ...data, files: kept })
      }
    }
  } catch {
    return raw
  }
  return raw
}
