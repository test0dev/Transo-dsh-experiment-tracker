import { randomUUID } from 'node:crypto'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { trackerDirectory } from './database.js'

export function imageRoute(dir = join(trackerDirectory, 'images')) {
  const path = '/api/transo-experiment-tracker/images'
  return {
    path,
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    async fetch(request) {
      if (request.method === 'POST') {
        const type = /^image\/(png|webp|gif|jpeg)$/.exec(request.headers.get('content-type') ?? '')?.[1]
        if (!type) return new Response(null, { status: 415 })
        const bytes = new Uint8Array(await request.arrayBuffer())
        if (!bytes.length || bytes.length > 16 * 1024 * 1024) return new Response(null, { status: 413 })
        await mkdir(dir, { recursive: true, mode: 0o700 })
        const id = randomUUID() + '.' + type
        await writeFile(join(dir, id), bytes, { flag: 'wx', mode: 0o600 })
        return Response.json({ src: path + '?id=' + id })
      }
      const id = new URL(request.url).searchParams.get('id') ?? ''
      const type = /^[0-9a-f-]{36}\.(png|webp|gif|jpeg)$/.exec(id)?.[1]
      const bytes = type && (await readFile(join(dir, id)).catch(() => null))
      if (!bytes) return new Response(null, { status: 404 })
      return new Response(bytes, {
        headers: {
          'content-type': 'image/' + type,
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'",
        },
      })
    },
  }
}
