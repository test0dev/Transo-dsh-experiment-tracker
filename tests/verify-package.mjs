// Exercise the shipped host (not src) with a new home and no inherited Lab database.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

async function verify(root, home) {
  assert.equal(homedir(), home)
  const { apply } = await import(pathToFileURL(join(root, 'lib/index.js')))
  const routes = new Map()
  const cleanup = []
  const scope = {
    effect(fn) { const dispose = fn(); if (dispose) cleanup.push(dispose) },
    get(name) {
      if (name === 'connection') return { fetch: { register(route) { routes.set(route.path, route) } } }
      if (name === 'skills' || name === 'tools') return { register() {} }
    },
  }
  apply({ ...scope, inject: (_, callback) => callback(scope) })
  const base = '/api/transo-experiment-tracker/'
  async function request(path, data) {
    const route = routes.get(base + path)
    const response = await route.fetch(new Request('http://localhost' + route.path, data && {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data),
    }))
    assert.equal(response.status, 200, path)
    return response.json()
  }
  try {
    assert.ok(!routes.has(base + 'example'))
    const snapshot = await request('data', { op: 'snapshot' })
    assert.deepEqual(snapshot.rows, {})
    const library = await request('protocols')
    assert.deepEqual(library.docs, [])
    assert.deepEqual(library.favorites, [])
    for (const entity of ['project', 'experiment', 'design', 'care', 'rack', 'todo', 'timer',
      'appointment', 'sample', 'equipment', 'material', 'batch']) {
      assert.deepEqual(await request('data', { op: 'search', query: '', entity }), [], entity)
    }
    const markers = await request('data', { op: 'search', query: '', entity: 'marker' })
    const db = new DatabaseSync(join(home, '.transo', 'experiment-tracker', 'exp_tracker.db'), { readOnly: true })
    try {
      assert.equal(db.prepare("SELECT count(*) n FROM lab_records WHERE kind NOT IN ('meta','config')").get().n, 0)
      assert.equal(db.prepare('SELECT count(*) n FROM tracker_data').get().n, 0)
    } finally { db.close() }
    console.log('No business records. Catalog:', library.catalog.length, 'Markers:', markers.length)
  } finally { for (const dispose of cleanup.reverse()) dispose() }
}

if (process.argv[2] === '--isolated') {
  await verify(process.argv[3], process.argv[4])
} else {
  const archive = resolve(process.argv[2] || '')
  assert.ok(archive.endsWith('.tgz'), 'Provide an npm pack .tgz file')
  const dir = mkdtempSync(join(tmpdir(), 'tracker-release-'))
  try {
    const files = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' }).trim().split('\n')
    for (const file of files) {
      assert.match(file, /^package\/(lib\/|locale\/|skills\/|resources\/protocols\/|licenses\/|README.md$|LICENSE$|cordis.patch.yml$|package.json$)/)
      assert.doesNotMatch(file, /\.\.|(?:^|\/)(?:tests?|examples?|fixtures?|backups?)\/|\.(db|sqlite|plate|flow|gel|csv|map)$/i)
    }
    execFileSync('tar', ['-xzf', archive, '-C', dir])
    for (const file of files) {
      assert.doesNotMatch(readFileSync(join(dir, file), 'utf8'),
        /\/Users\/fv\/|Plate96-MOCK|光学色卡读数对比|添加示例数据|addDemoProject|addExamples|careExamples|mock-data\.json|whey\.json/,
        file)
    }
    const home = join(dir, 'home')
    mkdirSync(home)
    const env = { ...process.env, HOME: home, USERPROFILE: home }
    delete env.LAB_MATERIALS_DATA_DIR
    for (let i = 0; i < 2; i++)
      execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--isolated', join(dir, 'package'), home],
        { env, stdio: 'inherit' })
    console.log('Verified', files.length, 'files and two isolated startups')
  } finally { rmSync(dir, { recursive: true, force: true }) }
}
