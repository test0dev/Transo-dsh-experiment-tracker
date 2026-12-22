import type { Entities, ServerEntity } from './catalog.ts'
import type { Project, ProjectResult, Experiment, Entry } from './projects.ts'
import type { RecordItem } from './care.ts'
import type { Owned } from './identity.ts'

// Payloads for a future shared service. Local paths, blob URLs, member lists and
// local display preferences must not cross the workspace boundary.
/** 共享的项目阶段记录，使用作者和附件 ID。 */
type SharedResult = Pick<ProjectResult, 'stage' | 'conclusion' | 'time' | 'evidence'> & {
  authorId: string
  attachmentIds: string[]
}

/** 共享项目数据，排除本机目录路径。 */
export type SharedProject = Pick<Project, 'id' | 'name' | 'intro'> & {
  /** 业务负责人的 Person.id。 */
  responsibleId?: string
  history: SharedResult[]
}

/** 共享实验日志或事件，使用独立记录 ID 和附件引用。 */
type SharedEntry = Pick<Entry, 'time' | 'text'> & { id: string; authorId: string; attachmentIds: string[] }

/** 共享实验数据，项目和文件均通过 ID 关联。 */
export type SharedExperiment = Omit<
  Experiment,
  keyof Owned | 'project' | 'logs' | 'events' | 'files' | 'updated'
> & {
  projectId: string
  responsibleId?: string
  logs: SharedEntry[]
  events: SharedEntry[]
  attachmentIds: string[]
}

/** 共享动物或细胞档案，架位和坐标成对出现。 */
type SharedCare = Omit<RecordItem, 'responsible' | 'project' | 'rack' | 'slot'> & {
  responsibleId?: string
  projectId?: string
  /** 未分配位置时省略整个字段。 */
  placement?: { rackId: string; slot: string }
}

/** 本地模型转为共享模型时需要替换的实体结构。 */
type Overrides = {
  projects: SharedProject
  experiments: SharedExperiment
  careRecords: SharedCare
  racks: Entities['racks'] & { code: string }
  designs: Omit<Entities['designs'], keyof Owned | 'pinned' | 'updated'>
  templates: Omit<Entities['templates'], 'ownerId'>
  samples: Entities['samples'] & { responsibleId?: string }
  equipment: Entities['equipment'] & { responsibleId?: string }
  members: Pick<Entities['members'], 'id' | 'name'>
}

/** 按实体名取得共享记录的业务内容。 */
export type SharedPayload<K extends ServerEntity> = K extends keyof Overrides ? Overrides[K] : Entities[K]

/** 共享记录的统一外层结构，包含工作区、版本及审计信息。 */
export type SharedRecord<K extends ServerEntity> = {
  workspaceId: string
  entity: K
  id: string
  /** 用于识别并发修改的记录版本号。 */
  revision: number
  createdBy: string
  updatedBy: string
  updatedAt: string
  archivedAt?: string
  /** 与 entity 类型对应的业务数据。 */
  data: SharedPayload<K>
}

// Project file selections and local names require explicit resolution before sharing.
// Evidence is resolved against experiments already authorized in this workspace.
export function projectPayload(
  project: Project,
  experiments: readonly Pick<Experiment, 'id' | 'project'>[],
  resolve: {
    person: (name: string) => string | undefined
    attachment: (path: string) => string | undefined
    member: (owner: string) => string | undefined
  },
): SharedProject {
  const ids = new Set(experiments.filter((e) => e.project === project.id).map((e) => e.id))
  function required(id: string | undefined) {
    if (!id?.trim()) throw Error('Unresolved reference')
    return id
  }
  if (!project.history.length) throw Error('Missing project history')
  return {
    id: project.id,
    name: project.name,
    intro: project.intro,
    ...(project.responsible ? { responsibleId: required(resolve.person(project.responsible)) } : {}),
    history: project.history.map((r) => {
      if (!r.evidence.every((id) => ids.has(id))) throw Error('Invalid project evidence')
      return {
        authorId: required(resolve.member(r.ownerId)),
        time: r.time,
        stage: r.stage,
        conclusion: r.conclusion,
        evidence: [...r.evidence],
        attachmentIds: r.files.map((path) => required(resolve.attachment(path))),
      }
    }),
  }
}
