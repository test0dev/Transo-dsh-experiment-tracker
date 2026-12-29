import { readProjectProtocol } from './projectProtocols.js'
import { inspectDesigns } from './designFiles.js'
import { validRange } from '../data/planning.ts'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import * as keys from '../data/keys.ts'
import { safeBody } from '../data/protocol/validate.ts'
import { validCode } from '../data/designCode.ts'
import { decode } from './repository.js'

const lists = new Map([
  [keys.calendarKey, 'appointments'],
  [keys.todoKey, 'todos'],
  [keys.timerKey, 'timers'],
  [keys.designKey, 'designs'],
  [keys.templateKey, 'markers'],
])

// Do not export private notification URLs. Images are referenced by their local IDs.
export function exportTracker(db, registry) {
  const data = {}
  for (const { key, body } of db.prepare('SELECT * FROM tracker_data').all()) {
    if (key === keys.designKey && !Array.isArray(JSON.parse(body))) {
      const { items, issues } = inspectDesigns(db, registry)
      data[key] = items
      if (issues.length) data.designFileIssues = issues
      continue
    }
    const value = JSON.parse(body)
    data[key] = key === keys.timerKey ? value.map(({ webhook, ...timer }) => timer) : value
  }
  return {
    version: 1,
    retiredCodes: db.prepare('SELECT kind,code,id FROM retired_codes').all(),
    data,
    templates: db
      .prepare('SELECT * FROM templates')
      .all()
      .map(row => {
        const index = JSON.parse(row.body)
        if (!index.projectId || index.sections) return { ...row, body: index }
        try {
          const {body, file} = readProjectProtocol(db, registry, index)
          return { ...row, body, file }
        } catch {
          return { ...row, body: index, missing: true }
        }
      }),
    favorites: db
      .prepare('SELECT id FROM favorites')
      .all()
      .map((r) => r.id),
    migrationKeys: db
      .prepare('SELECT key FROM tracker_imports')
      .all()
      .map((r) => r.key),
  }
}

export function checkTracker(protocols, dir, report, fix, registry) {
  const db = protocols.open()
  const { counts, issues } = report
  const issue = (check, id, message, severity = 'error', fixed = false) =>
    issues.push({ check, entity: 'tracker', id, message, severity, fixed })
  for (const row of db.prepare('PRAGMA integrity_check').all()) {
    if (row.integrity_check !== 'ok') issue('sqlite', keys.databaseName, row.integrity_check)
  }
  const projects = new Map(),
    experiments = new Map(),
    listsByKey = new Map()
  let care = { racks: [], records: [] }
  for (const { key, body } of db.prepare('SELECT * FROM tracker_data').all()) {
    try {
      if (key === keys.designKey && !Array.isArray(JSON.parse(body))) {
        const { items, issues } = inspectDesigns(db, registry)
        listsByKey.set(key, items)
        for (const path of new Set(issues))
          issue('design-file', path, '设计文件缺失、格式异常或标识重复，已保留原记录')
        continue
      }
      const record = decode(key, body)
      if (!record) throw Error()
      if (key.startsWith(keys.projectPrefix())) {
        if (record.id) projects.set(record.id, record)
      } else if (key.startsWith(keys.experimentPrefix)) experiments.set(record.id, record)
      else if (key === keys.careKey) care = record
      else if (lists.has(key)) listsByKey.set(key, JSON.parse(body))
    } catch {
      issue('record', key, '记录格式异常，原数据已保留')
    }
  }
  Object.assign(counts, {
    projects: projects.size,
    experiments: experiments.size,
    logs: 0,
    images: 0,
    care: care.records.length,
    racks: care.racks.length,
    protocols: 0,
    favorites: 0,
  })
  for (const { kind, count } of db
    .prepare('SELECT kind,count(*) AS count FROM lab_records GROUP BY kind')
    .all()) {
    if (kind !== 'meta') counts[kind] = count
  }
  const seen = new Set()
  for (const {kind, code, id} of db.prepare('SELECT * FROM retired_codes').all()) {
    if (kind === 'design' && listsByKey.get(keys.designKey)?.some((d) => d.id === id && d.code === code)) continue
    seen.add(kind + '-code:' + code)
  }
  function unique(kind, value) {
    if (!value || seen.has(kind + ':' + value)) issue(kind, String(value), '编号为空或重复')
    seen.add(kind + ':' + value)
  }
  for (const [key, name] of lists) {
    const list = listsByKey.get(key) ?? []
    counts[name] = list.length
    for (const item of list) {
      unique(name, item.id)
      if (key === keys.designKey) unique('design-code', item.code)
    }
  }
  for (const p of projects.values()) {
    unique('project-code', p.code)
    if (!/^[A-Z]{4}$/.test(p.code ?? '')) issue('project-code', p.id, '项目编号异常')
  }
  for (const e of experiments.values()) {
    unique('experiment-code', e.code)
    const project = projects.get(e.project)
    if (!project) issue('experiment-project', e.code ?? e.id, '所属项目缺失')
    else if (!/^[A-Z]{4}-[0-9]{4}$/.test(e.code ?? '') || !e.code.startsWith(project.code))
      issue('experiment-code', e.id, '实验编号与项目不匹配')
    if (
      (e.start.includes('T') || e.end.includes('T')) &&
      !validRange({ start: e.start, end: e.end, allDay: false })
    )
      issue('experiment-period', e.code ?? e.id, '实验计划起止时间异常')
    counts.logs += e.logs.length
    for (const entry of e.logs)
      for (const pic of entry.pictures ?? []) {
        counts.images++
        if (!existsSync(join(dir, 'images', pic.src.split('?id=')[1])))
          issue('log-image', e.id, '日志图片缺失')
      }
  }
  for (const p of projects.values())
    for (const stage of p.history)
      for (const id of stage.evidence) {
        if (experiments.get(id)?.project !== p.id)
          issue('project-evidence', p.id, '成果引用的实验缺失或不属于本项目')
      }
  for (const item of listsByKey.get(keys.calendarKey) ?? []) {
    if (item.projectId && !/^P\d+$/.test(item.projectId) && !projects.has(item.projectId))
      issue('appointment-project', item.id, '关联项目缺失', 'warn')
  }
  for (const key of [keys.timerKey, keys.todoKey])
    for (const item of listsByKey.get(key) ?? []) {
      if (item.experimentId && !/^EXP-\d+$/.test(item.experimentId) && !experiments.has(item.experimentId))
        issue('plan-experiment', item.id, '关联实验缺失', 'warn')
      if (item.todoId && !seen.has('todos:' + item.todoId))
        issue('timer-todo', item.id, '关联待办已删除', 'warn')
    }
  const occupied = new Set()
  for (const rack of care.racks) unique('rack', rack.id)
  for (const item of care.records) {
    unique('care', item.id)
    if (!item.rack && !item.slot) continue
    const rack = care.racks.find((r) => r.id === item.rack)
    const pos = item.rack + '/' + item.slot
    if (
      !rack ||
      rack.kind !== item.kind ||
      !/^([A-X])([1-9]\d*)$/.test(item.slot) ||
      item.slot.charCodeAt(0) - 65 >= rack.rows ||
      Number(item.slot.slice(1)) > rack.columns ||
      occupied.has(pos)
    ) {
      issue('rack-slot', item.id, '架位无效或重复占用')
    }
    occupied.add(pos)
  }
  const ids = new Set(protocols.builtins().map((p) => p.id))
  for (const row of db.prepare('SELECT * FROM templates').all()) {
    counts.protocols++
    ids.add(row.id)
    try {
      const index = JSON.parse(row.body)
      const body = index.projectId && !index.sections
        ? readProjectProtocol(db, registry, index).body : safeBody(index)
      if (!validCode(body.code) || row.revision < 1 || ![0, 1].includes(row.archived)) throw Error()
      unique('protocol-code', body.code)
      const ref = body.designRef
      if (
        ref &&
        !ref.snapshot &&
        !ref.designId.startsWith('builtin-') &&
        !seen.has('designs:' + ref.designId)
      )
        issue('design-ref', row.id, '关联设计缺失，且未保存快照', 'warn')
    } catch {
      issue('protocol', row.id, '模板格式或版本异常')
    }
  }
  for (const { id } of db.prepare('SELECT id FROM favorites').all()) {
    counts.favorites++
    if (!ids.has(id)) issue('favorite', id, '收藏目标不存在，已保留引用', 'warn')
  }
  if (fix && !issues.some((i) => i.check === 'sqlite')) db.exec('REINDEX protocol_code')
  report.ok = issues.every((i) => i.severity !== 'error' || i.fixed)
  return report
}
