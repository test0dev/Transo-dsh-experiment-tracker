import { protocolCodeAllocator } from '../data/designCode.ts'
import { safeBody } from '../data/protocol/validate.ts'
import { managedPath, outputs, syncDocuments, syncProjectDocument } from './experimentFiles.js'
import { designSnapshot, writeDesigns, reservedDesignCodes, inspectDesigns } from './designFiles.js'
import { projectCode, nextExperimentCode, protocolCodes } from './trackerCodes.js'
import { isDeepStrictEqual } from 'node:util'
import { isClosed, sopLocked } from '../data/projects.ts'
import * as keys from '../data/keys.ts'
import { localOwner } from '../data/identity.ts'
import { restoreProjects } from '../data/projectStore.ts'
import { validRange, parseTodos, parseAppointments, isTimer } from '../data/planning.ts'
import { parseDesigns, parseTemplates } from '../data/designValidation.ts'
import { parseRegistry } from '../data/care.ts'

const strings = (a) => Array.isArray(a) && a.every((s) => typeof s === 'string')
const entries = (a) =>
  Array.isArray(a) &&
  a.every(
    (e) =>
      Number.isFinite(e.time) &&
      typeof e.text === 'string' &&
      (!e.pictures ||
        (Array.isArray(e.pictures) &&
          e.pictures.every(
            (p) =>
              typeof p.name === 'string' &&
              /^\/api\/transo-experiment-tracker\/images\?id=[\da-f-]{36}\.(png|jpeg|webp|gif)$/.test(p.src),
          ))),
  )

export function decode(key, raw) {
  if (typeof raw !== 'string') throw Error('invalid')
  if (key === keys.careKey) return parseRegistry(raw)
  if (key === keys.calendarKey) return parseAppointments(raw)
  if (key === keys.todoKey) return parseTodos(raw)
  if (key === keys.templateKey) return parseTemplates(raw)
  if (key === keys.designKey) return parseDesigns(raw)
  const value = JSON.parse(raw)
  if (key === keys.timerKey && Array.isArray(value) && value.every(isTimer)) return value
  if (key.startsWith(keys.projectPrefix()) && key.length > keys.projectPrefix().length) {
    // Examples only persist the assigned person, never their rolling timeline.
    if (
      value &&
      !Array.isArray(value) &&
      typeof value === 'object' &&
      Object.keys(value).every((k) => k === 'responsible' && typeof value[k] === 'string')
    )
      return value
    return restoreProjects(new Map([[key, raw]]), [])[0]
  }
  if (
    key.startsWith(keys.experimentPrefix) &&
    key === keys.experimentPrefix + value.id &&
    value.ownerId === localOwner.id &&
    value.id &&
    value.project &&
    strings([
      value.id,
      value.project,
      value.name,
      value.goal,
      value.deliverable,
      value.start,
      value.end,
      value.plan,
      value.summary,
      value.report,
    ]) &&
    [0, 1, 2, 3, 4].includes(value.status) &&
    Number.isFinite(value.updated) &&
    Number.isFinite(value.progress) &&
    value.progress >= 0 &&
    value.progress <= 100 &&
    strings(value.phases) &&
    strings(value.files) &&
    (!value.sop ||
      (typeof value.sop.id === 'string' &&
        Number.isSafeInteger(value.sop.revision) &&
        value.sop.revision > 0 &&
        safeBody(value.sop.body))) &&
    entries(value.logs) &&
    entries(value.events) &&
    Array.isArray(value.materials) &&
    value.materials.every(
      (m) =>
        strings([m.name, m.code, m.locationText, m.unit]) &&
        Array.isArray(m.allocations) &&
        m.allocations.length <= value.phases.length &&
        m.allocations.every((a) => a === null || (Number.isFinite(a.qty) && typeof a.ready === 'boolean')),
    )
  )
    return value
  return null
}

// Keep V1 list boundaries. Projects and experiments are individually addressable.
export function repository(open, registry) {
  const rawRead = (key) => open().prepare('SELECT body FROM tracker_data WHERE key=?').get(key)?.body ?? null
  let failed = false
  function read(key) {
    const raw = rawRead(key)
    if (key !== keys.designKey) return raw
    failed = false
    if (raw?.trimStart().startsWith('[')) {
      try {
        write({ [key]: raw })
      } catch {
        failed = true
        return raw
      }
    }
    return designSnapshot(open(), registry?.())
  }
  const snapshot = (designs = read(keys.designKey)) => {
    const result = Object.fromEntries(
      open()
        .prepare('SELECT key,body FROM tracker_data')
        .all()
        .map((r) => [r.key, r.body]),
    )
    if (designs !== null) result[keys.designKey] = designs
    return result
  }
  const imported = () =>
    open()
      .prepare('SELECT key FROM tracker_imports')
      .all()
      .map((r) => r.key)
  function write(rows, importing = false, expected, examples = false) {
    const db = open()
    const undo = [],
      cleanup = []
    const links = new Map()
    function checkAdded(projectId, files, previous = []) {
      if (importing || examples) return
      for (const path of files) {
        if (!managedPath(path) || previous.includes(path)) continue
        if (!links.has(projectId)) links.set(projectId, new Set())
        links.get(projectId).add(path)
      }
    }
    const skipped = []
    const saved = {}
    const insert = db.prepare(
      'INSERT INTO tracker_data VALUES(?,?) ON CONFLICT(key) DO UPDATE SET body=excluded.body',
    )
    const get = db.prepare('SELECT body FROM tracker_data WHERE key=?')
    const done = db.prepare('SELECT 1 FROM tracker_imports WHERE key=?')
    const mark = db.prepare('INSERT OR IGNORE INTO tracker_imports VALUES(?)')
    db.exec('BEGIN IMMEDIATE')
    try {
      for (const [key, raw] of Object.entries(rows)) {
        if (importing && (!keys.isLegacyKey(key) || done.get(key))) continue
        if (key !== keys.designKey && expected !== undefined && (get.get(key)?.body ?? null) !== expected)
          throw Error('conflict')
        const prior = importing && get.get(key)
        if (prior && key !== keys.todoKey) {
          mark.run(key)
          continue
        }
        let body, data, documents
        try {
          data = decode(key, raw)
          if (!data) throw Error()
          if (key.startsWith(keys.projectPrefix()) && data.id) {
            const existing = JSON.parse(get.get(key)?.body ?? 'null')
            data.code = existing?.code ?? projectCode(db, data.code)
            checkAdded(data.id, data.history.flatMap((h) => h.files), existing?.history?.flatMap((h) => h.files))
          }
          if (key.startsWith(keys.experimentPrefix)) {
            const project = JSON.parse(get.get(keys.projectPrefix() + data.project)?.body ?? 'null')
            if (!project?.id) throw Error()
            const existing = JSON.parse(get.get(key)?.body ?? 'null')
            if (!existing && db.prepare("SELECT 1 FROM retired_codes WHERE kind='experiment' AND id=?").get(data.id))
              throw Error('conflict')
            if (existing && existing.project !== data.project) throw Error()
            if (existing && sopLocked(existing) && !isDeepStrictEqual(existing.sop ?? null, data.sop ?? null))
              throw Error('conflict')
            if (!existing && (isClosed(project.history.at(-1).stage) || !data.name.trim())) throw Error()
            if (!existing || existing.start !== data.start || existing.end !== data.end) {
              if (!validRange({ start: data.start, end: data.end, allDay: false })) throw Error('schedule')
            }
            if (examples && data.sop) {
              const { id, revision, body } = data.sop
              if (!db.prepare('SELECT 1 FROM templates WHERE id=?').get(id)) {
                const codes = protocolCodes(db)
                if (!body.code || codes.includes(body.code)) body.code = protocolCodeAllocator(codes)()
                db.prepare('INSERT INTO templates(id,revision,body,updated) VALUES(?,?,?,?)').run(
                  id,
                  revision,
                  JSON.stringify(body),
                  data.updated,
                )
              }
            }
            const code = existing?.code ?? nextExperimentCode(db, project.code)
            if (examples && data.code !== code) throw Error('conflict')
            data.code = code
            if (!importing && project.workspaceId) documents = { project, existing }
            if (!importing && !examples && data.status === 3) data.progress = 100
            checkAdded(project.id, data.files, existing?.files)
          }
          // Tools may create a todo before the first browser session migrates V1.
          if (prior) {
            const existing = JSON.parse(prior.body)
            const ids = new Set(existing.map((t) => t.id))
            data = [...existing, ...data.filter((t) => !ids.has(t.id))]
          }
          body = JSON.stringify(data)
        } catch (error) {
          if (
            !importing &&
            ['duplicate-code', 'sequence-full', 'schedule', 'conflict'].includes(error.message)
          )
            throw error
          if (!importing) throw Error('invalid')
          skipped.push(key)
          continue
        }
        if (key.startsWith(keys.projectPrefix()) && !importing) {
          const previous = JSON.parse(get.get(key)?.body ?? 'null')
          if (previous?.id && !data.id) throw Error('conflict')
          if (
            previous?.workspaceId &&
            (previous.workspaceId !== data.workspaceId || previous.path !== data.path)
          )
            throw Error('conflict')
          if (data.workspaceId && !previous) {
            const bound = db.prepare(`
              SELECT 1 FROM tracker_data WHERE instr(key, ?) = 1 AND json_valid(body)
                AND (json_extract(body, '$.workspaceId') = ? OR json_extract(body, '$.path') = ?)
            `)
            if (bound.get(keys.projectPrefix(), data.workspaceId, data.path)) throw Error('conflict')
          }
          if (data.workspaceId) syncProjectDocument(data, registry?.(), previous, undo, cleanup)
        }
        if (documents) syncDocuments(documents.project, registry?.(), data, documents.existing, undo, cleanup)
        if (key === keys.designKey)
          body = writeDesigns(db, registry?.(), data, undo, cleanup, expected, examples)
        else insert.run(key, body)
        if (importing) mark.run(key)
        saved[key] = body
      }
      // Validate after all rows, while the batch and any staged files can still roll back.
      for (const [id, paths] of links) {
        const project = JSON.parse(get.get(keys.projectPrefix() + id).body)
        const workspaces = registry?.()
        const available = new Set(outputs(db, project, workspaces, false).map((file) => file.path))
        if ([...paths].some((path) => path.includes('designs/'))) {
          for (const d of inspectDesigns(db, workspaces).items)
            if (d.file.projectId === id) available.add(d.file.path)
        }
        for (const path of paths)
          if (!available.has(path)) throw Error('Unknown output in this project: ' + path)
      }
      db.exec('COMMIT')
      return { saved, skipped }
    } catch (err) {
      db.exec('ROLLBACK')
      // Never clean up a backup that failed to restore.
      cleanup.length = 0
      for (const restore of undo.reverse()) restore()
      throw err
    } finally {
      for (const remove of cleanup)
        try {
          remove()
        } catch {
          /* Temporary file was already moved. */
        }
    }
  }
  return { reservedDesigns: () => reservedDesignCodes(open()), read, snapshot, imported, write, migrationFailed: () => failed }
}
