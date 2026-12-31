import { readFileSync } from 'node:fs'
import { labService } from './lab.js'
import { trackerService } from './service.js'
import { registerTools } from './tools.js'
import { imageRoute } from './images.js'
import { protocolRoute } from './protocols.js'

export const name = 'transo-experiment-tracker'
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
  })
}
