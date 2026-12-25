import { experimentPrefix, projectPrefix } from '../data/keys.ts'
import { suggestProjectCode } from '../data/projects.ts'

const projects = projectPrefix()
const scope = `(key GLOB '${projects}*' OR key GLOB '${experimentPrefix}*') AND json_valid(body)`
const code = "json_extract(body,'$.code')"

export function retiredCodes(db, kind) {
  return db.prepare('SELECT code FROM retired_codes WHERE kind=?').all(kind).map((row) => row.code)
}

export function protocolCodes(db) {
  return db.prepare("SELECT json_extract(body,'$.code') AS code FROM templates UNION SELECT code FROM retired_codes WHERE kind='protocol'")
    .all().map((row) => row.code)
}

export function projectCode(db, preset) {
  const check = db.prepare(`SELECT 1 FROM tracker_data WHERE ${scope} AND ${code}=?
    UNION ALL SELECT 1 FROM retired_codes WHERE kind='project' AND code=?`)
  const taken = (code) => check.get(code, code)
  if (preset === undefined) return suggestProjectCode((value) => !!taken(value))
  if (typeof preset !== 'string' || !/^[A-Za-z]{4}$/.test(preset)) throw Error('invalid')
  const value = preset.toUpperCase()
  if (taken(value)) throw Error('duplicate-code')
  return value
}

// Called inside BEGIN IMMEDIATE. Fixed-width suffixes have the same lexical and numeric order.
export function nextExperimentCode(db, prefix) {
  const pattern = prefix + '-[0-9][0-9][0-9][0-9]'
  const last = db
    .prepare(
      `
    SELECT max(value) AS last FROM (
      SELECT max(${code}) AS value FROM tracker_data WHERE ${scope} AND ${code} GLOB ?
      UNION ALL SELECT max(code) FROM retired_codes WHERE kind='experiment' AND code GLOB ?
    )`,
    )
    .get(pattern, pattern).last
  const next = last ? Number(last.slice(-4)) + 1 : 1
  if (next > 9999) throw Error('sequence-full')
  return prefix + '-' + String(next).padStart(4, '0')
}

export function migrateTrackerCodes(db) {
  db.exec('BEGIN IMMEDIATE')
  try {
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='retired_experiments'").get()) {
      db.exec(`INSERT OR IGNORE INTO retired_codes SELECT 'experiment',code,id FROM retired_experiments;
        DROP TABLE retired_experiments;`)
    }
    // Keep deletion and retirement atomic, including existing UI and maintenance writes.
    db.exec(`
      CREATE TRIGGER IF NOT EXISTS retire_tracker_code AFTER DELETE ON tracker_data
      WHEN (OLD.key GLOB '${projects}*' OR OLD.key GLOB '${experimentPrefix}*') AND json_valid(OLD.body)
      BEGIN
        INSERT OR IGNORE INTO retired_codes VALUES(
          CASE WHEN OLD.key GLOB '${projects}*' THEN 'project' ELSE 'experiment' END,
          json_extract(OLD.body,'$.code'),json_extract(OLD.body,'$.id'));
      END;
      CREATE TRIGGER IF NOT EXISTS retire_protocol_delete AFTER DELETE ON templates BEGIN
        INSERT OR IGNORE INTO retired_codes VALUES('protocol',json_extract(OLD.body,'$.code'),OLD.id);
      END;
      CREATE TRIGGER IF NOT EXISTS retire_protocol_change AFTER UPDATE OF body ON templates
      WHEN json_extract(OLD.body,'$.code') <> json_extract(NEW.body,'$.code') BEGIN
        INSERT OR IGNORE INTO retired_codes VALUES('protocol',json_extract(OLD.body,'$.code'),OLD.id);
      END;
    `)
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS tracker_code ON tracker_data(${code}) WHERE ${scope}`)
    // Preserve existing sequence numbers before assigning codes to older, unnumbered rows.
    db.exec(`UPDATE tracker_data SET body=json_set(body,'$.code',
      substr(${code},1,4) || '-' || substr(${code},5))
      WHERE key GLOB '${experimentPrefix}*' AND json_valid(body)
      AND ${code} GLOB '[A-Z][A-Z][A-Z][A-Z][0-9][0-9][0-9][0-9]'`)
    const missing = db
      .prepare(
        `SELECT key,body FROM tracker_data WHERE ${scope} AND ${code} IS NULL
      AND json_extract(body,'$.id') IS NOT NULL ORDER BY rowid`,
      )
      .all()
    const set = db.prepare("UPDATE tracker_data SET body=json_set(body,'$.code',?) WHERE key=?")
    for (const row of missing) {
      if (row.key.startsWith(projects)) set.run(projectCode(db), row.key)
    }
    const parent = db.prepare(`SELECT ${code} AS value FROM tracker_data WHERE key=? AND json_valid(body)`)
    for (const row of missing) {
      if (!row.key.startsWith(experimentPrefix)) continue
      const prefix = parent.get(projects + JSON.parse(row.body).project)?.value
      if (prefix) set.run(nextExperimentCode(db, prefix), row.key)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
