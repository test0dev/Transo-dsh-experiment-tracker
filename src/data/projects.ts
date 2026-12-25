import { localOwner, type Owned } from './identity.ts'

/** 项目阶段，包括筹备中、进行中、结题中、已结题和已终止。 */
export type Stage = 'planning' | 'running' | 'review' | 'completed' | 'stopped'

/** 项目的一次阶段记录，保存当时的结论及其依据。 */
export type ProjectResult = Owned & {
  stage: Stage
  conclusion: string
  /** 作为依据的 Experiment.id 列表，实验须属于本项目。 */
  evidence: string[]
  /** 本地文件路径，共享前需解析为附件 ID。 */
  files: string[]
  /** 记录时间，Unix 毫秒。 */
  time: number
}

/** 实验项目。项目页、设置及各模块的项目选择器共用此数据。 */
export type Project = Owned & {
  code?: string
  id: string
  name: string
  /** 项目在本机的目录路径。 */
  path: string
  /** DSH 工作区的稳定标识，旧项目和示例项目可为空。 */
  workspaceId?: string
  /** 业务成员姓名，不用于授予访问权限。 */
  memberNames?: string[]
  intro: string
  /** 最近更新时间，Unix 毫秒。 */
  updated: number
  /** 从人员名单选择的负责人姓名，共享时解析为 Person.id。 */
  responsible?: string
  /** 按追加顺序保存的阶段记录，最后一条代表当前阶段。 */
  history: ProjectResult[]
}

export function projectLabel(project: Pick<Project, 'name' | 'code'>) {
  return project.code ? project.name + ' · ' + project.code : project.name
}

/** 某个实验阶段的材料需求量和备齐状态。 */
export type Allocation = { qty: number; ready: boolean }

/** 实验材料计划。备齐状态仅用于计划跟踪，不会扣减库存。 */
export type Material = {
  name: string
  code: string
  unit: string
  locationText: string
  /** 与 Experiment.phases 按下标对应，null 表示该阶段未安排此材料。 */
  allocations: (Allocation | null)[]
}

/** 项目下的单项实验，包含计划、执行记录和报告。 */
export type Experiment = Owned & {
  code?: string
  goal: string
  deliverable: string
  phases: string[]
  materials: Material[]
  id: string
  /** 所属项目的 Project.id。 */
  project: string
  name: string
  /** 最近更新时间，Unix 毫秒。 */
  updated: number
  /** 0 方案设计，1 湿实验，2 报告整理，3 已完成，4 已终止。 */
  status: number
  /** 完成百分比，取值 0 至 100。 */
  progress: number
  summary: string
  /** 实际完成日期，与计划结束日期分开保存。 */
  completedOn?: string
  /** 本地计划开始时间 YYYY-MM-DDTHH:mm，兼容旧版日期。 */
  start: string
  /** 本地计划结束时间。旧版仅日期时包含当天。 */
  end: string
  sop?: { id: string; revision: number; body: import('./protocol/model.ts').Body }
  plan: string
  report: string
  /** 关联的本地文件路径。 */
  files: string[]
  /** 手动填写的实验日志。 */
  logs: Entry[]
  /** 实验变更时间线。 */
  events: Entry[]
}

/** 实验记录中的图片引用及其显示名称。 */
export type Picture = { src: string; name: string }

/** 实验日志或时间线中的一条记录，随实验保存。 */
export type Entry = Owned & {
  requestId?: string
  /** 记录时间，Unix 毫秒。 */
  time: number
  text: string
  pictures?: Picture[]
}

/** 共享附件元数据，按所属项目控制访问。 */
export type Attachment = {
  id: string
  projectId: string
  name: string
  mediaType: string
  /** 文件大小，单位为字节。 */
  bytes: number
  /** 文件内容在对象存储中的标识。 */
  objectId: string
}

export function sopSnapshot({ id, revision, body }: NonNullable<Experiment['sop']>) {
  return { id, revision, body }
}

export const sopLocked = (experiment: Pick<Experiment, 'status'>) => experiment.status >= 3

export const isClosed = (stage: Stage) => stage === 'completed' || stage === 'stopped'

export function newExperiment(
  project: string,
  name: string,
  summary = '',
  id: string = crypto.randomUUID(),
): Experiment {
  return {
    id,
    project,
    ownerId: localOwner.id,
    name: name.trim(),
    summary,
    updated: Date.now(),
    status: 0,
    progress: 0,
    start: '',
    end: '',
    plan: '',
    report: '',
    goal: '',
    deliverable: '',
    phases: ['Plan'],
    materials: [],
    logs: [],
    events: [],
    files: [],
  }
}

export function suggestProjectCode(taken: (code: string) => boolean) {
  const size = 26 ** 4
  const start = Math.floor(Math.random() * size)
  for (let i = 0; i < size; i++) {
    const n = (start + i) % size
    const code = [3, 2, 1, 0].map((k) => String.fromCharCode(65 + (Math.floor(n / 26 ** k) % 26))).join('')
    if (!taken(code)) return code
  }
  throw Error('No project codes left')
}
