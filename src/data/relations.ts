import type { Entities, Entity } from './catalog.ts'

// Direct references in the current model. The compiler checks source field names.
// Embedded histories, conditional links and snapshots have additional invariants in src/data/README.md.
/** 以来源实体和字段为键，指向被引用实体。嵌套关系见数据模型说明。 */
type RelationMap = { [K in Entity]?: Partial<Record<keyof Entities[K], Entity>> }
export const relations = {
  memberships: { workspaceId: 'workspaces', memberId: 'members', personId: 'people' },
  projectGrants: { workspaceId: 'workspaces', memberId: 'members', projectId: 'projects' },
  projects: { ownerId: 'members', participantIds: 'members' },
  experiments: { project: 'projects', ownerId: 'members', participantIds: 'members' },
  attachments: { projectId: 'projects' },
  careRecords: { rack: 'racks', project: 'projects' },
  samples: { locationId: 'storageNodes', parentId: 'samples', projectId: 'projects' },
  storageNodes: { parentId: 'storageNodes' },
  equipment: { currentUsageId: 'usage', currentMaintenanceId: 'maintenance' },
  reservations: { equipmentId: 'equipment', projectId: 'projects' },
  usage: {
    equipmentId: 'equipment',
    projectId: 'projects',
    sampleIds: 'samples',
    reservationId: 'reservations',
  },
  maintenance: { equipmentId: 'equipment' },
  batches: { materialId: 'materials' },
  stockTransactions: {
    batchId: 'batches',
    materialId: 'materials',
    projectId: 'projects',
    approvalId: 'approvals',
  },
  approvals: {
    batchId: 'batches',
    materialId: 'materials',
    projectId: 'projects',
    txId: 'stockTransactions',
  },
  appointments: { ownerId: 'members', participantIds: 'members', projectId: 'projects' },
  timers: { ownerId: 'members', experimentId: 'experiments', todoId: 'todos' },
  todos: { ownerId: 'members', experimentId: 'experiments' },
  designs: { ownerId: 'members' },
  templates: { ownerId: 'members' },
} as const satisfies RelationMap
