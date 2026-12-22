import type { Member, Membership, Person, ProjectGrant, Workspace } from './identity.ts'
import type { Project, Experiment, Attachment } from './projects.ts'
import type { Appointment, Todo, Timer, ScheduleItem, BriefItem, CalendarState } from './planning.ts'
import type { Design, GelTemplate } from './design.ts'
import type { Rack, RecordItem } from './care.ts'
import type { Cache, Directory, Preferences } from './local.ts'
import type * as Lab from './lab.ts'

/** 实体目录。每个键对应一条记录的类型，日志、条带等嵌套数据随父记录保存。 */
export interface Entities {
  /** 工作区。共享数据和成员授权的隔离范围。 */
  workspaces: Workspace
  /** 登录成员。访问判断使用稳定的成员 ID，姓名仅用于显示。 */
  members: Member
  /** 工作区成员资格。停用后，该成员的项目授权也不再生效。 */
  memberships: Membership
  /** 单个项目的成员授权，与工作区权限取交集。 */
  projectGrants: ProjectGrant
  /** 设置中的人员档案。可担任业务负责人，无需拥有登录账号。 */
  people: Person
  /** 共享附件元数据，按所属项目控制访问。 */
  attachments: Attachment
  /** 实验项目。项目页、设置及各模块的项目选择器共用此数据。 */
  projects: Project
  /** 项目下的单项实验，包含计划、执行记录和报告。 */
  experiments: Experiment
  /** 设计库中的一份设计，所有类型共用网格与分组。 */
  designs: Design
  /** 电泳标准品模板，逐条保存条带数值、颜色和高亮状态。 */
  templates: GelTemplate
  /** 空间管理中的动物笼架或细胞培养架，行列数决定架位范围。 */
  racks: Rack
  /** 带变更历史的完整饲养或培养档案，最近变更排在前面。 */
  careRecords: RecordItem
  /** 样本台账，跟踪来源、归属项目、存放位置及流转状态。 */
  samples: Lab.Sample
  /** 样本存储树中的冰箱、柜、架或具体位置。 */
  storageNodes: Lab.StorageNode
  /** 设备台账，关联当前使用或维护记录。 */
  equipment: Lab.Equipment
  /** 设备预约，记录计划时段和预约状态。 */
  reservations: Lab.Reservation
  /** 设备实际使用记录，可追溯预约、项目和所用样本。 */
  usage: Lab.Usage
  /** 设备的一次维护，记录起止时间、处理结果与费用。 */
  maintenance: Lab.Maintenance
  /** 库存物料主档，同一物料可有多个批次。 */
  materials: Lab.Material
  /** 同一物料的一批实物，单独记录批号、效期和余量。 */
  batches: Lab.Batch
  /** 一次库存变动，同时保留原始输入与换算后的账面数量。 */
  stockTransactions: Lab.StockTx
  /** 领用审批单，记录申请数量、审批结果与对应的出库流水。 */
  approvals: Lab.Approval
  /** 台账操作流水，记录状态或位置变更前后的值。 */
  labEvents: Lab.LabEvent
  /** 按样本类型和业务对象组织的自定义字段配置。 */
  customFields: Lab.CustomFieldsConfig
  /** 库存预警设置。 */
  alerts: Lab.AlertConfig
  /** 可按名称复用的样本筛选条件，查询时读取最新记录。 */
  savedViews: Lab.SavedView
  /** 个人日程。可关联项目，仍按个人数据保存。 */
  appointments: Appointment
  /** 今日面板中的个人待办，可关联实验。 */
  todos: Todo
  /** 一只计时器的运行状态与本轮通知记录。 */
  timers: Timer
  /** 本机界面偏好和新计时器的默认值。 */
  preferences: Preferences
  /** 本地项目目录与文件清单。 */
  directories: Directory
  /** 节假日年度缓存，记录上次检查日期以避免重复请求。 */
  holidays: Cache
  /** 本机记住的日历位置与筛选条件。 */
  calendarState: CalendarState
  /** 日历展示项，由项目周期、实验计划或个人日程生成。 */
  schedule: ScheduleItem
  /** 今日面板的摘要项，按需附带待办或计时器供直接操作。 */
  brief: BriefItem
}

/** 实体名称，供存储策略和关联表共用。 */
export type Entity = keyof Entities

/** 当前数据来源，planned 表示尚未接入。 */
type Current = 'planned' | 'memory' | 'localStorage' | 'lab' | 'derived'

/** 访问控制范围，linked 表示根据记录是否关联项目确定权限。 */
type Scope = 'workspace' | 'project' | 'linked' | 'private' | 'device' | 'derived'

/** 单类实体的存储与权限策略。 */
type Policy = {
  /** 当前实现从何处读取数据。 */
  current: Current
  /** 协作模式下由谁维护权威数据，derived 表示按需计算。 */
  authority: 'server' | 'local' | 'derived'
  /** 读取或写入时适用的权限范围。 */
  scope: Scope
}
const lab = { current: 'lab', authority: 'server', scope: 'workspace' } as const
const linked = { ...lab, scope: 'linked' } as const
const shared = { current: 'localStorage', authority: 'server', scope: 'workspace' } as const
const identity = { ...shared, current: 'planned' } as const
const personal = { current: 'localStorage', authority: 'local', scope: 'private' } as const
const device = { ...personal, scope: 'device' } as const
const derived = { current: 'derived', authority: 'derived', scope: 'derived' } as const

// authority is the collaboration target. Nothing here initiates a network transfer.
export const catalog = {
  workspaces: identity,
  members: { ...identity, current: 'memory' },
  memberships: identity,
  projectGrants: { ...identity, scope: 'project' },
  attachments: { ...identity, scope: 'project' },
  people: lab,
  projects: { ...shared, scope: 'project' },
  experiments: { ...identity, current: 'memory', scope: 'project' },
  designs: shared,
  templates: shared,
  racks: shared,
  careRecords: { ...shared, scope: 'linked' },
  samples: linked,
  storageNodes: lab,
  equipment: lab,
  reservations: linked,
  usage: linked,
  maintenance: lab,
  materials: lab,
  batches: lab,
  stockTransactions: linked,
  approvals: linked,
  labEvents: linked,
  customFields: lab,
  alerts: lab,
  savedViews: lab,
  appointments: personal,
  todos: personal,
  timers: personal,
  preferences: device,
  holidays: device,
  directories: { ...device, current: 'memory' },
  calendarState: { ...device, current: 'memory' },
  schedule: derived,
  brief: derived,
} as const satisfies Record<Entity, Policy>

/** 协作模式下计划交由服务端维护的实体名。 */
export type ServerEntity = {
  [K in Entity]: (typeof catalog)[K]['authority'] extends 'server' ? K : never
}[Entity]
