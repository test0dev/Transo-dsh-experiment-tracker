import { readFileSync } from 'node:fs'
import { labService } from './lab.js'
import { trackerService } from './service.js'
import { registerTools } from './tools.js'
import { imageRoute } from './images.js'
import { protocolRoute } from './protocols.js'
import { readdir, stat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'transo-experiment-tracker'
const examples = fileURLToPath(new URL('../examples/', import.meta.url))

// Only serve bundled examples. Project file contents are read by the client.
export async function exampleIndex(slug) {
  if (
    !/^[a-z-]+$/.test(slug) ||
    !(await readdir(examples, { withFileTypes: true })).some((e) => e.name === slug && e.isDirectory())
  )
    return null
  const root = join(examples, slug)
  const entries = []
  async function visit(parent) {
    for (const e of await readdir(join(root, parent), { withFileTypes: true })) {
      if (e.name.startsWith('.') || (!e.isDirectory() && !e.isFile())) continue
      const path = parent ? parent + '/' + e.name : e.name
      const info = await stat(join(root, path))
      entries.push({ path, folder: e.isDirectory(), size: info.size, modified: info.mtimeMs })
      if (e.isDirectory()) await visit(path)
    }
  }
  await visit('')
  return { root, entries }
}

export function apply(ctx, config = {}) {
  const protocols = protocolRoute()
  const lab = labService(protocols, { ...config, registry: () => ctx.get('workspaceRegistry') })
  const service = trackerService(protocols, lab, {
    registry: () => ctx.get('workspaceRegistry'),
    directory: () => ctx.get('workingDirectory'),
    policy: () => ctx.get('sandboxPolicy'),
  })
  lab.store.listeners.add(service.invalidate)
  ctx.effect(() => () => lab.close())
  ctx.effect(() => () => protocols.close())
  ctx.inject(['skills'], (scope) => {
    const base = import.meta.url.endsWith('/src/host/index.js') ? '../../' : '../'
    for (const skill of ['experiment-tracker', 'experiment-design']) {
      const raw = readFileSync(new URL(base + 'skills/' + skill + '/SKILL.md', import.meta.url), 'utf8')
      const [, metadata, content] = raw.split(/^---\s*$/m)
      scope.get('skills').register({
        source: 'runtime',
        provider: name,
        name: skill,
        description: metadata.match(/^description: (.+)$/m)[1],
        content: content.trim(),
      })
    }
  })
  ctx.inject(['tools'], (scope) => registerTools(scope.get('tools'), service))
  ctx.inject(['connection'], (scope) => {
    const { fetch } = scope.get('connection')
    for (const route of lab.routes) scope.effect(() => fetch.register(route))
    scope.effect(() => fetch.register(service.route))
    scope.effect(() => fetch.register(imageRoute()))
    scope.effect(() =>
      fetch.register({
        ...protocols.route,
        async fetch(request) {
          const result = await protocols.route.fetch(request)
          if (request.method === 'POST' && result.ok) service.invalidate()
          return result
        },
      }),
    )
    scope.effect(() =>
      fetch.register({
        path: '/api/transo-experiment-tracker/example',
        methods: ['GET'],
        requestBody: 'buffered',
        async fetch(request) {
          const params = new URL(request.url).searchParams
          const data = await exampleIndex(params.get('project') ?? '')
          if (params.has('file')) {
            const entry = data?.entries.find((e) => !e.folder && e.path === params.get('file'))
            if (!entry || !/[.](png|txt|md|csv)$/i.test(entry.path) || entry.size > 16 * 1024 * 1024)
              return new Response(null, { status: 404 })
            const bytes = await readFile(join(data.root, entry.path))
            return new Response(bytes, {
              headers: {
                'content-type': 'application/octet-stream',
                'cache-control': 'no-store',
                'x-content-type-options': 'nosniff',
              },
            })
          }
          return Response.json(data, { status: data ? 200 : 404, headers: { 'cache-control': 'no-store' } })
        },
      }),
    )
  })
}
