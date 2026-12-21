// IDs are stable across language changes and edits to a member's display name.
export type Member = { id: string; role: 'owner' | 'editor' | 'viewer'; name: string }
export const localOwner: Member = { id: 'local-owner', role: 'owner', name: '' }
export const members: Member[] = [localOwner]
export type Owned = { ownerId: string; participantIds?: string[] }

export function belongsTo(item: Owned, memberId: string) {
  return item.ownerId === memberId || !!item.participantIds?.includes(memberId)
}

export function memberLabel(id: string, zh: boolean) {
  const person = members.find((m) => m.id === id)
  return person?.name || (id === localOwner.id ? (zh ? '我' : 'Me') : id)
}
