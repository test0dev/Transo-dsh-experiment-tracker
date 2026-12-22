/** 登录成员。访问判断使用稳定的成员 ID，姓名仅用于显示。 */
export type Member = {
  id: string
  /** 旧版本的角色标签，实际读写权限见 Membership 和 ProjectGrant。 */
  role: 'owner' | 'editor' | 'viewer'
  name: string
}
export const localOwner: Member = { id: 'local-owner', role: 'owner', name: '' }

/** 本地记录归属。业务负责人可与记录所有者不同。 */
export type Owned = {
  /** 所有者的 Member.id，可读写本地记录。 */
  ownerId: string
  /** 参与者的 Member.id 列表，仅授予本地读取权限。 */
  participantIds?: string[]
}

/** 只读（read）或读写（write），读写包含读取。 */
export type Permission = 'read' | 'write'

/** 工作区。共享数据和成员授权的隔离范围。 */
export type Workspace = { id: string; name: string }

/** 设置中的人员档案。可担任业务负责人，无需拥有登录账号。 */
export type Person = {
  id: string
  name: string
  /** 是否在人员名单中启用。 */
  active: boolean
}

/** 工作区成员资格。停用后，该成员的项目授权也不再生效。 */
export type Membership = {
  workspaceId: string
  memberId: string
  /** 可选关联的 Person.id，将登录成员与实验室人员对应起来。 */
  personId?: string
  /** 成员在本工作区内的权限上限。 */
  permission: Permission
  active: boolean
}

/** 单个项目的成员授权，与工作区权限取交集。 */
export type ProjectGrant = {
  workspaceId: string
  /** 被授权的 Member.id。 */
  memberId: string
  /** 授权生效的 Project.id。 */
  projectId: string
  permission: Permission
}
