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
import { parseResourceLink, type LabLink } from '../data/resourceLink.ts'
import { targets } from './RelatedResults.tsx'
import css from './page.module.css'
import { useLayoutEffect, useSyncExternalStore, type ComponentType } from 'react'
import { IconChecklistOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { ChatQuote, type InsertQuote } from './QuoteResource.tsx'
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

type TabProps = {
  inputActions?: { insertQuote: InsertQuote }
  useTabInfo(): {
    tab: { visible: boolean }
    sidebar: { fullscreen: boolean }
  }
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
  const label = () => (chinese() ? '实验管理' : 'Experiments')
  const layout = () => ctx.get('layout') as { selectPanel(id: string | null): void }
  const sidebar = () => ctx.get('sidebarRight') as {
    mounted: { getSnapshot(): string | undefined }
    openTab(kind: string): void
    exitFullscreen(): void
  } | undefined
  let pending: DesignTarget | LabLink | undefined
  function openTracker(target: DesignTarget | LabLink) {
    pending = target
    const dock = sidebar()
    if (dock?.mounted.getSnapshot() && registered) dock.openTab(id)
    else layout().selectPanel(id)
    watchers.forEach((fn) => fn())
  }
  function consumed() {
    pending = undefined
  }
  ctx.effect(() => {
    function follow(event: MouseEvent) {
      const anchor = event.target instanceof Element && event.target.closest('a[href^="transo-lab://"]')
      if (!anchor) return
      event.preventDefault()
      event.stopPropagation()
      const link = parseResourceLink(anchor.getAttribute('href')!)
      if (link && Object.hasOwn(targets, link.entity)) openTracker(link)
    }
    document.addEventListener('click', follow, true)
    return () => document.removeEventListener('click', follow, true)
  })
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
          openDesign={openTracker}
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
  function Page({ visible }: { visible?: boolean }) {
    const zh = useSyncExternalStore(subscribe, chinese)
    const state = useSyncExternalStore(observe, () => status)
    const target = useSyncExternalStore(observe, () => visible === false ? undefined : pending)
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
        <Tracker visible={visible} zh={zh} actions={actions} target={target} consumed={consumed} />
      </>
    )
  }
  let registered = false
  function Tab({ useTabInfo, inputActions }: TabProps) {
    const { tab, sidebar: view } = useTabInfo()
    const quote: InsertQuote | undefined = tab.visible && inputActions?.insertQuote
      ? (text, summary) => {
          const inserted = inputActions.insertQuote(text, summary)
          if (inserted && view.fullscreen) sidebar()?.exitFullscreen()
          return inserted
        }
      : undefined
    return (
      <div className={css.docked}>
        <ChatQuote.Provider value={quote}><Page visible={tab.visible} /></ChatQuote.Provider>
      </div>
    )
  }
  ctx.inject?.(['sidebarRightTabs', 'sidebarRight'], (scope) => {
    const definition = {
      id, kind: id, title: label, keepMounted: true,
      guide: [{ id, order: 11, title: label, icon: Icon }],
    }
    const tabs = scope.get('sidebarRightTabs') as { register(tab: typeof definition): () => void }
    scope.effect(() => tabs.register(definition))
    const name = 'sidebar.right.pane.tab'
    scope.effect(() => scope.slots.inject(name, () => {
      const remove = scope.slots.register({ name, key: id }, Tab)
      registered = true
      return () => { registered = false; remove() }
    }))
  })
  // The left launcher selects a global panel. Restore the conversation first so
  // the native dock has a session to attach to. Keep the page on sessionless hosts.
  function Launcher() {
    const sessions = ctx.get('uiSession') as { adapter: { current: { getSnapshot(): { key?: string } } } } | undefined
    const session = registered && sessions?.adapter.current.getSnapshot().key
    useLayoutEffect(() => {
      if (!session) return
      layout().selectPanel(null)
      const dock = sidebar()
      if (dock?.mounted.getSnapshot() === session) dock.openTab(id)
    }, [session])
    return session ? null : <Page />
  }
  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, Launcher)))
  ctx.effect(() =>
    ctx.slots.inject('sidebar.panellist', () =>
      ctx.slots.register(
        {
          name: 'sidebar.panellist',
          id,
          order: 11,
          label,
        },
        Icon,
      ),
    ),
  )
}
