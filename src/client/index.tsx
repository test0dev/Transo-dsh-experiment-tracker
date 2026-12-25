import { installDesignIcons } from './design/DesignFileIcon.tsx'
import {
  DesignPreview,
  previewDefinition,
  type DesignTarget,
  type DocumentProps,
} from './design/DesignPreview.tsx'
import { followLabLanguage } from './vendor/lab.js'
import { initialize } from '../data/database.ts'
import { startTimers, stopTimers } from './timerService.ts'
import { fileActions } from './fileActions.ts'
import { useSyncExternalStore, type ComponentType } from 'react'
import { IconChecklistOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { Tracker } from './Tracker.tsx'

const id = 'transo-experiment-tracker'
export const name = id + '-client'
export const inject = ['slots', 'locale']

interface Context {
  inject?(names: string[], apply: (scope: Context) => void): void
  get(name: string): unknown
  locale: { getSnapshot(): { active: string }; subscribe(cb: () => void): () => void }
  slots: {
    inject(slot: string, register: () => () => void): () => void
    register<P extends object>(
      options: {
        name: string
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
  let status: 'loading' | 'ready' | 'failed' = 'loading'
  let skipped: string[] = []
  const watchers = new Set<() => void>()
  const observe = (fn: () => void) => {
    watchers.add(fn)
    return () => {
      watchers.delete(fn)
    }
  }
  let disposed = false
  async function boot() {
    status = 'loading'
    watchers.forEach((fn) => fn())
    try {
      skipped = await initialize(localStorage)
      if (disposed) return
      startTimers()
      status = 'ready'
    } catch {
      status = 'failed'
    }
    watchers.forEach((fn) => fn())
  }
  const chinese = () => ctx.locale.getSnapshot().active.startsWith('zh')
  const subscribe = (cb: () => void) => ctx.locale.subscribe(cb)
  const actions = fileActions(ctx)
  let pendingDesign: DesignTarget | undefined
  function openDesign(target: DesignTarget) {
    pendingDesign = target
    const layout = ctx.get('layout') as { selectPanel(id: string): void }
    layout.selectPanel(id)
    watchers.forEach((fn) => fn())
  }
  function consumed() {
    pendingDesign = undefined
  }
  ctx.inject?.(['documentPreviews'], (scope) => {
    const registry = scope.get('documentPreviews') as {
      register(definition: ReturnType<typeof previewDefinition>): () => void
    }
    const definition = previewDefinition(() => (chinese() ? '实验设计' : 'Experiment design'))
    scope.effect(() => registry.register(definition))
    scope.effect(installDesignIcons)
    function Preview(props: DocumentProps) {
      const zh = useSyncExternalStore(subscribe, chinese)
      return (
        <DesignPreview
          key={props.resourceAddress}
          {...props}
          zh={zh}
          openFolder={actions.openDirectory}
          openDesign={openDesign}
        />
      )
    }
    const name = 'sidebar.right.tab.document'
    scope.effect(() =>
      scope.slots.inject(name, () => scope.slots.register({ name, key: definition.id }, Preview)),
    )
  })
  ctx.effect(() => followLabLanguage(ctx.locale))
  ctx.effect(() => {
    void boot()
    return () => {
      disposed = true
      stopTimers()
    }
  })
  function Page() {
    const zh = useSyncExternalStore(subscribe, chinese)
    const state = useSyncExternalStore(observe, () => status)
    const target = useSyncExternalStore(observe, () => pendingDesign)
    if (state === 'loading') return <p>{zh ? '正在读取本机记录…' : 'Loading local records…'}</p>
    if (state === 'failed')
      return (
        <p role="alert">
          {zh ? '无法读取本地数据，旧记录已保留。' : 'Storage unavailable. Original records preserved.'}
          <button onClick={boot}>{zh ? '重试' : 'Retry'}</button>
        </p>
      )
    return (
      <>
        {skipped.length > 0 && (
          <div role="alert">
            {zh ? '部分旧记录未导入，已保留原数据。' : 'Some legacy records were preserved but not imported.'}{' '}
            {skipped.join(', ')}
          </div>
        )}
        <Tracker zh={zh} actions={actions} target={target} consumed={consumed} />
      </>
    )
  }
  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, Page)))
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
