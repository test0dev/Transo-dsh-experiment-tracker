import { isDeepStrictEqual } from 'node:util'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { designKey, projectPrefix, experimentPrefix } from '../data/keys.ts'
import { readDesign, encodeDesign, isDesignFile } from '../data/designFile.ts'
import { numberDesigns } from '../data/designCode.ts'
import { parseDesigns } from '../data/designValidation.ts'

const maxBytes = 16 * 1024 * 1024
const conflict = () => {
  throw Error('conflict')
}
const key = (file) => JSON.stringify([file.projectId, file.experimentId])
const extension = (d) => (d.kind === 'doc' ? 'md' : d.kind)
const filename = (d) =>
  (d.name
    .normalize()
    .replace(/[\x00-\x1f\\/:*?"<>|]/g, '-')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 70) || 'Design') +
  '.' +
  extension(d)
function availablePath(dir, name, kind, original) {
  let target = join(dir, name)
  for (let n = 2; target !== original && existsSync(target); n++)
    target = join(dir, name.replace(/\.[^.]+$/, ' (' + n + ').' + kind))
  return target
}

// A standalone workspace delivery is not a library entry. Never accept a model-supplied path.
export function temporaryDesign(root, design) {
  const dir = join(root, 'tmp')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (!lstatSync(dir).isDirectory() || realpathSync(dir) !== dir)
    throw Error('工作区 tmp 目录不可用，请检查目录或符号链接。')
  const target = availablePath(dir, filename(design), design.kind)
  const text = encodeDesign(design)
  readDesign(text, target)
  writeFileSync(target, text, { flag: 'wx', mode: 0o600 })
  const saved = readDesign(readFileSync(target, 'utf8'), target)
  if (encodeDesign(saved) !== text) throw Error('临时文件回读失败，请核对工作区 tmp 目录。')
  return { scope: 'temporary', path: 'tmp/' + basename(target) }
}

const rawIndex = (db) =>
  JSON.parse(db.prepare('SELECT body FROM tracker_data WHERE key=?').get(designKey)?.body ?? 'null')

// Accept only locations derived from a bound workspace. Never use a client-supplied path for writes.
function folders(db, registry) {
  const result = new Map()
  function add(base, file, relative) {
    if (!base) return
    let dir = base
    for (const part of relative.split('/')) {
      dir = join(dir, part)
      if (existsSync(dir) && !lstatSync(dir).isDirectory()) return
    }
    result.set(key(file), { dir, file, relative })
  }
  add(realpathSync(dirname(db.location())), {}, 'designs')
  const projects = new Map(),
    codes = new Map()
  const rows = (prefix) => db.prepare('SELECT body FROM tracker_data WHERE key GLOB ?').all(prefix + '*')
  for (const row of rows(projectPrefix())) {
    try {
      const p = JSON.parse(row.body)
      const base = p.workspaceId && registry?.get(p.workspaceId)?.path
      if (!base || realpathSync(p.path) !== base) continue
      projects.set(p.id, base)
      codes.set(p.code, p.id)
      add(base, { projectId: p.id }, 'designs')
    } catch {
      /* Offline workspaces retain their index entries. */
    }
  }
  const experiments = db.prepare(`SELECT json_extract(body,'$.id') AS id, json_extract(body,'$.code') AS code,
    json_extract(body,'$.project') AS project FROM tracker_data WHERE key GLOB ? AND json_valid(body)`)
  for (const e of experiments.all(experimentPrefix + '*')) {
    if (/^[A-Z]{4}-\d{4}$/.test(e.code))
      add(
        projects.get(e.project),
        { projectId: e.project, experimentId: e.id },
        'experiments/' + e.code + '/designs',
      )
  }
  // Kept experiment assets remain discoverable even after the record is retired.
  for (const { id, code } of db.prepare("SELECT id,code FROM retired_codes WHERE kind='experiment'").all()) {
    const projectId = codes.get(code.slice(0, 4))
    if (projectId && /^[A-Z]{4}-\d{4}$/.test(code))
      add(projects.get(projectId), { projectId, experimentId: id }, 'experiments/' + code + '/designs')
  }
  return result
}

function entry(d) {
  const { id, file, pinned, ownerId, participantIds, notes, rows, cols, marks, rowNames, colNames, ...rest } =
    d
  return { id, code: d.code, file, pinned, ownerId, participantIds, ...(d.kind === 'doc' && { doc: rest }) }
}

// Discover Agent-created files, retaining identity across file renames.
export function inspectDesigns(db, registry) {
  const index = rawIndex(db)
  const legacy = Array.isArray(index)
  const previous = index?.files ?? []
  const retired = new Map(db.prepare("SELECT code,id FROM retired_codes WHERE kind='design'").all()
    .map((row) => [row.code, row.id]))
  const byId = new Map(previous.map((d) => [d.id, d]))
  const roots = folders(db, registry)
  const found = new Map(),
    issues = []
  for (const { dir, file, relative } of roots.values()) {
    if (!existsSync(dir)) continue
    let names
    try {
      names = readdirSync(dir)
    } catch {
      issues.push(relative)
      continue
    }
    for (const name of names) {
      if (name.startsWith('.')) continue
      const path = relative + '/' + name
      const doc =
        name.endsWith('.md') &&
        previous.find((d) => d.doc && key(d.file) === key(file) && d.file.path === path)
      if (!doc && !isDesignFile(name)) continue
      try {
        const full = join(dir, name)
        const stat = lstatSync(full)
        if (!stat.isFile() || stat.size > maxBytes) throw Error()
        const text = readFileSync(full, 'utf8')
        const d = doc
          ? { ...doc.doc, rows: 0, cols: 0, marks: [], rowNames: [], colNames: [], id: doc.id, notes: text }
          : readDesign(text, name)
        if (retired.has(d.code) && retired.get(d.code) !== d.id) throw Error('duplicate-code')
        const old = byId.get(d.id)
        if (found.has(d.id)) {
          found.set(d.id, null)
          throw Error()
        }
        found.set(d.id, {
          ...d,
          ownerId: old?.ownerId ?? d.ownerId,
          ...(old?.participantIds && { participantIds: old.participantIds }),
          pinned: old?.pinned ?? false,
          file: { ...file, path },
        })
      } catch {
        issues.push(path)
      }
    }
  }
  const missing = previous.filter((d) => !found.get(d.id))
  for (const d of missing) issues.push(d.file.path)
  const items = previous.map((d) => found.get(d.id)).filter(Boolean)
  for (const [id, d] of found) if (d && !byId.has(id)) items.push(d)
  return { roots, items, missing, issues, legacy, index }
}

function retireDesign(db, { id, code }) {
  if (code) db.prepare("INSERT OR IGNORE INTO retired_codes VALUES('design',?,?)").run(code, id)
}

// Missing files may belong to a temporarily disconnected workspace.
export function reservedDesignCodes(db) {
  const index = rawIndex(db)
  return [
    ...db.prepare("SELECT id,code FROM retired_codes WHERE kind='design'").all(),
    ...(index?.files ?? []).filter((d) => d.code).map(({ id, code }) => ({ id, code })),
  ]
}

export function forgetMovedDesigns(db, projectId, paths) {
  const index = rawIndex(db)
  if (!index?.files || !paths.length) return
  index.files = index.files.filter((d) => {
    if (d.file.projectId !== projectId || !paths.includes(d.file.path)) return true
    retireDesign(db, d)
    return false
  })
  db.prepare('UPDATE tracker_data SET body=? WHERE key=?').run(JSON.stringify(index), designKey)
}

function storeIndex(db, items, missing) {
  const files = [...items.map(entry), ...missing]
  const previous = rawIndex(db)?.files ?? []
  const codes = new Map(files.map((d) => [d.id, d.code]))
  for (const old of previous) if (old.code !== codes.get(old.id)) retireDesign(db, old)
  // Older experiment and outcome attachments store paths, while design references use IDs.
  const current = new Map(files.map((d) => [d.id, d.file]))
  const changes = new Map()
  for (const { id, file } of previous) {
    const next = current.get(id)
    if (!file.projectId || (next && (next.projectId !== file.projectId || next.path === file.path))) continue
    if (!changes.has(file.projectId)) changes.set(file.projectId, new Map())
    changes.get(file.projectId).set(file.path, next?.path)
  }
  if (changes.size) {
    const update = db.prepare('UPDATE tracker_data SET body=? WHERE key=?')
    for (const row of db
      .prepare('SELECT key,body FROM tracker_data WHERE key GLOB ? OR key GLOB ?')
      .all(projectPrefix() + '*', experimentPrefix + '*')) {
      const data = JSON.parse(row.body)
      const paths = changes.get(data.project ?? data.id)
      if (!paths) continue
      let modified = false
      for (const item of data.history ?? [data]) {
        if (!item.files?.some((path) => paths.has(path))) continue
        item.files = [
          ...new Set(item.files.map((path) => (paths.has(path) ? paths.get(path) : path)).filter(Boolean)),
        ]
        modified = true
      }
      if (modified) update.run(JSON.stringify(data), row.key)
    }
  }
  const body = JSON.stringify({ files })
  db.prepare('INSERT OR REPLACE INTO tracker_data VALUES(?,?)').run(designKey, body)
}

// File replacements participate in the caller's SQLite transaction. Keep originals until commit.
export function writeDesigns(db, registry, designs, undo, cleanup, expected, appendOnly = false) {
  const { roots, items, missing, legacy, index } = inspectDesigns(db, registry)
  const prior = new Map(items.map((d) => [d.id, d]))
  if (
    expected !== undefined &&
    !legacy &&
    !isDeepStrictEqual(JSON.parse(JSON.stringify(items)), JSON.parse(expected ?? '[]'))
  )
    conflict()
  if (legacy && expected !== undefined) conflict()
  const reserved = new Map(reservedDesignCodes(db).map((d) => [d.code, d.id]))
  for (const d of items) reserved.set(d.code, d.id)
  if (appendOnly) {
    // Rebinding a project can rediscover its files inside this transaction.
    // Keep all current files byte-for-byte, including any edits since the backup.
    designs = designs.filter((d) => !prior.has(d.id))
    if (new Set(items.map((d) => d.code)).size !== items.length) conflict()
    numberDesigns(designs, reserved.keys())
  }
  const next = new Map()
  for (const input of designs) {
    const d = { ...input }
    if (!d.id || next.has(d.id) || missing.some((m) => m.id === d.id)) conflict()
    if (reserved.has(d.code) && reserved.get(d.code) !== d.id) throw Error('duplicate-code')
    const old = prior.get(d.id)
    if (legacy && old && encodeDesign(old) !== encodeDesign(d)) conflict()
    const folder = roots.get(key(old?.file ?? d.file ?? {}))
    if (!folder || (old && old.kind !== d.kind)) conflict()
    const { dir, file, relative } = folder
    const original = old && join(dir, basename(old.file.path))
    const name = old && old.name === d.name ? basename(old.file.path) : filename(d)
    const target = availablePath(dir, name, extension(d), original)
    d.file = { ...file, path: relative + '/' + basename(target) }
    d.created = old?.created ?? d.created ?? d.updated
    if (old && old.pinned !== d.pinned) d.updated = old.updated
    d.pinned ??= false
    const text = d.kind === 'doc' ? d.notes : encodeDesign(d)
    if (!old || target !== original || text !== (old.kind === 'doc' ? old.notes : encodeDesign(old))) {
      if (Buffer.byteLength(text) > maxBytes) throw Error('invalid')
      mkdirSync(dir, { recursive: true, mode: 0o700 })
      const temp = join(dir, '.' + randomUUID())
      const removeTemp = () => {
        if (existsSync(temp)) unlinkSync(temp)
      }
      undo.push(removeTemp)
      writeFileSync(temp, text, { flag: 'wx', mode: 0o600 })
      if (readFileSync(temp, 'utf8') !== text) throw Error('verify')
      if (d.kind !== 'doc' && encodeDesign(readDesign(text, target)) !== text) throw Error('verify')
      if (original) stage(original, undo, cleanup)
      renameSync(temp, target)
      undo.push(() => unlinkSync(target))
    }
    next.set(d.id, d)
  }
  for (const old of items)
    if (!next.has(old.id)) {
      if (legacy || !index || expected === undefined) next.set(old.id, old)
      else stage(join(roots.get(key(old.file)).dir, basename(old.file.path)), undo, cleanup)
    }
  const saved = [...next.values()]
  storeIndex(db, saved, missing)
  return JSON.stringify(saved)
}

export function stage(path, undo, cleanup) {
  const backup = join(dirname(path), '.' + randomUUID())
  renameSync(path, backup)
  undo.push(() => renameSync(backup, path))
  cleanup.push(() => {
    if (existsSync(backup)) unlinkSync(backup)
  })
}

export function designSnapshot(db, registry) {
  const { items, missing, index, legacy } = inspectDesigns(db, registry)
  if (legacy) return JSON.stringify(parseDesigns(JSON.stringify(index)))
  if (!index && !items.length) return null
  if (JSON.stringify(index?.files) !== JSON.stringify([...items.map(entry), ...missing])) {
    db.exec('BEGIN IMMEDIATE')
    try {
      storeIndex(db, items, missing)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return JSON.stringify(items)
}
