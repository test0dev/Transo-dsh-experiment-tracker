import { catalog, type ServerEntity } from './catalog.ts'
import type { Membership, Owned, Permission, ProjectGrant } from './identity.ts'

// V1 participant lists convey visibility only. They cannot grant write access.
export function canUseLocal(record: Owned, memberId: string, action: Permission) {
  if (!memberId || !record.ownerId || !['read', 'write'].includes(action)) return false
  return (
    record.ownerId === memberId ||
    (action === 'read' && Array.isArray(record.participantIds) && record.participantIds.includes(memberId))
  )
}

// Bind the caller to an authenticated session. Membership, grant and target are
// loaded by the service, never taken from the submitted resource body.
/** 服务端根据已认证成员加载的授权上下文。 */
export type Principal = { memberId: string; membership: Membership; grant?: ProjectGrant }

/** 服务端根据资源归属确定的访问目标。 */
export type Target = {
  workspaceId: string
  entity: ServerEntity
  /** 对可选关联项目的资源，null 明确表示未关联，缺失则拒绝访问。 */
  projectId?: string | null
}
function permits(level: Permission, action: Permission) {
  return (
    (level === 'write' && action === 'write') ||
    (action === 'read' && (level === 'read' || level === 'write'))
  )
}
export function canAccess(actor: Principal, target: Target, action: Permission): boolean {
  const { membership, memberId, grant } = actor
  if (
    !memberId ||
    !membership ||
    !target.workspaceId ||
    membership.active !== true ||
    membership.memberId !== memberId ||
    membership.workspaceId !== target.workspaceId ||
    !permits(membership.permission, action)
  )
    return false
  const policy = catalog[target.entity]
  if (policy?.authority !== 'server') return false
  // Changes to identity, grants and audit history require a trusted service operation.
  if (
    action === 'write' &&
    ['members', 'memberships', 'projectGrants', 'workspaces', 'labEvents'].includes(target.entity)
  )
    return false
  if (policy.scope === 'workspace') return target.projectId === undefined
  if (policy.scope === 'linked' && target.projectId === null) return true
  return (
    !!target.projectId &&
    !!grant &&
    grant.workspaceId === target.workspaceId &&
    grant.memberId === memberId &&
    grant.projectId === target.projectId &&
    permits(grant.permission, action)
  )
}

// Authorize both ends of a reassignment within one transaction.
export function canMoveProjectLink(actor: Principal, from: Target, to: Target, nextGrant?: ProjectGrant) {
  return (
    from.entity === to.entity &&
    catalog[from.entity]?.scope === 'linked' &&
    canAccess(actor, from, 'write') &&
    canAccess({ ...actor, grant: nextGrant }, to, 'write')
  )
}

// Compare with the authoritative revision inside the write transaction.
// Callers receive no revision information until the permission check passes.
export function checkUpdate(
  actor: Principal,
  stored: Target & { revision: number },
  expectedRevision: number,
) {
  if (!canAccess(actor, stored, 'write')) return 'forbidden'
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1 || expectedRevision !== stored.revision)
    return 'conflict'
  return 'allowed'
}
