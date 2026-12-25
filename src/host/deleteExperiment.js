import { forgetMovedDesigns, inspectDesigns } from './designFiles.js'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, renameSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { experimentPrefix, projectPrefix, timerKey, todoKey } from '../data/keys.ts'
import { localOwner } from '../data/identity.ts'
import { documentPaths } from '../data/experimentDocuments.ts'
import { decode } from './repository.js'

function pictures(experiment) {
  return [...experiment.logs, ...experiment.events].flatMap((entry) =>
    (entry.pictures ?? []).map((pic) => pic.src.split('?id=')[1]),
  )
}

// Move only regular files in a known root. Never follow symlinks or remove directories.
function moveFile(root, path, code, moves, bins) {
  if (
    !root ||
    !path ||
    path.includes('\\') ||
    path.includes(':') ||
    path.split('/').some((part) => !part || part.startsWith('.'))
  )
    return false
  const source = join(root, path)
  if (!existsSync(source) || !lstatSync(source).isFile() || realpathSync(source) !== source) return false
  if (!bins.has(root)) bins.set(root, mkdtempSync(join(root, '.experiment-trash-' + code + '-')))
  const target = join(bins.get(root), path)
  mkdirSync(dirname(target), { recursive: true })
  renameSync(source, target)
  moves.push({ source, target })
  return true
}

function moveOutputs(db, project, experiment, registry, moves) {
  const bins = new Map()
  const images = new Set(pictures(experiment))
  // A reference to a preceding experiment is never an owned output.
  const files = new Set(experiment.files.filter(path =>
    !path.startsWith('experiments/') || path.startsWith('experiments/' + experiment.code + '/')))
  if (project.workspaceId) for (const path of documentPaths(experiment)) files.add(path)
  const total = images.size + files.size
  const protectedPaths = new Set()
  const projects = new Map()
  const pathKey = (root, path) => {
    const full = resolve(root, path)
    return (existsSync(full) ? realpathSync(full) : full).normalize().toLowerCase()
  }
  const protect = (root, path) => protectedPaths.add(pathKey(root, path))
  for (const { body } of db
    .prepare('SELECT body FROM tracker_data WHERE key GLOB ?')
    .all(projectPrefix() + '*')) {
    const p = JSON.parse(body)
    if (!p.id) continue
    projects.set(p.id, p)
    for (const stage of p.history) for (const file of stage.files) protect(p.path, file)
  }
  for (const { body } of db
    .prepare('SELECT body FROM tracker_data WHERE key GLOB ?')
    .all(experimentPrefix + '*')) {
    const other = JSON.parse(body)
    if (other.id === experiment.id) continue
    for (const image of pictures(other)) images.delete(image)
    const parent = projects.get(other.project)
    if (parent) for (const file of other.files) protect(parent.path, file)
  }
  const moved = []
  const imageDir = join(realpathSync(dirname(db.location())), 'images')
  for (const image of images) moveFile(imageDir, image, experiment.code, moves, bins)
  const root = project.workspaceId && registry?.get(project.workspaceId)?.path
  if (root && existsSync(project.path) && realpathSync(project.path) === root) {
    for (const file of files) {
      if (protectedPaths.has(pathKey(project.path, file))) continue
      if (moveFile(root, file, experiment.code, moves, bins)) moved.push(file)
    }
  }
  return { files: moved, folders: [...bins.values()], count: moves.length, skipped: total - moves.length }
}

export function deleteExperiment(db, input, registry) {
  const { id, confirmation, expected, removeOutputs } = input
  if (
    typeof id !== 'string' ||
    !id ||
    typeof removeOutputs !== 'boolean' ||
    typeof confirmation !== 'string' ||
    !/^[A-Z]{4}-[0-9]{4}$/.test(confirmation)
  )
    throw Error('invalid')
  const key = experimentPrefix + id
  const moves = []
  db.exec('BEGIN IMMEDIATE')
  try {
    const get = db.prepare('SELECT body FROM tracker_data WHERE key=?')
    const update = db.prepare('UPDATE tracker_data SET body=? WHERE key=?')
    const raw = get.get(key)?.body
    if (!raw || JSON.stringify(JSON.parse(raw)) !== expected) throw Error('conflict')
    const experiment = decode(key, raw)
    if (!experiment || experiment.code !== confirmation) throw Error('invalid')
    const parent = projectPrefix() + experiment.project
    const project = JSON.parse(get.get(parent)?.body ?? 'null')
    if (!project || project.ownerId !== localOwner.id || project.path.startsWith('examples/'))
      throw Error('invalid')
    for (const stage of project.history) stage.evidence = stage.evidence.filter((item) => item !== id)
    update.run(JSON.stringify(project), parent)
    for (const listKey of [todoKey, timerKey]) {
      const body = get.get(listKey)?.body
      if (!body) continue
      const rows = JSON.parse(body)
      if (!rows.some((item) => item.experimentId === id)) continue
      for (const item of rows) if (item.experimentId === id) delete item.experimentId
      update.run(JSON.stringify(rows), listKey)
    }
    db.prepare('DELETE FROM tracker_data WHERE key=?').run(key)
    if (removeOutputs) {
      for (const { file } of inspectDesigns(db, registry).items) {
        if (file.projectId !== project.id) continue
        if (file.experimentId === id && input.designs?.includes(file.path)) experiment.files.push(file.path)
        else if (file.experimentId !== id)
          experiment.files = experiment.files.filter((path) => path !== file.path)
      }
    }
    const result = removeOutputs
      ? moveOutputs(db, project, experiment, registry, moves)
      : { files: [], folders: [], count: 0, skipped: 0 }
    forgetMovedDesigns(db, project.id, result.files)
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    for (const { source, target } of moves.reverse()) if (!existsSync(source)) renameSync(target, source)
    throw error
  }
}
