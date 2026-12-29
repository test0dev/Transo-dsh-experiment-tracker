import { experimentDocuments, documentPath, projectPath, projectMarkdown } from '../data/experimentDocuments.ts'
import { stage } from './designFiles.js'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { experimentPrefix } from '../data/keys.ts'

export const outputLimit = 500000
const nameOK = (name) =>
  typeof name === 'string' &&
  /^[^./\\:<>|?*"\x00-\x1f][^/\\:<>|?*"\x00-\x1f]{0,119}\.(csv|tsv|md|txt|json)$/iu.test(name)
const folders = ['raw', 'analysis']

export function rootFor(project, registry) {
  const root = project.workspaceId && registry?.get(project.workspaceId)?.path
  if (!root || realpathSync(project.path) !== root) throw Error('workspace')
  return root
}

export function outputPath(code, folder, name) {
  if (!/^[A-Z]{4}-\d{4}$/.test(code) || !folders.includes(folder) || !nameOK(name))
    throw Error('Use raw or analysis and a plain .csv, .tsv, .txt, .json or .md filename.')
  return 'experiments/' + code + '/' + folder + '/' + name
}

// Unmanaged project attachments and legacy paths are handled by the existing picker.
export function managedPath(path) {
  return /^(?:designs|experiments\/[^/]+\/(?:raw|analysis|designs))\//.test(path)
}

// Only read the text outputs of registered experiments. No caller-supplied absolute paths.
export function outputs(db, project, registry, includeText = true, documents = false) {
  const root = rootFor(project, registry)
  const files = new Map()
  function readDocument(path, locate, content) {
    try {
      const file = locate()
      if (!existsSync(file)) writeFileSync(file, content, { flag: 'wx', mode: 0o600 })
      const stat = lstatSync(file)
      if (stat.isFile() && stat.size <= 2 * 1024 * 1024 && realpathSync(file) === file) {
        const text = readFileSync(file, 'utf8')
        files.set(path, { path, text, modified: stat.mtimeMs, divergent: text !== content })
      }
    } catch {
      // A missing permission or unsafe path must not hide other project files.
    }
  }
  if (documents) readDocument(projectPath, () => join(root, projectPath), projectMarkdown(project))
  for (const { body } of db
    .prepare('SELECT body FROM tracker_data WHERE key GLOB ?')
    .all(experimentPrefix + '*')) {
    const e = JSON.parse(body)
    if (e.project !== project.id) continue
    if (documents && e.code) {
      for (const doc of experimentDocuments(e, true)) {
        const path = documentPath(e.code, doc.path)
        readDocument(path, () => documentFile(root, e.code, doc.path), doc.text)
      }
    }
    for (const path of e.files) {
      const [, code, folder, name] = path.split('/')
      if (
        code !== e.code ||
        !folders.includes(folder) ||
        !nameOK(name) ||
        path !== outputPath(code, folder, name)
      )
        continue
      const full = join(root, path)
      if (!existsSync(full) || realpathSync(full) !== full) continue
      const stat = lstatSync(full)
      if (stat.isFile() && stat.size <= outputLimit)
        files.set(path, { path, text: includeText ? readFileSync(full, 'utf8') : undefined, modified: stat.mtimeMs })
    }
  }
  return [...files.values()]
}

export function writeOutput(project, registry, code, { folder, name, text }, undo, keepExisting = false) {
  const path = outputPath(code, folder, name)
  if (typeof text !== 'string' || !text.trim()) throw Error('Output text must not be empty.')
  if (Buffer.byteLength(text) > outputLimit)
    throw Error('Output exceeds ' + outputLimit + ' UTF-8 bytes. Stop and report the size limit.')
  const dir = experimentFolder(rootFor(project, registry), code, folder)
  const file = join(dir, name)
  if (existsSync(file)) {
    if (!lstatSync(file).isFile()) throw Error('Output path conflict: target is not a regular file.')
    if (!keepExisting && readFileSync(file, 'utf8') !== text)
      throw Error('Output conflict: ' + path + ' exists with different content. Not overwritten. Stop and report.')
  } else {
    writeFileSync(file, text, { flag: 'wx', mode: 0o600 })
    undo.push(() => unlinkSync(file))
    if (readFileSync(file, 'utf8') !== text) throw Error('verify')
  }
  return path
}

function experimentFolder(root, code, ...parts) {
  if (!/^[A-Z]{4}-\d{4}$/.test(code)) throw Error('invalid')
  let dir = root
  for (const part of ['experiments', code, ...parts]) {
    dir = join(dir, part)
    if (!existsSync(dir)) mkdirSync(dir, { mode: 0o700 })
    if (!lstatSync(dir).isDirectory() || realpathSync(dir) !== dir) throw Error('workspace')
  }
  return dir
}

function documentFile(root, code, suffix) {
  return join(experimentFolder(root, code), suffix)
}

// Only replace a prior generated copy. A manually edited file belongs to the user.
export function syncDocuments(project, registry, e, previous, undo, cleanup) {
  if (!project.workspaceId || !registry?.get || !e.code) return
  const before = new Map(previous ? experimentDocuments(previous, true).map(d => [d.path, d.text]) : [])
  const after = new Map(experimentDocuments(e, true).map(d => [d.path, d.text]))
  for (const suffix of new Set([...before.keys(), ...after.keys()])) {
    const text = after.get(suffix)
    if (text === before.get(suffix)) continue
    const file = documentFile(rootFor(project, registry), e.code, suffix)
    saveDocument(file, before.get(suffix), text, undo, cleanup)
  }
}

export function syncProjectDocument(project, registry, previous, undo, cleanup) {
  if (!project.workspaceId || !registry?.get) return
  const before = previous?.id ? projectMarkdown(previous) : undefined
  const text = projectMarkdown(project)
  if (text === before) return
  const file = join(rootFor(project, registry), projectPath)
  // An existing user-maintained project description takes precedence.
  saveDocument(file, before, text, undo, cleanup, true)
}

export function saveDocument(file, previous, text, undo, cleanup, keepExisting = false) {
  if (existsSync(file)) {
    const stat = lstatSync(file)
    const existing = stat.isFile() && stat.size <= 2 * 1024 * 1024 ? readFileSync(file, 'utf8') : null
    if (existing === text) return
    if (existing !== previous) {
      if (keepExisting) return
      throw Error('document-conflict')
    }
    stage(file, undo, cleanup)
  }
  if (text !== undefined) {
    writeFileSync(file, text, { flag: 'wx', mode: 0o600 })
    undo.push(() => unlinkSync(file))
  }
}
