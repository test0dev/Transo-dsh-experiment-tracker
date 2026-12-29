import { readProjectProtocol, saveProjectProtocol } from './projectProtocols.js'
import { protocolCodes, retiredCodes } from './trackerCodes.js'
import { database } from './database.js'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { normalizeCode, validCode, protocolCodeAllocator } from '../data/designCode.ts'
import { safeBody } from '../data/protocol/validate.ts'

const bundled = new URL(
  import.meta.url.endsWith('/src/host/protocols.js')
    ? '../../resources/protocols/'
    : '../resources/protocols/',
  import.meta.url,
)
const headers = { 'cache-control': 'no-store' }
const json = (data, status = 200) => Response.json(data, { status, headers })

export function protocolRoute(file, assets = bundled) {
  const { open, close } = database(file)
  let registry
  let catalog
  function builtins() {
    return (catalog ??= JSON.parse(readFileSync(new URL('catalog.json', assets), 'utf8')))
  }
  function library() {
    const store = open()
    const unavailable = []
    const docs = store
      .prepare('SELECT * FROM templates ORDER BY updated DESC')
      .all()
      .flatMap(row => {
        const index = JSON.parse(row.body)
        const doc = { ...row, archived: Boolean(row.archived), body: index }
        if (!index.projectId || index.sections) return [doc]
        try {
          const {body, hash, file, updated} = readProjectProtocol(store, registry?.(), index)
          if (hash !== index.hash) {
            // A direct Markdown edit is a revision too. Keep stale writers from overwriting it.
            const result = store.prepare('UPDATE templates SET body=?,revision=revision+1,updated=? WHERE id=? AND revision=?')
              .run(JSON.stringify({...index, hash}), Math.floor(updated), row.id, row.revision)
            if (!result.changes) return []
            doc.revision++
            doc.updated = Math.floor(updated)
          }
          return [{ ...doc, body, file }]
        } catch {
          unavailable.push(index.code)
          return []
        }
      })
    return {
      catalog: builtins(),
      retired: [...retiredCodes(store, 'protocol'), ...unavailable],
      docs,
      favorites: store
        .prepare('SELECT id FROM favorites')
        .all()
        .map((row) => row.id),
    }
  }
  async function handle(request, projectId) {
    const art = new URL(request.url).searchParams.get('art')
    if (request.method === 'GET' && art !== null) {
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(art)) return new Response(null, { status: 404 })
      const image = await readFile(new URL('illustrations/' + art + '.svg', assets)).catch(() => null)
      return image
        ? new Response(image, {
            headers: {
              'content-type': 'image/svg+xml',
              'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
            },
          })
        : new Response(null, { status: 404 })
    }
    const store = open()
    if (request.method === 'GET') {
      return json(library())
    }
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      return json({ error: 'format' }, 415)
    const bytes = await request.arrayBuffer()
    if (bytes.byteLength > 19000000) return json({ error: 'size' }, 413)
    let data
    try {
      data = JSON.parse(new TextDecoder().decode(bytes))
    } catch {
      return json({ error: 'format' }, 400)
    }
    if (!data || typeof data.id !== 'string' || data.id.length > 160) return json({ error: 'format' }, 400)
    const { op, id, revision, active, body } = data
    if (op === 'favorite' && id && typeof active === 'boolean') {
      store
        .prepare(active ? 'INSERT OR IGNORE INTO favorites VALUES(?)' : 'DELETE FROM favorites WHERE id=?')
        .run(id)
      return json({ id, active })
    }
    if (op === 'delete' && id && Number.isSafeInteger(revision)) {
      const result = store.prepare('DELETE FROM templates WHERE id=? AND revision=?').run(id, revision)
      return result.changes ? json({ id }) : json({ error: 'conflict' }, 409)
    }
    const now = Date.now()
    let result
    if (op === 'save') {
      try {
        safeBody(body)
      } catch {
        return json({ error: 'format' }, 400)
      }
      // Older clients omit the code. Keep an existing one, or allocate for a new template.
      if (body.code === undefined) {
        const previous =
          id && store.prepare("SELECT json_extract(body,'$.code') AS code FROM templates WHERE id=?").get(id)
        body.code =
          previous?.code ??
          protocolCodeAllocator(protocolCodes(store))()
      }
      if (typeof body.code !== 'string' || !validCode(normalizeCode(body.code)))
        return json({ error: 'format' }, 400)
      body.code = normalizeCode(body.code)
      if (store.prepare("SELECT 1 FROM retired_codes WHERE kind='protocol' AND code=?").get(body.code))
        return json({ error: 'duplicate-code' }, 422)
      const value = JSON.stringify(body)
      if (value.length > 15000000) return json({ error: 'size' }, 413)
      const previous = id && store.prepare('SELECT * FROM templates WHERE id=?').get(id)
      const ref = previous && JSON.parse(previous.body)
      const owner = ref && !ref.sections ? ref.projectId : projectId
      if (owner) {
        try {
          return json(saveProjectProtocol(store, registry?.(), owner, body, previous, revision))
        } catch (error) {
          if (error.message === 'size') return json({ error: 'size' }, 413)
          if (error.errcode === 2067) return json({error: 'duplicate-code'}, 422)
          return json({error: 'document-conflict'}, 409)
        }
      }
      if (!id) {
        const key = randomUUID()
        store.prepare('INSERT INTO templates(id,revision,body,updated) VALUES(?,1,?,?)').run(key, value, now)
        return json({ id: key, revision: 1, updated: now })
      }
      if (!Number.isSafeInteger(revision)) return json({ error: 'format' }, 400)
      result = store
        .prepare(
          'UPDATE templates SET body=?,updated=?,revision=revision+1 WHERE id=? AND revision=? AND archived=0',
        )
        .run(value, now, id, revision)
    } else if (op === 'archive' && typeof active === 'boolean' && Number.isSafeInteger(revision)) {
      result = store
        .prepare('UPDATE templates SET archived=?,updated=?,revision=revision+1 WHERE id=? AND revision=?')
        .run(+active, now, id, revision)
    } else return json({ error: 'format' }, 400)
    return result.changes
      ? json({ id, revision: revision + 1, updated: now })
      : json({ error: 'conflict' }, 409)
  }
  return {
    open,
    bindRegistry(get) { registry = get },
    saveFromTool: handle,
    library,
    builtins,
    route: {
      path: '/api/transo-experiment-tracker/protocols',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: (request) =>
        handle(request).catch((error) =>
          error.errcode === 2067 ? json({ error: 'duplicate-code' }, 422) : json({ error: 'storage' }, 500),
        ),
    },
    close,
  }
}
