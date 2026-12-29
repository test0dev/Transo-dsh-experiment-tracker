import { gelCatalog } from '../client/design/gelCatalog.ts'
import { normalizeCode, validCode } from '../data/designCode.ts'
import { exampleRows, importDemo } from './examples.js'
import { directoryIndex, directoryFile } from './directory.js'
import { managedPath, rootFor, outputs, writeOutput } from './experimentFiles.js'
import { emptyBody } from '../data/protocol/model.ts'
import { designTools, designLocation, workspaceFor } from './designTools.js'
import { dirname } from 'node:path'
import { deleteExperiment } from './deleteExperiment.js'
import { projectCode, retiredCodes } from './trackerCodes.js'
import { localDate, validRange } from '../data/planning.ts'
import { newExperiment, isClosed, sopLocked, sopSnapshot } from '../data/projects.ts'
import { randomUUID } from 'node:crypto'
import * as keys from '../data/keys.ts'
import { localOwner } from '../data/identity.ts'
import { buildSearch, normalizeExperimentCode, experimentText, projectText } from '../data/search.ts'
import { bindWorkspace } from './projectWorkspace.js'
import { decode, repository } from './repository.js'

const ownerId = localOwner.id
const projectKey = keys.projectPrefix()
const experimentKey = keys.experimentPrefix
const config = new Map([
  [keys.todoKey, 'todo'],
  [keys.calendarKey, 'appointment'],
  [keys.timerKey, 'timer'],
  [keys.designKey, 'design'],
])
function documents(snapshot, protocols, lab) {
  const docs = []
  function add(entity, item, text, code = item.code ?? item.id) {
    if (item.ownerId && item.ownerId !== ownerId) return
    const { id } = item
    const summary = { entity, id, title: item.title || item.name || item.code || id, code }
    if (entity === 'design') summary.file = designLocation(item)
    if (entity === 'protocol' && item.file) summary.file = item.file
    if (entity === 'batch') summary.materialId = item.materialId
    docs.push({ ...summary, id: entity + ':' + id, summary, text, record: item })
  }
  for (const [key, raw] of Object.entries(snapshot)) {
    const data = JSON.parse(raw)
    if (key.startsWith(projectKey)) {
      if (!data.id) continue
      const { path, ...project } = data
      add('project', project, projectText(project))
    } else if (key.startsWith(experimentKey)) add('experiment', data, experimentText(data))
    else if (key === keys.careKey) {
      for (const item of data.records) add('care', item, [item.note, item.responsible, item.slot].join(' '))
      for (const item of data.racks) add('rack', item, item.kind)
    } else if (config.has(key)) {
      for (const item of data) {
        const { webhook, ...record } = item
        add(
          config.get(key),
          record,
          [
            item.notes,
            item.date,
            item.brand,
            item.version,
            item.kind,
            ...(item.labels?.flatMap((l) => [l.name, l.note]) ?? []),
            ...Object.values(item.wells ?? {}).flatMap((w) => [w.name, w.note]),
            item.file?.path,
          ].join(' '),
        )
      }
    }
  }
  for (const item of gelCatalog(JSON.parse(snapshot[keys.templateKey] ?? '[]'))) {
    add('marker', item, [item.brand, item.version, item.family].join(' '))
  }
  for (const doc of protocols.docs) {
    if (doc.archived) continue
    const { title, code, domain, method, sections } = doc.body
    add(
      'protocol',
      { id: doc.id, title, code, domain, method, sections, revision: doc.revision, file: doc.file },
      [domain, method, ...sections].join(' '),
    )
  }
  for (const p of protocols.catalog)
    add(
      'protocol',
      { id: p.id, title: p.title, domain: p.domain },
      [
        p.domain,
        p.aliases,
        p.category,
        ...p.methods.flatMap((m) => [
          m.name,
          m.en,
          m.id,
          ...m.refs.flatMap((r) => [r.vendor, r.sku, r.title]),
        ]),
      ].join(' '),
    )
  const resources = { samples: 'sample', equipment: 'equipment', materials: 'material', batches: 'batch' }
  for (const { kind, body } of lab?.searchRows() ?? []) {
    const item = JSON.parse(body)
    add(
      resources[kind],
      item,
      [item.id, item.barcode, item.code, item.lotNo, item.model, item.projectId, item.locationText, item.note].join(' '),
      item.code || item.barcode || item.lotNo || item.id,
    )
  }
  return docs
}

export function trackerService(protocols, lab, workspaces) {
  protocols.bindRegistry(workspaces?.registry)
  const db = repository(protocols.open, workspaces?.registry)
  let search,
    version = randomUUID()
  let lastDesigns, lastProtocolVersions
  function refreshDesigns() {
    const raw = db.read(keys.designKey)
    if (lastDesigns !== raw) {
      lastDesigns = raw
      search = undefined
      version = randomUUID()
    }
  }
  function write(rows, importing = false, expected) {
    const result = db.write(rows, importing, expected)
    search = undefined
    return result
  }
  function lookup(query = '', entity, id) {
    refreshDesigns()
    if (!search || !entity || entity === 'protocol') {
      const library = protocols.library()
      const versions = library.docs.map(d => d.id + ':' + d.revision).join(',')
      if (!search || lastProtocolVersions !== versions) {
        search = buildSearch(documents(db.snapshot(lastDesigns), library, lab))
        lastProtocolVersions = versions
      }
    }
    const rows = search(query).filter((d) => !entity || entity === d.entity)
    if (!id) return rows
    const exact = rows.find((d) => d.summary.id === id)
    if (exact) return [exact]
    const code = normalizeExperimentCode(normalizeCode(id))
    if (!['project', 'experiment', 'protocol', 'design'].includes(entity)) return []
    if ((entity === 'protocol' || entity === 'design') && !validCode(code)) return []
    const matches = rows.filter((d) => d.summary.code === code)
    if (matches.length > 1) throw Error('Duplicate code. Stop and report the conflict.')
    return matches
  }
  async function createProject(input) {
    if (
      !input ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(input.id) ||
      typeof input.name !== 'string' ||
      !input.name.trim()
    )
      throw Error('invalid')
    const key = projectKey + input.id
    const project = decode(key, JSON.stringify(input))
    if (!project?.id || project.workspaceId) throw Error('invalid')
    // A lost response may cause the same form to submit an already committed project.
    const existing = JSON.parse(db.read(key) ?? 'null')
    if (existing) {
      if (
        existing.workspaceId &&
        existing.name === project.name &&
        (!project.path || project.path === existing.path)
      )
        return existing
      throw Error('conflict')
    }
    project.code = projectCode(protocols.open(), project.code)
    const bound = await bindWorkspace(project, workspaces?.registry(), workspaces?.base)
    write({ [key]: JSON.stringify(bound) }, false, null)
    version = randomUUID()
    return bound
  }
  function writable(session) {
    if (session && workspaces?.policy?.()?.resolve({ session }).mode === 'read-only')
      throw Error('Read-only session')
  }
  const designs = designTools(db, workspaces, write)
  async function saveProtocol(args, session) {
    writable(session)
    const { id = '', revision } = args
    const doc = id && protocols.library().docs.find((d) => d.id === id && !d.archived)
    if (id && (!doc || doc.revision !== revision))
      throw Error('SOP revision conflict or inactive template. Stop and report. Do not create a copy.')
    const current = designs.context(session).project
    const projectId = id ? doc.file?.projectId ?? args.projectId : current?.id
    if ((projectId && projectId !== current?.id) || (args.projectId && args.projectId !== projectId))
      throw Error('Open the matching project workspace to save this SOP')
    if (projectId && current.closed) throw Error('Project is closed')
    const body = doc ? doc.body : emptyBody(args.title.trim())
    const previous = JSON.stringify(body)
    if (args.title) body.title = args.title.trim()
    if (args.goal) body.sections[1] = args.goal
    if (args.text) body.sections[9] = args.text
    if (args.deliverable) body.sections[10] = args.deliverable
    if (doc && projectId === doc.file?.projectId && JSON.stringify(body) === previous)
      return { entity: 'protocol', id, revision, updated: doc.updated, file: doc.file, code: body.code }
    const result = await protocols.saveFromTool(
      new Request('http://localhost' + protocols.route.path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ op: 'save', id, revision, body }),
      }), projectId,
    )
    if (result.status === 409) throw Error('SOP revision or file conflict. Stop and report. Do not create a copy.')
    if (result.status === 413) throw Error('SOP exceeds the document size limit')
    if (!result.ok) throw Error('Invalid SOP')
    const saved = await result.json()
    search = undefined
    version = randomUUID()
    return { entity: 'protocol', ...saved }
  }
  function mutate(action, args, session) {
    writable(session)
    const { entity, title, text, date, start, end } = args
    const projectId = args.projectId
    const undo = []
    let output
    if (
      entity === 'experiment' &&
      (action === 'create' || start !== undefined || end !== undefined) &&
      !validRange({ start, end, allDay: false })
    )
      throw Error('Ask the user for both start and end in local YYYY-MM-DDTHH:mm. End must be after start.')
    const id = action === 'create' ? randomUUID() : args.id
    const time = Date.now()
    const read = (key) => JSON.parse(db.read(key) ?? 'null')
    const creating = action === 'create'
    if (!id || (creating && !title?.trim())) throw Error('Missing id or title')
    const key =
      entity === 'project' ? projectKey + id : entity === 'experiment' ? experimentKey + id : keys.todoKey
    let data = read(key)
    if (entity === 'todo') {
      const items = data ?? []
      const current = items.find((t) => t.id === id && t.ownerId === ownerId)
      if (!creating && !current) throw Error('Unknown todo')
      if (
        (creating || date !== undefined) &&
        (!/^\d{4}-\d\d-\d\d$/.test(date) || new Date(date).toISOString().slice(0, 10) !== date)
      )
        throw Error('Expected YYYY-MM-DD')
      const item = { ...current, id, ownerId, title: title ?? current.title, date: date ?? current.date }
      data = creating ? [item, ...items] : items.map((t) => (t === current ? item : t))
    } else {
      if (!creating && data?.ownerId !== ownerId) throw Error('Unknown record')
      if (creating && entity === 'project') {
        return createProject({
          id,
          ownerId,
          name: title.trim(),
          code: args.code,
          path: '',
          intro: text ?? '',
          updated: time,
          history: [{ ownerId, stage: 'planning', time, files: [], evidence: [], conclusion: '' }],
        }).then(({ code }) => ({ entity, id, code }))
      }
      if (creating && entity === 'experiment') {
        const project = read(projectKey + projectId)
        if (!project?.id || isClosed(project.history.at(-1).stage))
          throw Error('Select an open local project')
        data = newExperiment(projectId, title, text, id)
      } else if (title !== undefined) data.name = title
      if (entity === 'experiment') {
        if (start) Object.assign(data, { start, end })
        for (const field of ['goal', 'plan', 'deliverable']) {
          if (args[field] !== undefined) data[field] = args[field].trim()
        }
      }
      if (entity === 'experiment') {
        if (args.status === 3 && data.status !== 3 && !(args.report ?? data.report).trim())
          throw Error('A non-empty experiment report is required to complete. Supply report or save it first.')
        const changes = []
        if (args.protocolId) {
          if (sopLocked(data)) throw Error('SOP is read-only on completed or stopped experiments')
          const doc = protocols.library().docs.find((d) => d.id === args.protocolId && !d.archived)
          if (!doc) throw Error('Select an active personal SOP by id')
          data.sop = sopSnapshot(doc)
          changes.push('SOP ' + doc.body.title + ' v' + doc.revision)
        }
        if (args.status !== undefined && data.status !== args.status) {
          data.status = args.status
          data.completedOn = data.status === 3 ? localDate(new Date(time)) : undefined
          changes.push(['方案设计', '湿实验', '报告整理', '已完成', '已终止'][data.status])
        }
        if (args.progress !== undefined || (data.status === 3 && args.status === 3)) {
          data.progress = data.status === 3 ? 100 : args.progress
          changes.push(data.progress + '%')
        }
        if (args.report) {
          data.report = args.report
          changes.push('更新报告')
        }
        if (args.output || args.files) {
          const project = read(projectKey + data.project)
          const registry = workspaces?.registry()
          if (!project?.workspaceId || workspaceFor(session, workspaces)?.id !== project.workspaceId)
            throw Error('Open the experiment workspace first')
          const files = new Set(data.files)
          if (args.files) {
            for (const path of args.files) {
              if (!managedPath(path)) throw Error('Unknown output in this project: ' + path)
              files.add(path)
            }
          }
          if (args.output) {
            output = writeOutput(project, registry, data.code, args.output, undo)
            files.add(output)
          }
          if (files.size !== data.files.length)
            changes.push('关联文件 ' + [...files].slice(data.files.length).join('、'))
          data.files = [...files]
        }
        if (changes.length) data.events.push({ time, ownerId, text: changes.join(' · ') })
      }
      if (action === 'append_log') {
        const requestId = args.requestId
        const prior = requestId && data.logs.find((entry) => entry.requestId === requestId)
        if (prior) {
          if (prior.text !== text) throw Error('Log requestId conflict. Stop and check the existing log.')
          return { entity, id, duplicate: true }
        }
        data.logs.unshift({ time, ownerId, text, ...(requestId && { requestId }) })
        data.events.push({ time, ownerId, text: '追加日志' })
      } else if (text !== undefined) data[entity === 'project' ? 'intro' : 'summary'] = text
      data.updated = time
    }
    let saved
    try {
      saved = write({ [key]: JSON.stringify(data) }).saved
    } catch (error) {
      for (const rollback of undo) rollback()
      throw error
    }
    version = randomUUID()
    if (creating && entity === 'experiment') return { entity, id, code: JSON.parse(saved[key]).code }
    return { entity, id, output }
  }
  function reserved() {
    return { projects: retiredCodes(protocols.open(), 'project'), designs: db.reservedDesigns() }
  }
  return {
    saveProtocol,
    readOutput(experiment, path, session) {
      const project = JSON.parse(db.read(projectKey + experiment.project) ?? 'null')
      if (
        !project?.workspaceId ||
        workspaceFor(session, workspaces)?.id !== project.workspaceId ||
        !experiment.files.includes(path)
      )
        throw Error('Select a linked output in this workspace')
      const file = outputs(protocols.open(), project, workspaces.registry()).find((f) => f.path === path)
      if (!file) throw Error('Output not found')
      return file
    },
    lookup,
    mutate,
    ...designs,
    invalidate() {
      search = undefined
    },
    route: {
      path: '/api/transo-experiment-tracker/data',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      async fetch(request) {
        const reply = (data, status = 200) =>
          Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
        try {
          if (request.method === 'GET') {
            refreshDesigns()
            return reply({ version })
          }
          if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({}, 415)
          const { op, rows, query, entity, id, expected, project, deletion, knownVersion, includeDocuments, path } = await request.json()
          if (['outputs', 'directory', 'file'].includes(op) && typeof project === 'string') {
            const p = JSON.parse(db.read(projectKey + project) ?? 'null')
            if (!p || p.ownerId !== ownerId) return reply({}, 404)
            const registry = workspaces?.registry()
            if (op === 'file') return await directoryFile(rootFor(p, registry), path)
            if (op === 'directory') {
              const docs = outputs(protocols.open(), p, registry, false, true)
              const documents = new Map(docs.filter(d => d.divergent !== undefined).map(d =>
                [d.path, { divergent: d.divergent, text: d.text }]))
              return reply(await directoryIndex(rootFor(p, registry), documents))
            }
            return reply(outputs(protocols.open(), p, workspaces?.registry(), true, includeDocuments === true))
          }
          if (op === 'addDemoProject' || op === 'addExamples') {
            if (op === 'addDemoProject') await importDemo(db, workspaces)
            else db.write(exampleRows(dirname(protocols.open().location()), rows, db), false, undefined, true)
            search = undefined
            version = randomUUID()
            refreshDesigns()
            return reply({ rows: db.snapshot(lastDesigns), reserved: reserved(), version })
          }
          if (op === 'deleteExperiment' && deletion) {
            const result = deleteExperiment(protocols.open(), deletion, workspaces?.registry())
            search = undefined
            version = randomUUID()
            return reply({ rows: db.snapshot(), reserved: reserved(), version, result })
          }
          if (op === 'createProject') return reply(await createProject(project))
          if (op === 'snapshot' || op === 'import') {
            const skipped = op === 'import' ? write(rows, true).skipped : []
            refreshDesigns()
            if (op === 'snapshot' && knownVersion === version) return reply({ version })
            if (db.migrationFailed()) skipped.push(keys.designKey)
            return reply({
              rows: db.snapshot(lastDesigns),
              reserved: reserved(),
              designRoot: dirname(protocols.open().location()),
              version,
              imported: db.imported(),
              skipped,
            })
          }
          if (op === 'timers') return reply({ raw: db.read(keys.timerKey) })
          if (op === 'search' && typeof query === 'string')
            return reply(
              lookup(query, entity, typeof id === 'string' ? id : undefined)
                .slice(0, 100)
                .map((d) => d.summary),
            )
          if (op === 'save') {
            const result = write(rows, false, expected)
            if (keys.designKey in rows) result.reserved = reserved()
            return reply(result)
          }
          return reply({}, 400)
        } catch (e) {
          if (e.message.startsWith('Unknown output in this project:')) return reply({ error: 'unknown-output' }, 422)
          if (['duplicate-code', 'sequence-full', 'schedule'].includes(e.message))
            return reply({ error: e.message }, 422)
          if (e.message === 'workspace') return reply({ error: 'workspace' }, 503)
          if (e.message === 'document-conflict') return reply({ error: e.message }, 422)
          if (e.message === 'conflict') return reply({ error: 'conflict' }, 409)
          return reply({ error: 'storage' }, e.message === 'invalid' ? 400 : 500)
        }
      },
    },
  }
}
