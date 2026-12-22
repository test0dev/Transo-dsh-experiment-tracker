import { canUseLocal } from '../data/access.ts'
import { localOwner, type Member, type Owned } from '../data/identity.ts'
export { localOwner, type Member, type Owned } from '../data/identity.ts'
export const members: Member[] = [localOwner]

export function belongsTo(item: Owned, memberId: string) {
  return canUseLocal(item, memberId, 'read')
}

export function memberLabel(id: string, zh: boolean) {
  const person = members.find((m) => m.id === id)
  return person?.name || (id === localOwner.id ? (zh ? '我' : 'Me') : id)
}
