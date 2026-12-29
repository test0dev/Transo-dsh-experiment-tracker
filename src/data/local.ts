import type { CalendarView } from './planning.ts'

export const homeModules=['projects','today','calendar','resources','care','designs','templates','tools'] as const

/** 本机界面偏好和新计时器的默认值。 */
export type Preferences = {
  home: typeof homeModules[number]
  view: CalendarView
  /** 每周起始日，0 为周日，1 为周一。 */
  firstDay: 0 | 1
  holidays: boolean
  /** 新计时器的默认时长，单位为分钟。 */
  minutes: number
  sound: boolean
}

/** 本地目录中的文件或子目录，浏览器 File 对象仅在本机使用。 */
export type Entry = {
  path: string
  folder: boolean
  size: number
  modified: number
  projectId?: string
  file?: File
  divergent?: boolean
}

/** 本地项目目录与文件清单。 */
export type Directory = { root: string; entries: Entry[] }

/** 一天的节假日或调休安排。 */
export type Holiday = { name: string; date: string; isOffDay: boolean }

/** 全年放假安排及其来源文件。 */
export type YearData = { year: number; papers: string[]; days: Holiday[] }

/** 节假日年度缓存，记录上次检查日期以避免重复请求。 */
export type Cache = { checked: string; data: YearData }
