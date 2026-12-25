import type { Owned } from './identity.ts'
export const kinds = ['plate', 'gel', 'flow', 'doc'] as const

/** 设计类型，涵盖孔板、电泳、流式和文档。 */
export type Kind = (typeof kinds)[number]

/** 设计分组。用于孔板时代表一种实验条件。 */
export type Label = {
  name: string
  color: string
  /** 母液浓度，单位见 stockUnit。 */
  stock?: number
  stockUnit?: string
  /** 单孔添加量，单位为 μL。 */
  additionUL?: number
  /** 条件浓度的输入文本，单位由分子和分母组成。 */
  concentration?: string
  numeratorUnit?: string
  denominatorUnit?: string
  note?: string
  /** 旧设计的颜色组名，保存时保留。 */
  colorGroupName?: string
  /** 旧设计的颜色组色值。 */
  colorGroupHex?: string
}

/** 单次读数。未测量时不创建记录，零是有效数值。 */
export type Reading = { metric: string; value: number; unit?: string }

/** 单孔标记与附加条件，主条件保存在 Design.marks。 */
export type Well = {
  name?: string
  color?: string
  note?: string
  sampled?: boolean
  readings?: Reading[]
  /** 叠加的条件编号，与 marks 一样从 1 开始。 */
  extra?: number[]
}

/** 电泳类别，区分蛋白 Marker 和核酸 Ladder。 */
export type GelFamily = 'protein' | 'nucleic'

/** 电泳标准品模板，逐条保存条带数值、颜色和高亮状态。 */
export type GelTemplate = {
  ownerId?: string
  id: string
  family: GelFamily
  name: string
  brand: string
  version: string
  /** 蛋白按 kDa、核酸按 bp 存储条带数值。 */
  bands: { value: number; color: string; highlight: boolean }[]
}

/** 单张电泳图的标尺、参考泳道及显示设置。 */
export type Gel = {
  /** 旧版仅导入标尺时保留的模板。 */
  template?: GelTemplate
  /** 键为从 0 开始的泳道下标，值为导入时的模板快照。 */
  references?: Record<number, GelTemplate>
  family: GelFamily
  scale: number[]
  /** 显示辅助线的行下标，从 0 开始。 */
  guides: number[]
  /** 是否按 kb 展示核酸长度。 */
  kb: boolean
  dark: boolean
  annotations: boolean
}

/** 设计库中的一份设计，所有类型共用网格与分组。 */
export type Design = Owned & {
  created?: number
  file?: { path: string; projectId?: string; experimentId?: string }

  /** 孔板参数。finalUL 为单孔终体积（μL），extraPercent 为配制余量百分比。 */
  plate?: { code?: string; owner?: string; date?: string; finalUL?: number; extraPercent?: number }
  /** 按网格下标保存的单孔信息，未单独标记的孔可省略。 */
  wells?: Record<number, Well>
  /** 电泳和流式的读数按行优先索引保存。孔板继续使用 wells[i].readings。 */
  readings?: Record<number, Reading[]>
  /** 开启时显示单孔标记，关闭时显示实验条件。 */
  wellLabelMode?: boolean
  gel?: Gel
  id: string
  /** 用户可编辑的库内编号。关联始终使用 id。 */
  code: string
  kind: Kind
  name: string
  /** 最近更新时间，Unix 毫秒。 */
  updated: number
  pinned: boolean
  rows: number
  cols: number
  /** 按行展开的主分组编号。0 表示未分组，编号 n 对应 labels[n - 1]。 */
  marks: number[]
  labels: Label[]
  rowNames: string[]
  colNames: string[]
  notes: string
}
