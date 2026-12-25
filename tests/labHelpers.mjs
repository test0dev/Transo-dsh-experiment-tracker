import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { protocolRoute } from '../src/host/protocols.js'
import { labService } from '../src/host/lab.js'
import { labRoutes } from '../src/data/labRoutes.ts'

export function openLab(dir, operator = 'tester') {
  const protocols = protocolRoute(join(dir, 'tracker.sqlite'))
  const lab = labService(protocols, { directory: dir, legacyLabDir: dir, operator })
  const ctx = lab.routes.find((route) => route.path === labRoutes.command)
  return {
    ctx,
    lab,
    protocols,
    close: () => {
      lab.close()
      protocols.close()
    },
  }
}
export function tempLab(operator) {
  const dir = mkdtempSync(join(tmpdir(), 'tracker-lab-'))
  const host = openLab(dir, operator)
  return {
    ...host,
    dir,
    cleanup: () => {
      host.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
async function request(ctx, command, params = {}) {
  const response = await ctx.fetch(
    new Request('http://localhost' + ctx.path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ command, params }),
    }),
  )
  return response.json()
}
export async function call(ctx, command, params) {
  const res = await request(ctx, command, params)
  if (!res.ok) throw Error(command + ': ' + res.error.message)
  return res.data
}
export async function callErr(ctx, command, params) {
  const res = await request(ctx, command, params)
  if (res.ok) throw Error(command + ' unexpectedly succeeded')
  return res.error
}
