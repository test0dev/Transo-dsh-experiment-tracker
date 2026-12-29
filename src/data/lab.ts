// Lab 0.1.x record contract, adapted from Transo Lab (MIT, licenses/lab-materials-LICENSE.txt).
// The Lab command service remains the writer for these records.
export const responsibleKey = 'trackerResponsible'

/** 本机 Lab 的人员姓名列表，供负责人选择器读取。 */
export type PeopleConfig = { people: string[] }

/** 样本流转状态，覆盖登记、在库、领用、运输、归还和废弃。 */
export type SampleStatus = 'registered' | 'in_stock' | 'dispensed' | 'in_transit' | 'returned' | 'discarded'

/** 设备状态，区分可用、使用中、维护中和退役。 */
export type EquipmentStatus = 'available' | 'in_use' | 'maintenance' | 'retired'

/** 样本存储层级中的节点类别。 */
export type StorageKind = 'fridge' | 'cabinet' | 'shelf' | 'position'

/** Lab 台账记录共有的标识和审计字段。 */
export interface LabRecord {
  id: string
  createdAt: string
  updatedAt: string
  /** 创建时记录的操作人。 */
  createdBy: string
}

/** 台账操作流水，记录状态或位置变更前后的值。 */
export interface LabEvent {
  id: string
  ts: string
  /** 与 entityId 配合定位被操作的业务对象。 */
  entity: string
  entityId: string
  action: string
  operator: string
  fromStatus?: string
  toStatus?: string
  fromLocation?: string
  toLocation?: string
  note?: string
  /** 不同业务动作附带的明细。 */
  data?: Record<string, unknown>
}

/** 样本存储树中的冰箱、柜、架或具体位置。 */
export interface StorageNode {
  id: string
  /** 上一级 StorageNode.id，根节点为 null。 */
  parentId: string | null
  kind: StorageKind
  name: string
  capacity?: number
  note?: string
}

/** 自定义字段的输入类型。 */
export type FieldType = 'text' | 'number' | 'date' | 'select' | 'bool'

/** 自定义字段定义，描述输入方式和校验要求。 */
export interface FieldDef {
  /** 业务记录 fields 中保存此字段值的键。 */
  key: string
  label: string
  type: FieldType
  required?: boolean
  /** 下拉选择字段的候选值。 */
  options?: string[]
  unit?: string
}

/** 一种样本的显示信息和专属字段定义。 */
export interface SampleTypeDef {
  label: string
  icon?: string
  fields: FieldDef[]
}

/** 按样本类型和业务对象组织的自定义字段配置。 */
export interface CustomFieldsConfig {
  sampleTypes: Record<string, SampleTypeDef>
  material: FieldDef[]
  batch: FieldDef[]
  document: FieldDef[]
  equipment: FieldDef[]
}

/** 样本台账，跟踪来源、归属项目、存放位置及流转状态。 */
export interface Sample extends LabRecord {
  barcode: string
  name: string
  /** 对应 CustomFieldsConfig.sampleTypes 中的键。 */
  type: string
  status: SampleStatus
  /** 自定义值，其中 trackerResponsible 保存样本负责人姓名。 */
  fields: Record<string, unknown>
  /** 当前存放位置的 StorageNode.id。 */
  locationId?: string
  /** 供阅读的存放路径。 */
  locationPath?: string
  /** 当前持有人，随样本流转变化，可与负责人不同。 */
  holder?: string
  /** 来源样本的 Sample.id，用于追溯分装关系。 */
  parentId?: string
  /** 关联的 Project.id。 */
  projectId?: string
  quantity?: number
  unit?: string
  tags: string[]
  note?: string
  discardReason?: string
}

/** 样本检索条件及分页范围。 */
export interface SampleFilter {
  status?: string
  type?: string
  /** 搜索关键词。 */
  q?: string
  location?: string
  holder?: string
  project?: string
  tag?: string
  parent?: string
  limit?: number
  offset?: number
}

/** 可按名称复用的样本筛选条件，查询时读取最新记录。 */
export interface SavedView {
  name: string
  filter: SampleFilter
}

/** 设备台账，关联当前使用或维护记录。 */
export interface Equipment extends LabRecord {
  barcode: string
  name: string
  model?: string
  serial?: string
  category?: string
  locationText?: string
  /** 设备负责人，与单次使用人分开记录。 */
  owner?: string
  status: EquipmentStatus
  fields: Record<string, unknown>
  /** 正在进行的 Usage.id。 */
  currentUsageId?: string
  /** 正在进行的 Maintenance.id。 */
  currentMaintenanceId?: string
  retiredAt?: string
  retireReason?: string
  note?: string
}

/** 设备的一次维护，记录起止时间、处理结果与费用。 */
export interface Maintenance extends LabRecord {
  /** 被维护设备的 Equipment.id。 */
  equipmentId: string
  kind: string
  startedAt: string
  endedAt?: string
  note?: string
  result?: string
  cost?: number
}

/** 设备实际使用记录，可追溯预约、项目和所用样本。 */
export interface Usage extends LabRecord {
  /** 使用的 Equipment.id。 */
  equipmentId: string
  user: string
  projectId?: string
  purpose?: string
  /** 本次涉及的 Sample.id 列表。 */
  sampleIds: string[]
  /** 对应的 Reservation.id，直接使用时可省略。 */
  reservationId?: string
  startedAt: string
  endedAt?: string
  note?: string
}

/** 设备预约，记录计划时段和预约状态。 */
export interface Reservation extends LabRecord {
  /** 预约的 Equipment.id。 */
  equipmentId: string
  user: string
  projectId?: string
  start: string
  end: string
  status: 'booked' | 'cancelled' | 'done'
  note?: string
}

/** 物料的可选计量单位和换算规则。 */
export interface UnitDef {
  name: string
  /** 每个该单位相当于多少基础单位，输入数量乘以此值即基础数量。 */
  factor: number
}

/** 库存物料主档，同一物料可有多个批次。 */
export interface Material extends LabRecord {
  /** 新批次的默认存放位置，已有批次保留各自的位置。 */
  locationId?: string
  locationText?: string
  code: string
  name: string
  category?: string
  /** 汇总各批次库存时统一使用的基础单位。 */
  baseUnit: string
  units: UnitDef[]
  critical: boolean
  /** 以基础单位计量的最低库存阈值。 */
  minStock: number
  /** 默认保质期，单位为天。 */
  shelfLifeDays?: number
  supplier?: string
  status: 'active' | 'inactive'
  fields: Record<string, unknown>
  note?: string
}

/** 批次状态，区分在用、耗尽和报废。 */
export type BatchStatus = 'active' | 'depleted' | 'scrapped'

/** 同一物料的一批实物，单独记录批号、效期和余量。 */
export interface Batch extends LabRecord {
  barcode: string
  /** 所属库存物料的 Material.id。 */
  materialId: string
  lotNo: string
  supplier?: string
  mfgDate?: string
  expiry?: string
  locationId?: string
  locationText?: string
  /** 当前结存，按基础单位计量。 */
  qty: number
  /** 初始入库量，按基础单位计量。 */
  initialQty: number
  status: BatchStatus
  fields: Record<string, unknown>
}

/** 库存变动类型，包括入库、领用、退回、盘点和报废。 */
export type TxType = 'receive' | 'issue' | 'return' | 'stocktake' | 'scrap'

/** 一次库存变动，同时保留原始输入与换算后的账面数量。 */
export interface StockTx extends LabRecord {
  /** 发生变动的 Batch.id。 */
  batchId: string
  materialId: string
  type: TxType
  /** 基础单位下的有符号变动量，增加为正，减少为负。 */
  qty: number
  /** 原始输入的计量单位。 */
  unit: string
  /** 换算前的输入数量。 */
  inputQty: number
  /** 本次变动后的批次结存，按基础单位计量。 */
  balanceAfter: number
  projectId?: string
  ref?: string
  note?: string
  /** 通过审批产生的流水关联的 Approval.id。 */
  approvalId?: string
  fields: Record<string, unknown>
}

/** 领用审批单，记录申请数量、审批结果与对应的出库流水。 */
export interface Approval extends LabRecord {
  kind: 'issue'
  status: 'pending' | 'approved' | 'rejected'
  materialId: string
  batchId: string
  /** 申请领用量，按基础单位计量。 */
  qty: number
  unit: string
  /** 申请人按 unit 填写的原始数量。 */
  inputQty: number
  projectId?: string
  note?: string
  fields: Record<string, unknown>
  decidedBy?: string
  decidedAt?: string
  reason?: string
  /** 审批通过后生成的 StockTx.id。 */
  txId?: string
}

/** 库存预警设置。 */
export interface AlertConfig {
  /** 到期前提前多少天提示。 */
  expiringDays: number
}

export interface Issue {
  severity: 'error' | 'warn'
  check: string
  entity: string
  id: string
  message: string
  fixed?: boolean
}

export interface DoctorReport {
  ok: boolean
  issues: Issue[]
  counts: Record<string, number>
}
