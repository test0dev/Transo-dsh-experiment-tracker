import { realpathSync } from 'node:fs'
import { basename, isAbsolute } from 'node:path'
import { temporaryDesign } from './designFiles.js'
import { defaults, make } from '../data/designFactory.ts'
import { sizes, parseDesigns } from '../data/designValidation.ts'
import { designExtensions } from '../data/designFile.ts'
import { nextCode } from '../data/designCode.ts'
import { localOwner } from '../data/identity.ts'
import { isClosed } from '../data/projects.ts'
import { restoreProjects } from '../data/projectStore.ts'
import { designKey, experimentPrefix } from '../data/keys.ts'

export const designKind = { type: 'string', enum: designExtensions }
const names = { type: 'array', items: { type: 'string' } }
const readingList = {
  type: 'array',
  items: {
    type: 'object',
    required: ['metric', 'value'],
    properties: {
      metric: { type: 'string' },
      value: { type: 'number' },
      unit: { type: 'string' },
    },
  },
}
export const designProperties = {
  kind: designKind,
  rows: { type: 'integer' },
  cols: { type: 'integer' },
  notes: { type: 'string' },
  labels: { type: 'array', items: { type: 'object' } },
  marks: { type: 'array', items: { type: 'integer' } },
  rowNames: names,
  colNames: names,
  plate: { type: 'object' },
  wells: {
    type: 'object',
    description:
      'Plate wells keyed by zero-based row-major index. Each well may include readings: [{metric: string, value: number, unit?: string}]. Updates merge by well index. A supplied readings array replaces that well’s readings.',
    additionalProperties: {
      type: 'object',
      properties: {
        readings: readingList,
      },
    },
  },
  readings: {
    type: 'object',
    description:
      'Gel and flow only. Zero-based row-major index to reading list. Gel: scale row × lane, excluding Marker/Ladder lanes. Flow: sample × test. Omit missing measurements. Updates replace only supplied cells, [] clears one cell.',
    additionalProperties: readingList,
  },
  wellLabelMode: { type: 'boolean' },
  gel: { type: 'object' },
}
const fields = Object.keys(designProperties)
const example = (kind) => {
  const design = make(kind, '示例', true, defaults[kind], true)
  if (kind === 'gel' || kind === 'flow') design.readings = {}
  return Object.fromEntries(fields.filter((k) => k in design).map((k) => [k, design[k]]))
}
const summary = ({ id, code, name }) => ({ id, code, name })
const scope = (file) => (file?.experimentId ? 'experiment' : file?.projectId ? 'project' : 'library')
export function designLocation(d) {
  return { scope: scope(d.file), ...d.file }
}

// Resolve the calling session only. Never infer a project from list order or model-supplied paths.
export function workspaceFor(session, workspaces) {
  if (!session) return
  const directory = workspaces?.directory?.()
  if (directory?.host(session)) return
  const id = session.id ?? session.header?.id
  const cwd = directory?.get(session) ?? session.header?.cwd
  const all = workspaces?.registry()?.list() ?? []
  const bound = id && all.find((w) => w.sessionIds?.includes(id))
  if (!cwd) return bound
  if (!isAbsolute(cwd)) return
  let root
  try {
    root = realpathSync(cwd)
  } catch {
    return
  }
  if (bound && !directory) return bound.path === root ? bound : undefined
  return all.find((w) => w.path === root) ?? { path: root, title: basename(root) }
}

export function designTools(db, workspaces, write) {
  function current(session) {
    const workspace = workspaceFor(session, workspaces)
    if (!workspace) return {}
    if (!workspace.id) return { workspace }
    const records = db.snapshot(null)
    const projects = restoreProjects(new Map(Object.entries(records)), [])
    const project = projects.find((p) => p.workspaceId === workspace.id && p.ownerId === localOwner.id)
    if (project) records[designKey] = db.read(designKey)
    return { workspace, project, records }
  }

  function context(session, kind) {
    const { workspace, project, records } = current(session)
    const result = {
      workspace: workspace ? { id: workspace.id, title: workspace.title } : null,
      project: project ? { ...summary(project), closed: isClosed(project.history.at(-1).stage) } : null,
      protocolDirectory: project ? 'protocols/' : null,
      designDirectory: project ? 'designs/' : workspace ? 'tmp/' : null,
      operator: { id: localOwner.id, name: localOwner.name || '我' },
      capabilities: {
        write: ['protocol', 'project', 'experiment', 'todo', 'design', 'experiment log'],
        read: [
          'sample',
          'equipment',
          'material',
          'batch',
          'care',
          'rack',
          'appointment',
          'timer',
          'marker',
        ],
        designs: designExtensions,
        workflow: 'Project SOPs are Markdown files in protocols/. Report the returned file.path. Update SOP by id and current revision. Stop on error, never duplicate. Create protocol with title and text, pin protocolId on experiment. On resume read logs, files and report first. Use stable requestId for each log. Update with output {folder:raw|analysis,name,text}, files (linked relative paths), status 0-4, progress 0-100 and report. Completion requires report and sets progress to 100. Read a linked text output via experiment_get(entity=experiment,id,file).',
      },
      ...(kind && {
        example: example(kind),
        sizes: sizes[kind],
        createDesign:
          'experiment_create({entity:"design", title, design, experimentId?}). Use the returned experiment id for linked designs. All readings belong inside design. Never use Shell.',
      }),
    }
    if (!project)
      return {
        ...result,
        guidance: workspace
          ? '独立设计使用 experiment_create 写入当前工作区 tmp/，无需绑定项目或提权。'
          : '无法确认当前工作区，请切换工作区。不要搜索本机目录或提权。',
      }
    const experiments = Object.entries(records)
      .filter(([key]) => key.startsWith(experimentPrefix))
      .map(([, raw]) => JSON.parse(raw))
      .filter((e) => e.project === project.id)
    const designs = JSON.parse(records[designKey] ?? '[]').filter(
      (d) => d.ownerId === localOwner.id && d.file?.projectId === project.id,
    )
    return {
      ...result,
      experimentCount: experiments.length,
      experiments: experiments.slice(0, 12).map(summary),
      designCount: designs.length,
      designs: designs.slice(0, 12).map((d) => ({ ...summary(d), kind: d.kind, file: designLocation(d) })),
    }
  }

  function saveDesign(action, args, session) {
    if (session && workspaces?.policy?.()?.resolve({ session }).mode === 'read-only')
      throw Error('当前会话只读，无法写入设计。')
    const { workspace, project, records } = current(session)
    const creating = action === 'create'
    const temporary = workspace && !project && creating && !args.projectId && !args.experimentId
    if (!temporary && (!project || (args.projectId && ![project.id, project.code].includes(args.projectId))))
      throw Error('请用 experiment_context 核对当前项目并切换到对应工作区，不要搜索本机目录。')
    if (project && isClosed(project.history.at(-1).stage)) throw Error('项目已关闭，无法写入设计。')
    const raw = temporary ? null : (records[designKey] ?? null)
    const items = JSON.parse(raw ?? '[]')
    if (new Set(items.map((d) => d.code)).size !== items.length)
      throw Error('设计编号重复，请在数据维护中核对后重试。')
    const patch = args.design ?? {}
    const old = creating ? undefined : items.find((d) => d.id === args.id)
    if (
      !creating &&
      (!old ||
        old.ownerId !== localOwner.id ||
        old.file?.projectId !== project.id ||
        !designExtensions.includes(old.kind))
    )
      throw Error('只能修改当前项目中的设计。请用 experiment_context 核对设计 ID。')
    const kind = patch.kind ?? old?.kind
    if (
      !designExtensions.includes(kind) ||
      (old && old.kind !== kind) ||
      Object.keys(patch).some((k) => !fields.includes(k))
    )
      throw Error('请指定 plate、gel 或 flow。不可修改类型、路径、编号或归属。')
    const experimentId = args.experimentId ?? old?.file?.experimentId
    if (experimentId) {
      const e = JSON.parse(records[experimentPrefix + experimentId] ?? 'null')
      if (e?.project !== project.id) throw Error('实验不属于当前项目或已删除。')
    }
    const size = sizes[kind].findIndex(([rows, cols]) => rows === patch.rows && cols === patch.cols)
    if (creating && (patch.rows !== undefined || patch.cols !== undefined) && size < 0)
      throw Error('请使用 experiment_context 返回的 sizes 中的行列组合。')
    const base = old ?? make(kind, args.title.trim(), true, size < 0 ? defaults[kind] : size)
    const d = {
      ...base,
      ...patch,
      name: args.title?.trim() ?? base.name,
      updated: Date.now(),
      code: old?.code ?? nextCode(kind, [...items, ...db.reservedDesigns()]),
      file: old?.file ?? { projectId: project?.id, experimentId },
    }
    try {
      if (
        !d.labels.length ||
        (kind !== 'plate' && (patch.plate || patch.wells || patch.wellLabelMode !== undefined))
      )
        throw Error()
      for (const [k, value] of Object.entries(patch)) {
        const type = designProperties[k].type
        if (type === 'object' && (!value || typeof value !== 'object' || Array.isArray(value))) throw Error()
        if (type === 'boolean' && typeof value !== 'boolean') throw Error()
      }
      if (old && patch.wells && old.rows === d.rows && old.cols === d.cols) {
        d.wells = { ...old.wells }
        for (const [index, well] of Object.entries(patch.wells)) {
          if (!/^\d+$/.test(index) || !well || typeof well !== 'object' || Array.isArray(well)) throw Error()
          d.wells[index] = { ...old.wells?.[index], ...well }
        }
      }
      if (old?.readings) {
        const resized = old.rows !== d.rows || old.cols !== d.cols
        if (resized && !patch.readings && Object.keys(old.readings).length) throw Error()
        if (!resized && patch.readings) d.readings = { ...old.readings, ...patch.readings }
      }
      parseDesigns(JSON.stringify([d]))
      if (d.readings) {
        d.readings = Object.fromEntries(Object.entries(d.readings).filter(([, items]) => items.length))
        if (!Object.keys(d.readings).length) delete d.readings
      }
    } catch {
      throw Error(
        '设计格式错误。请用 experiment_context 获取同类示例，核对行列、分组和读数索引。调整网格尺寸时请提交重新定位的全部读数。',
      )
    }
    if (temporary) {
      const file = temporaryDesign(workspace.path, d)
      return { entity: 'design', ...summary(d), kind, file, verified: true, indexed: false }
    }
    const next = creating ? [...items, d] : items.map((item) => (item.id === d.id ? d : item))
    try {
      write({ [designKey]: JSON.stringify(next) }, false, raw)
    } catch (err) {
      throw Error(
        err.message === 'conflict'
          ? '设计已变更或目录不可用，请重新获取上下文并核对记录。'
          : '设计保存失败，请检查格式及工作区写入权限。不要通过 Shell 重试。',
      )
    }
    const saved = JSON.parse(db.read(designKey) ?? '[]').find((item) => item.id === d.id)
    if (
      !saved ||
      saved.kind !== kind ||
      saved.file?.projectId !== project.id ||
      saved.file.experimentId !== experimentId
    )
      throw Error('设计写入后未通过回读校验。请先核对设计库，避免重复创建。')
    const cells =
      kind === 'plate'
        ? Object.values(saved.wells ?? {}).map((w) => w.readings)
        : Object.values(saved.readings ?? {})
    return {
      entity: 'design',
      ...summary(saved),
      kind,
      file: designLocation(saved),
      verified: true,
      rows: saved.rows,
      cols: saved.cols,
      measuredCells: cells.filter((list) => list?.length).length,
    }
  }
  return { context, saveDesign }
}
