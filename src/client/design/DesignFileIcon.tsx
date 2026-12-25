import { FileTypeIcon, classifyFileType } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Design } from '../../data/design.ts'
import { designExtensions, isDesignFile } from '../../data/designFile.ts'

export const designPath = (d: Design) => d.file?.path || 'design.' + (d.kind === 'doc' ? 'md' : d.kind)

// Shared artwork for older desktop builds that lack native design glyphs.
const marks = {
  plate: 'M9 11h.1m5 0h.1m5 0h.1M9 16h.1m5 0h.1m5 0h.1M9 21h.1m5 0h.1m5 0h.1',
  gel: 'M7 11h6v2H7zm0 5h6v2H7zm8-2h5v2h-5zm0 6h5v2h-5z',
  flow: 'M8 21h.1m2-4h.1m2 3h.1m1-6h.1m3 2h.1m2-4h.1',
}
const colors = {
  plate: 'var(--dsw-static-green-500, #09897e)',
  gel: 'var(--dsw-static-violet-600, #7856c5)',
  flow: 'var(--dsw-static-blue-600, #3075cf)',
}
const body = 'M6 1h10l8 8v15q0 3-3 3H6q-3 0-3-3V4q0-3 3-3'
const fold = 'M16 1v6q0 2 2 2h6'

export function DesignFileIcon({ path, size }: { path: string; size: number }) {
  const ext = designExtensions.find((key) => path.toLowerCase().endsWith('.' + key))
  if (!ext || classifyFileType(path) !== 'other') return <FileTypeIcon path={path} size={size} />
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 28 28" style={{ flexShrink: 0 }} fill="white">
      <path fill={colors[ext]} d={body} />
      <path fillOpacity=".5" d={fold} />
      <path d={marks[ext]} stroke="white" strokeWidth={ext === 'gel' ? 0 : 3} strokeLinecap="round" />
    </svg>
  )
}

// Tabs and single-file change cards expose the name only as text. Tag just those
// containers, including inactive tabs, without replacing any React-owned children.
function watchFileNames() {
  const targets = '[data-dockkit-tab-title], [data-changed-files][data-single]'
  function tag(el: Element) {
    const name = (el.querySelector(':scope > span[hidden]') ?? el).textContent?.trim() ?? ''
    if (isDesignFile(name))
      el.setAttribute('data-tracker-file', name)
    else el.removeAttribute('data-tracker-file')
  }
  document.querySelectorAll(targets).forEach(tag)
  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      const parent = change.target instanceof Element ? change.target : change.target.parentElement
      const current = parent?.closest(targets)
      if (current) tag(current)
      for (const node of change.addedNodes) {
        if (!(node instanceof Element)) continue
        if (node.matches(targets)) tag(node)
        node.querySelectorAll(targets).forEach(tag)
      }
    }
  })
  observer.observe(document.body, { subtree: true, childList: true, characterData: true })
  return () => {
    observer.disconnect()
    document.querySelectorAll('[data-tracker-file]').forEach((el) => el.removeAttribute('data-tracker-file'))
  }
}

export function installDesignIcons() {
  const legacy = designExtensions.some((ext) => classifyFileType('design.' + ext) === 'other')
  const stop = legacy ? watchFileNames() : undefined
  const style = document.createElement('style')
  style.textContent = designExtensions.map((ext) => {
    const suffix = `$=".${ext}" i`
    const title = `[title${suffix}]`
    // Markdown uses a 16-unit outline even on hosts with native 28-unit file icons.
    const link = `button${title} > svg[viewBox="0 0 16 16"]:first-child:has(> path[vector-effect])`
    const file = `:is(
      [data-presented-file] > button${title} + span,
      [data-files-entry="file"][data-files-path${suffix}] > div > button,
      [data-changed-files][data-tracker-file${suffix}] button > span:first-child,
      span${title}, div${title} > span[aria-hidden],
      li:has(> div > span${title}) > span:first-child
    ) > svg[viewBox="0 0 28 28"]:first-child:not(:has([data-file-type-mark]))`
    const tab = `[data-dockkit-tab-title][data-tracker-file${suffix}] svg[viewBox="0 0 28 28"]`
    const icon = classifyFileType('design.' + ext) === 'other' ? `:is(${link}, ${file}, ${tab})` : link
    return `
      ${link} > path { transform: scale(0.57142857); vector-effect: none; }
      ${icon} > path:first-child { d: path("${body}"); fill: ${colors[ext]}; stroke: none; }
      ${icon} > path:nth-child(2) {
        d: path("${marks[ext]}"); fill: white; stroke: white;
        stroke-width: ${ext === 'gel' ? 0 : 3}; stroke-linecap: round;
      }`
  }).join('\n')
  document.head.appendChild(style)
  return () => {
    stop?.()
    style.remove()
  }
}
