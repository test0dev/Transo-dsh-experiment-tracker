import { createHash, randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { projectPrefix } from '../data/keys.ts'
import { emptyBody, sections } from '../data/protocol/model.ts'
import { safeBody } from '../data/protocol/validate.ts'
import { validCode } from '../data/designCode.ts'
import { rootFor, saveDocument } from './experimentFiles.js'

const digest = (text) => createHash('sha256').update(text).digest('hex')
const filename = (code) => 'protocols/' + code + '.md'

function locate(db, registry, { projectId, code }, create = false) {
  if (!validCode(code)) throw Error('invalid')
  const row = db.prepare('SELECT body FROM tracker_data WHERE key=?').get(projectPrefix() + projectId)
  if (!row) throw Error('workspace')
  const root = rootFor(JSON.parse(row.body), registry)
  const dir = join(root, 'protocols')
  if (create && !existsSync(dir)) mkdirSync(dir, { mode: 0o700 })
  if (!lstatSync(dir).isDirectory() || realpathSync(dir) !== dir) throw Error('workspace')
  return join(root, filename(code))
}

// Markdown is the source. Only non-default editor attributes (figures, references, etc.)
// need an embedded comment. Normal text-only drafts are plain Markdown.
function render({ title, code, sections: content, ...attributes }) {
  const defaults = emptyBody(title)
  const extra = Object.fromEntries(
    Object.entries(attributes).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(defaults[key]),
    ),
  )
  const lines = ['# ' + code + ' · ' + title]
  if (Object.keys(extra).length)
    lines.push(
      '<!-- transo-sop ' +
        JSON.stringify(extra).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e') +
        ' -->',
    )
  content.forEach((text, i) => {
    if (text) lines.push('## `' + String(i).padStart(2, '0') + '` ' + sections[i], text)
  })
  return lines.join('\n\n') + '\n'
}

function parse(text, code) {
  const header = /^# ([A-Z0-9]+) · (.+)\n+(?:<!-- transo-sop (.+) -->\n+)?/.exec(text)
  if (!header || header[1] !== code) throw Error('document-conflict')
  const body = emptyBody(header[2])
  if (header[3]) {
    const extra = JSON.parse(header[3])
    for (const key of [...Object.keys(body), 'designRef', 'cover'])
      if (key !== 'sections' && key !== 'title' && Object.hasOwn(extra, key)) body[key] = extra[key]
  }
  body.code = code
  const source = text.slice(header[0].length)
  const headings = [...source.matchAll(/^## `(\d\d)` (.+)$/gm)].filter((m) => sections[Number(m[1])] === m[2])
  if (source && headings[0]?.index !== 0) throw Error('document-conflict')
  headings.forEach((match, i) => {
    const index = Number(match[1])
    if (body.sections[index]) throw Error('document-conflict')
    const next = headings[i + 1]
    body.sections[index] = source
      .slice(match.index + match[0].length, next?.index)
      .replace(/^\n\n?/, '')
      .replace(next ? /\n\n?$/ : /\n$/, '')
  })
  safeBody(body)
  return body
}

export function readProjectProtocol(db, registry, index) {
  const file = locate(db, registry, index)
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.size > 19000000) throw Error('document-conflict')
  const text = readFileSync(file, 'utf8')
  const body = parse(text.replaceAll('\r\n', '\n'), index.code)
  return {
    body,
    text,
    hash: digest(text),
    updated: stat.mtimeMs,
    file: { projectId: index.projectId, path: filename(index.code) },
  }
}

export function saveProjectProtocol(db, registry, projectId, body, previous, revision) {
  const id = previous?.id || randomUUID()
  const index = { projectId, code: body.code }
  const undo = [],
    cleanup = []
  db.exec('BEGIN IMMEDIATE')
  try {
    let before
    if (previous) {
      const ref = JSON.parse(previous.body)
      if (ref.code !== body.code || previous.revision !== revision || previous.archived)
        throw Error('conflict')
      if (!ref.sections) {
        before = readProjectProtocol(db, registry, ref)
        if (before.hash !== ref.hash) throw Error('conflict')
      }
    }
    const text = render(body)
    if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw Error('size')
    const path = locate(db, registry, index, !before)
    if (!before && existsSync(path)) throw Error('document-conflict')
    saveDocument(path, before?.text, text, undo, cleanup)
    const check = readProjectProtocol(db, registry, index)
    if (
      check.text !== text ||
      check.body.title !== body.title ||
      check.body.sections.some((value, i) => value !== body.sections[i].replaceAll('\r\n', '\n'))
    )
      throw Error('document-conflict')
    const value = JSON.stringify({ ...index, hash: check.hash })
    const updated = Date.now()
    if (!previous)
      db.prepare('INSERT INTO templates(id,revision,body,updated) VALUES(?,1,?,?)').run(id, value, updated)
    else if (
      !db
        .prepare(
          'UPDATE templates SET body=?,updated=?,revision=revision+1 WHERE id=? AND revision=? AND archived=0',
        )
        .run(value, updated, id, revision).changes
    )
      throw Error('conflict')
    db.exec('COMMIT')
    for (const remove of cleanup) {
      try {
        remove()
      } catch {}
    }
    return { id, code: body.code, revision: (previous?.revision ?? 0) + 1, updated, file: check.file }
  } catch (error) {
    db.exec('ROLLBACK')
    for (const revert of undo.reverse()) revert()
    throw error
  }
}
