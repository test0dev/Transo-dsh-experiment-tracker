import { experimentPrefix, projectPrefix } from '../data/keys.ts'
import { legacyListKeys, cleanLegacyRow, legacyProject, plateProject, legacyExperiments, legacyProtocols } from '../data/legacyExamples.ts'

// Run before any snapshots, search indexing or project document synchronization.
export function removeLegacyExamples(db) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const migration = 'remove-legacy-examples-v2'
    const migratedV1 = db.prepare('SELECT 1 FROM tracker_imports WHERE key=?').get('remove-legacy-examples-v1')
    if (db.prepare('SELECT 1 FROM tracker_imports WHERE key=?').get(migration)) {
      db.exec('COMMIT')
      return
    }
    const get = db.prepare('SELECT body FROM tracker_data WHERE key=?')
    const remove = db.prepare('DELETE FROM tracker_data WHERE key=?')
    const update = db.prepare('UPDATE tracker_data SET body=? WHERE key=?')
    for (const key of legacyListKeys) {
      const row = get.get(key)
      if (!row) continue
      const clean = cleanLegacyRow(key, row.body)
      if (clean === null) remove.run(key)
      else if (clean !== row.body) update.run(clean, key)
    }
    for (const id of legacyExperiments) remove.run(experimentPrefix + id)
    const removeTemplate = db.prepare('DELETE FROM templates WHERE id=?')
    for (const id of legacyProtocols) removeTemplate.run(id)

    // Personal copies of catalog templates could include auto-generated figures.
    const templates = db.prepare("SELECT id,body FROM templates WHERE instr(body, 'sample-')").all()
    for (const { id, body } of templates) {
      const data = JSON.parse(body)
      if (!Array.isArray(data.designs)) continue
      const kept = data.designs.filter(d => typeof d?.id !== 'string' || !d.id.startsWith('sample-') ||
        !['设计库示例', '实验管理 · 设计库示例'].includes(d.source))
      if (kept.length !== data.designs.length)
        db.prepare('UPDATE templates SET body=? WHERE id=?').run(JSON.stringify({ ...data, designs: kept }), id)
    }
    for (const projectId of migratedV1 ? [plateProject] : [legacyProject, plateProject]) {
      const key = projectPrefix() + projectId
      const project = get.get(key)
      if (!project) continue
      // Keep the workspace binding when other records still need it.
      const linked = db.prepare(`SELECT 1 FROM tracker_data WHERE key<>? AND instr(body,?)
        UNION ALL SELECT 1 FROM templates WHERE instr(body,?) LIMIT 1`).get(key, projectId, projectId)
      if (!linked) remove.run(key)
      else {
        const { id, ownerId, code, workspaceId, path, updated } = JSON.parse(project.body)
        update.run(JSON.stringify({
          id, ownerId, code, workspaceId, path, updated, name: '保留的实验资料', intro: '',
          history: [{ ownerId, stage: 'running', time: updated, conclusion: '', evidence: [], files: [] }],
        }), key)
      }
    }
    db.prepare('INSERT INTO tracker_imports VALUES(?)').run(migration)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
