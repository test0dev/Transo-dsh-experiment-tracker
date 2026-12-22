// Public shared contracts. Keep this entry point independent of React, Lab UI and I/O.
export { catalog, type Entities, type Entity, type ServerEntity } from './catalog.ts'
export { relations } from './relations.ts'
export {
  canAccess,
  canMoveProjectLink,
  canUseLocal,
  checkUpdate,
  type Principal,
  type Target,
} from './access.ts'
export { projectPayload, type SharedRecord, type SharedPayload } from './shared.ts'
export type { Membership, Member, Person, Permission, ProjectGrant, Owned, Workspace } from './identity.ts'
export type {
  Project,
  ProjectResult,
  Experiment,
  Stage,
  Attachment,
  Material as MaterialPlan,
  Entry as LogEntry,
} from './projects.ts'
export type {
  Appointment,
  Todo,
  Timer,
  TimerConfig,
  CalendarView,
  CalendarState,
  ScheduleItem,
  BriefItem,
} from './planning.ts'
export type { RecordItem as CareRecord, Rack, Registry, Kind as CareKind } from './care.ts'
export type { Design, Gel, GelTemplate, GelFamily, Kind as DesignKind, Label, Well } from './design.ts'
export type { Preferences, Directory, Entry as FileEntry, Holiday } from './local.ts'
export type * as Lab from './lab.ts'
export * as keys from './keys.ts'
export { stores, careMode, previewSize } from './storage.ts'
export { loadProjects, saveProject } from './projectStore.ts'
