import { labRoutes } from '../data/labRoutes.ts'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { trackerDirectory } from './database.js'
import { LabStore } from './lab/store.ts'
import { runCommand } from './lab/commands.ts'
import { LabError } from './lab/errors.ts'
import { checkTracker, exportTracker } from './maintenance.js'

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } })

export function labService(protocols, options = {}) {
  const dir = options.directory ?? trackerDirectory
  const legacy = options.legacyLabDir || process.env.LAB_MATERIALS_DATA_DIR || options.dataDir
  const source = legacy ? resolve(legacy) : join(homedir(), '.transo', 'lab-materials')
  const operator =
    options.operator ||
    process.env.LAB_MATERIALS_OPERATOR ||
    process.env.USER ||
    process.env.USERNAME ||
    'unknown'
  const store = new LabStore(protocols.open, dir, source)
  const clients = new Set()
  function init() {
    if (legacy && !existsSync(source)) {
      const db = protocols.open()
      if (
        !db.prepare("SELECT 1 FROM sqlite_master WHERE name='lab_records'").get() ||
        !db.prepare("SELECT 1 FROM lab_records WHERE kind='meta' AND id='v1'").get()
      )
        throw new LabError('io', '找不到原台账目录 / Legacy Lab directory unavailable')
    }
    store.init()
  }
  async function execute(command, params = {}, who = operator) {
    if (typeof command !== 'string' || !params || Array.isArray(params) || typeof params !== 'object')
      throw new LabError('invalid', 'Invalid command')
    return store.run(async () => {
      init()
      const ctx = { store, operator: who }
      if (command === 'doctor') {
        const fix = params.fix === true
        const check = async () => {
          const db = protocols.open()
          const broken = db.prepare('SELECT kind,id FROM lab_records WHERE NOT json_valid(body)').all()
          const report = broken.length
            ? {
                counts: {},
                issues: broken.map(({ kind, id }) => ({
                  check: 'lab-json',
                  entity: kind,
                  id,
                  severity: 'error',
                  message: '台账格式无效，已跳过余额修复',
                })),
              }
            : await runCommand(ctx, command, { fix })
          return checkTracker(protocols, dir, report, fix, options.registry?.())
        }
        return fix ? store.tx(check) : check()
      }
      const result = await runCommand(ctx, command, params)
      if (command === 'export') {
        const db = protocols.open()
        const configs = Object.fromEntries(
          db
            .prepare("SELECT id,body FROM lab_records WHERE kind='config'")
            .all()
            .map((r) => [r.id, JSON.parse(r.body)]),
        )
        return { ...result, configs, counters: await store.counters(), tracker: exportTracker(db, options.registry?.()) }
      }
      return result
    })
  }
  function events(request) {
    let close
    const stream = new ReadableStream({
      start(controller) {
        const send = (type) =>
          controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify({ type }) + '\n\n'))
        const changed = () => send('changed')
        const timer = setInterval(() => send('ping'), 15000)
        timer.unref()
        close = () => {
          if (!clients.delete(close)) return
          clearInterval(timer)
          store.listeners.delete(changed)
          request.signal.removeEventListener('abort', close)
          try {
            controller.close()
          } catch {
            /* already cancelled */
          }
        }
        clients.add(close)
        store.listeners.add(changed)
        request.signal.addEventListener('abort', close, { once: true })
        if (request.signal.aborted) close()
        else send('hello')
      },
      cancel() {
        close()
      },
    })
    return new Response(stream, {
      headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
    })
  }
  const route = (path, method, fetch) => ({ path, methods: [method], requestBody: 'buffered', fetch })
  return {
    store,
    execute,
    searchRows() {
      init()
      return protocols
        .open()
        .prepare(
          "SELECT kind,body FROM lab_records WHERE kind IN ('samples','equipment','materials','batches')",
        )
        .all()
    },
    routes: [
      route(labRoutes.info, 'GET', async () => json({ dataDir: dir, operator })),
      route(labRoutes.events, 'GET', events),
      route(labRoutes.command, 'POST', async (request) => {
        if (!request.headers.get('content-type')?.startsWith('application/json'))
          return json({ ok: false, error: { code: 'invalid', message: 'Expected JSON' } }, 415)
        const body = await request.json().catch(() => null)
        if (!body || typeof body.command !== 'string')
          return json({ ok: false, error: { code: 'invalid', message: 'Command required' } }, 400)
        try {
          const who = (typeof body.operator === 'string' && body.operator.trim()) || operator
          return json({ ok: true, data: await execute(body.command, body.params, who) })
        } catch (e) {
          return json({
            ok: false,
            error: { code: e instanceof LabError ? e.code : 'internal', message: e.message },
          })
        }
      }),
    ],
    close() {
      for (const close of clients) close()
    },
  }
}
