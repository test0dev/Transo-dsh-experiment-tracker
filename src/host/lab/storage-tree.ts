import type { StorageKind, StorageNode } from '../../data/lab.ts'
export type { StorageKind, StorageNode } from '../../data/lab.ts'
import type { Ctx } from './context.ts'
import { badState, conflict, invalid, notFound } from './errors.ts'
import { nowIso, type LabStore } from './store.ts'

export const STORAGE_KINDS = ['fridge', 'cabinet', 'shelf', 'position'] as const

export interface StorageTreeView extends StorageNode {
  path: string
  occupied: number
  capacityTotal: number
  children: StorageTreeView[]
}

interface TreeConfig {
  nodes: StorageNode[]
}

export async function loadNodes(store: LabStore): Promise<StorageNode[]> {
  return (await store.getConfig<TreeConfig>('storage-tree', { nodes: [] })).nodes
}

async function saveNodes(store: LabStore, nodes: StorageNode[]): Promise<void> {
  await store.setConfig('storage-tree', { nodes, updatedAt: nowIso() })
}

export function nodeById(nodes: readonly StorageNode[], id: string): StorageNode {
  const n = nodes.find((x) => x.id === id)
  if (n === undefined) return notFound('storage node', id)
  return n
}

export function pathOf(nodes: readonly StorageNode[], id: string): string {
  const names: string[] = []
  let cur: StorageNode | undefined = nodes.find((x) => x.id === id)
  const guard = new Set<string>()
  while (cur !== undefined && !guard.has(cur.id)) {
    guard.add(cur.id)
    names.unshift(cur.name)
    const pid: string | null = cur.parentId
    cur = pid === null ? undefined : nodes.find((x) => x.id === pid)
  }
  return names.join(' / ')
}

export function subtreeIds(nodes: readonly StorageNode[], id: string): Set<string> {
  const out = new Set<string>([id])
  let grew = true
  while (grew) {
    grew = false
    for (const n of nodes) {
      if (n.parentId !== null && out.has(n.parentId) && !out.has(n.id)) {
        out.add(n.id)
        grew = true
      }
    }
  }
  return out
}

export function capacityOf(node: StorageNode): number {
  return node.capacity ?? 1
}

export function assertPositionFree(
  nodes: readonly StorageNode[],
  locationId: string,
  occupiedByOthers: number,
): StorageNode {
  const node = nodeById(nodes, locationId)
  if (node.kind !== 'position')
    return badState(`location must be a position (4th level), got ${node.kind}: ${pathOf(nodes, locationId)}`)
  if (occupiedByOthers >= capacityOf(node)) return conflict(`position is full: ${pathOf(nodes, locationId)}`)
  return node
}

export async function addNode(
  ctx: Ctx,
  input: {
    parentId?: string | undefined
    name: string
    capacity?: number | undefined
    note?: string | undefined
  },
): Promise<StorageNode> {
  return ctx.store.tx(async () => {
    const nodes = await loadNodes(ctx.store)
    const name = input.name.trim()
    if (name === '') return invalid('name is required')
    let kind: StorageKind = 'fridge'
    if (input.parentId !== undefined) {
      const parent = nodeById(nodes, input.parentId)
      const idx = STORAGE_KINDS.indexOf(parent.kind)
      if (idx >= STORAGE_KINDS.length - 1) return badState('a position cannot have children')
      kind = STORAGE_KINDS[idx + 1] as StorageKind
    }
    const parentId = input.parentId ?? null
    if (nodes.some((n) => n.parentId === parentId && n.name === name))
      return conflict(`duplicate name under the same parent: ${name}`)
    if (input.capacity !== undefined && (!Number.isInteger(input.capacity) || input.capacity < 1))
      return invalid('capacity must be a positive integer')
    if (input.capacity !== undefined && kind !== 'position')
      return invalid('capacity applies to positions only')
    const id = await ctx.store.newId('ST', 4)
    const node: StorageNode = {
      id,
      parentId,
      kind,
      name,
      ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    }
    await saveNodes(ctx.store, [...nodes, node])
    await ctx.store.appendEvent({
      entity: 'storage',
      entityId: id,
      action: 'add',
      operator: ctx.operator,
      toLocation: pathOf([...nodes, node], id),
    })
    return node
  })
}

export async function addPositions(
  ctx: Ctx,
  parentId: string,
  names: string[],
  capacity?: number,
): Promise<StorageNode[]> {
  const out: StorageNode[] = []
  for (const name of names) out.push(await addNode(ctx, { parentId, name, capacity }))
  return out
}

export async function updateNode(
  ctx: Ctx,
  id: string,
  patch: { name?: string | undefined; capacity?: number | undefined; note?: string | undefined },
  occupiedOf: (id: string) => number,
): Promise<StorageNode> {
  return ctx.store.tx(async () => {
    const nodes = await loadNodes(ctx.store)
    const node = nodeById(nodes, id)
    if (patch.name !== undefined) {
      const name = patch.name.trim()
      if (name === '') return invalid('name is required')
      if (nodes.some((n) => n.id !== id && n.parentId === node.parentId && n.name === name))
        return conflict(`duplicate name under the same parent: ${name}`)
      node.name = name
    }
    if (patch.capacity !== undefined) {
      if (node.kind !== 'position') return invalid('capacity applies to positions only')
      if (!Number.isInteger(patch.capacity) || patch.capacity < 1)
        return invalid('capacity must be a positive integer')
      if (occupiedOf(id) > patch.capacity) return conflict('capacity is below current occupancy')
      node.capacity = patch.capacity
    }
    if (patch.note !== undefined) node.note = patch.note
    await saveNodes(ctx.store, nodes)
    await ctx.store.appendEvent({
      entity: 'storage',
      entityId: id,
      action: 'update',
      operator: ctx.operator,
      toLocation: pathOf(nodes, id),
    })
    return node
  })
}

export async function removeNode(ctx: Ctx, id: string, occupiedOf: (id: string) => number): Promise<void> {
  await ctx.store.tx(async () => {
    const nodes = await loadNodes(ctx.store)
    const node = nodeById(nodes, id)
    if (nodes.some((n) => n.parentId === id)) return conflict('node still has children')
    if (occupiedOf(id) > 0) return conflict('node still holds samples')
    await saveNodes(
      ctx.store,
      nodes.filter((n) => n.id !== id),
    )
    await ctx.store.appendEvent({
      entity: 'storage',
      entityId: id,
      action: 'remove',
      operator: ctx.operator,
      fromLocation: pathOf(nodes, node.id),
    })
  })
}

export function buildTree(
  nodes: readonly StorageNode[],
  counts: ReadonlyMap<string, number>,
): StorageTreeView[] {
  const build = (parentId: string | null): StorageTreeView[] =>
    nodes
      .filter((n) => n.parentId === parentId)
      .map((n) => {
        const children = build(n.id)
        const own = counts.get(n.id) ?? 0
        return {
          ...n,
          path: pathOf(nodes, n.id),
          children,
          occupied: own + children.reduce((s, c) => s + c.occupied, 0),
          capacityTotal:
            n.kind === 'position' ? capacityOf(n) : children.reduce((s, c) => s + c.capacityTotal, 0),
        }
      })
  return build(null)
}
