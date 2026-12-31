import type { Experiment, Project } from './projects.ts'
import { legacyListKeys, legacyProjectKeys, cleanLegacyRow } from './legacyExamples.ts'
import { demoKey, modeKey, exampleKey, designKey, isLegacyKey, timerKey, projectPrefix } from './keys.ts'

const endpoint = '/api/transo-experiment-tracker/data'
type Rows = Record<string, string>
export let designRoot = ''
type Reserved = { projects: string[]; designs: {id: string; code: string}[] }
export let reservedCodes: Reserved = { projects: [], designs: [] }
type Snapshot = { reserved?: Reserved; designRoot?: string; rows: Rows; version: string; skipped?: string[]; imported?: string[] }
let version = ''
let cache: Map<string, string> | undefined
let blocked = new Set<string>()
let queue = Promise.resolve()

async function request<T>(body?: { op: string; [key: string]: unknown }): Promise<T> {
  const response = await fetch(
    endpoint,
    body
      ? {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }
      : { cache: 'no-store' },
  )
  // Older hosts return HTTP 400 with an empty object for an unknown operation.
  if ((body?.op === 'createProject' || body?.op === 'deleteExperiment') && response.status === 400) {
    const error = await response.json().catch(() => null)
    if (error && typeof error === 'object' && !Array.isArray(error) && !Object.keys(error).length)
      throw Error('outdated-host')
  }
  if (response.status === 422) throw Error((await response.json()).error)
  if (response.status === 503) throw Error('workspace')
  if (response.status === 409) throw Error('conflict')
  if (!response.ok) throw Error('storage')
  return response.json()
}

export const initialized = () => cache !== undefined

export function readRaw(key: string) {
  if (blocked.has(key)) throw Error('migration')
  return cache ? (cache.get(key) ?? null) : localStorage.getItem(key)
}
export function records() {
  if (!cache) throw Error('storage')
  return cache
}

function install(snapshot: Snapshot) {
  if (snapshot.reserved) reservedCodes = snapshot.reserved
  if (snapshot.designRoot) designRoot = snapshot.designRoot.replaceAll('\\', '/')
  cache = new Map(Object.entries(snapshot.rows))
  version = snapshot.version
}

// A failed import never clears V1. Already committed keys take precedence on retry.
export async function initialize(storage: Storage) {
  let snapshot = await request<Snapshot>({ op: 'snapshot' })
  for (const key of [demoKey, modeKey, exampleKey]) {
    if (storage.getItem(key) !== null) storage.removeItem(key)
  }
  for (const key of [...legacyListKeys, ...legacyProjectKeys]) {
    const raw = storage.getItem(key)
    if (raw === null) continue
    const clean = cleanLegacyRow(key, raw)
    if (clean === null) storage.removeItem(key)
    else if (clean !== raw) storage.setItem(key, clean)
  }
  const rows: Rows = {}
  const imported = new Set(snapshot.imported)
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (key && isLegacyKey(key) && !imported.has(key)) {
      const raw = storage.getItem(key)
      if (raw !== null) rows[key] = raw
    }
  }
  if (Object.keys(rows).length) snapshot = await request<Snapshot>({ op: 'import', rows })
  blocked = new Set(snapshot.skipped)
  install(snapshot)
  return [...blocked]
}

// Order rapid edits (e.g. drawing) without blocking unrelated React updates.
export function persist(rows: Rows, expected?: string | null) {
  const task = queue.then(async () => {
    if (Object.keys(rows).some((k) => blocked.has(k))) throw Error('migration')
    if (designKey in rows && expected === undefined) expected = readRaw(designKey)
    const { saved, reserved } = await request<{ saved: Rows; reserved?: Reserved }>({ op: 'save', rows, expected })
    if (reserved) reservedCodes = reserved
    for (const [key, raw] of Object.entries(saved)) records().set(key, raw)
  })
  queue = task.catch(() => {})
  return task
}

export async function projectDirectory(project: string, signal: AbortSignal) {
  const {root, entries} = await request<{root: string; entries: (import('./local.ts').Entry & {text?: string})[]}>({op:'directory',project})
  signal.throwIfAborted()
  return {root, entries: entries.map(({text,...entry}) => text === undefined ? {...entry, projectId:project} :
    {...entry, file:new File([text],entry.path.split('/').at(-1)!,{lastModified:entry.modified})})}
}

export async function projectFile(project: string, path: string, signal: AbortSignal) {
  const response = await fetch(endpoint, {method:'POST', signal, headers:{'content-type':'application/json'},
    body:JSON.stringify({op:'file',project,path})})
  if (!response.ok) throw Error('storage')
  return response.blob()
}

export async function createProject(project: Project) {
  const saved = await request<Project>({ op: 'createProject', project })
  records().set(projectPrefix() + saved.id, JSON.stringify(saved))
  return saved
}

export type DeletionResult = { count: number; skipped: number; files: string[]; folders: string[] }

export async function deleteExperiment(
  experiment: Experiment,
  confirmation: string,
  removeOutputs: boolean,
  designs: string[] = [],
) {
  const task = queue.then(async () => {
    const snapshot = await request<Snapshot & { result: DeletionResult }>({
      op: 'deleteExperiment',
      deletion: {
        id: experiment.id,
        expected: JSON.stringify(experiment),
        confirmation,
        removeOutputs,
        designs,
      },
    })
    install(snapshot)
    return snapshot.result
  })
  queue = task.then(
    () => {},
    () => {},
  )
  return task
}

export async function refreshTimers() {
  const { raw } = await request<{ raw: string | null }>({ op: 'timers' })
  if (raw === null) records().delete(timerKey)
  else records().set(timerKey, raw)
}

export async function refreshAfterTool() {
  await queue
  const snapshot = await request<Snapshot | Pick<Snapshot, 'version'>>({
    op: 'snapshot',
    knownVersion: version,
  })
  if (!('rows' in snapshot)) return false
  if (snapshot.version === version) return false
  install(snapshot)
  return true
}

export type SearchHit = { entity: string; id: string; title: string; code: string; materialId?: string }
export function searchLocal(query: string, target?: import('./resourceLink.ts').LabLink) {
  return request<SearchHit[]>({ op: 'search', query, entity: target?.entity, id: target?.id })
}
