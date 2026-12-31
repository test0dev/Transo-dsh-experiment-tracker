import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { database } from '../src/host/database.js'
import { projectPrefix, experimentPrefix, designKey } from '../src/data/keys.ts'
import { legacyProject, legacyExperiments, legacyProtocols } from '../src/data/legacyExamples.ts'

for (const mixed of [false, true]) {
  test('upgrade removes edited examples and preserves user records, mixed workspace: ' + mixed, t => {
    const dir = mkdtempSync(join(tmpdir(), 'tracker-upgrade-'))
    const file = join(dir, 'tracker.db')
    const old = new DatabaseSync(file)
    old.exec(`CREATE TABLE tracker_data(key TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE templates(id TEXT PRIMARY KEY, revision INTEGER, archived INTEGER, body TEXT, updated INTEGER);`)
    const put = (key, data) => old.prepare('INSERT INTO tracker_data VALUES(?,?)').run(key, JSON.stringify(data))
    const project = projectPrefix() + legacyProject
    put(project, { id: legacyProject, name: 'Edited', code: 'WHEY', ownerId: 'local-owner', updated: 42, path: dir })
    put(projectPrefix() + 'P0', { responsible: 'Edited' })
    put(projectPrefix() + 'P1', { id: 'P1', name: 'Real', code: 'REAL' })
    put(designKey, { files: [{ id: 'builtin-protein' }, { id: 'mine' }] })
    for (const [i, id] of legacyExperiments.entries())
      put(experimentPrefix + id, { id, project: legacyProject, code: 'WHEY-000' + (i + 1) })
    if (mixed) put(experimentPrefix + 'extra', { id: 'extra', project: legacyProject, code: 'WHEY-0005' })
    const doc = old.prepare('INSERT INTO templates VALUES(?,1,0,?,1)')
    for (const [i, id] of legacyProtocols.entries()) doc.run(id, JSON.stringify({ code: 'DOC' + i }))
    doc.run('mine', JSON.stringify({ code: 'MINE', designs: [
      { id: 'sample-BC-P01', source: '设计库示例' }, { id: 'sample-user', source: 'user' },
    ] }))
    old.close()
    const store = database(file)
    t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }) })
    for (let i = 0; i < 2; i++) {
      const db = store.open()
      const get = key => JSON.parse(db.prepare('SELECT body FROM tracker_data WHERE key=?').get(key)?.body ?? 'null')
      assert.equal(get(projectPrefix() + 'P0'), null)
      assert.equal(get(projectPrefix() + 'P1').name, 'Real')
      assert.deepEqual(get(designKey).files, [{ id: 'mine' }])
      for (const id of legacyExperiments) assert.equal(get(experimentPrefix + id), null)
      assert.deepEqual(db.prepare('SELECT body FROM templates').all().map(r => JSON.parse(r.body).designs),
        [[{ id: 'sample-user', source: 'user' }]])
      if (mixed) {
        assert.equal(get(experimentPrefix + 'extra').project, get(project).id)
        assert.equal(get(project).path, dir)
        assert.equal(get(project).name, i ? 'User edit' : '保留的实验资料')
        db.prepare("UPDATE tracker_data SET body=json_set(body,'$.name','User edit') WHERE key=?").run(project)
      } else assert.equal(get(project), null)
      store.close()
    }
  })
}
