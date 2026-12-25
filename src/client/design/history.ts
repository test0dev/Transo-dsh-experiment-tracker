import type { Design } from './model.ts'

type Snapshot = { design: Design; selection: number[] }
export type DesignHistory = { past: Snapshot[]; future: Snapshot[] }

export function recordEdit(stack: DesignHistory, current: Snapshot): DesignHistory {
  return { past: [...stack.past.slice(-59), current], future: [] }
}

export function stepHistory(stack: DesignHistory, current: Snapshot, forward: boolean) {
  const { past, future } = stack
  const target = forward ? future[0] : past.at(-1)
  if (!target) return
  return {
    design: { ...target.design, code: current.design.code, pinned: current.design.pinned },
    selection: target.selection,
    stack: forward
      ? { past: [...past, current], future: future.slice(1) }
      : { past: past.slice(0, -1), future: [current, ...future] },
  }
}
