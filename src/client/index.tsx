import { followLabLanguage } from './vendor/lab.js'
import { startTimers, stopTimers } from './timerService.ts'
import { fileActions } from './fileActions.ts'
import { useSyncExternalStore, type ComponentType } from 'react'
import { IconChecklistOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { labSlot, type RenderLab } from './LabWorkspace.tsx'
import { Tracker } from './Tracker.tsx'

const id = 'transo-experiment-tracker'
export const name = id + '-client'
export const inject = ['slots', 'locale']

interface Context {
  get(name: string): unknown
  locale: { getSnapshot(): { active: string }; subscribe(cb: () => void): () => void }
  slots: {
    inject(slot: string, register: () => () => void): () => void
    register<P extends object>(
      options: {
        name: string
        children?: Record<string, { kind: 'single'; scope: 'root' }>
        key?: string
        id?: string
        label?: () => string
        order?: number
      },
      component: ComponentType<P>,
    ): () => void
  }
  effect(start: () => () => void): void
}

function Icon({ size = 18 }: { size?: number }) {
  return <IconChecklistOutlineRegular size={size} />
}

export function apply(ctx: Context) {
  const chinese = () => ctx.locale.getSnapshot().active.startsWith('zh')
  const subscribe = (cb: () => void) => ctx.locale.subscribe(cb)
  const actions = fileActions(ctx)
  ctx.effect(() => followLabLanguage(ctx.locale))
  ctx.effect(() => {
    startTimers()
    return stopTimers
  })
  function Page({ renderSlot }: { renderSlot: RenderLab }) {
    const zh = useSyncExternalStore(subscribe, chinese)
    return <Tracker renderLab={renderSlot} zh={zh} actions={actions} />
  }
  ctx.effect(() =>
    ctx.slots.inject('main', () =>
      ctx.slots.register(
        { name: 'main', key: id, children: { [labSlot]: { kind: 'single', scope: 'root' } } },
        Page,
      ),
    ),
  )
  ctx.effect(() =>
    ctx.slots.inject('sidebar.panellist', () =>
      ctx.slots.register(
        {
          name: 'sidebar.panellist',
          id,
          order: 11,
          label: () => (chinese() ? '实验管理' : 'Experiments'),
        },
        Icon,
      ),
    ),
  )
}
