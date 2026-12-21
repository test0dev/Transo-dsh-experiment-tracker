import { Menu, IconChevronDownOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { Button } from './Controls.tsx'
import { download, type Format } from './download.ts'
import type { Design } from './model.ts'
import s from './design.module.css'

export function DesignActions({
  d,
  zh,
  canUndo,
  canRedo,
  travel,
  menu,
  setMenu,
}: {
  d: Design
  zh: boolean
  canUndo: boolean
  canRedo: boolean
  travel: (forward: boolean) => void
  menu: boolean
  setMenu: (v: boolean) => void
}) {
  const mac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform)
  const [busy, setBusy] = useState(false)
  const [error, failed] = useState(false)
  const formats: Format[] = d.kind === 'doc' ? ['TXT', 'JSON'] : ['SVG', 'PNG', 'PDF', 'JSON']
  const t = (cn: string, en: string) => (zh ? cn : en)
  function historyButton(forward: boolean) {
    const label = forward ? t('重做', 'Redo') : t('撤销', 'Undo')
    const keys = forward ? (mac ? '⌘ ⇧ Z' : 'Ctrl + Y') : mac ? '⌘ Z' : 'Ctrl + Z'
    return (
      <Button
        className={s.historyAction}
        disabled={forward ? !canRedo : !canUndo}
        aria-label={label}
        title={label + ' · ' + keys}
        aria-keyshortcuts={forward ? 'Meta+Shift+Z Control+Shift+Z Control+Y' : 'Meta+Z Control+Z'}
        onClick={() => travel(forward)}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            transform={forward ? 'translate(24 0) scale(-1 1)' : undefined}
            d="M9 4 3.5 9.5 9 15 M4 9.5h10a6 6 0 0 1 6 6V19"
          />
        </svg>
        <span>
          {label}
          <small>{keys}</small>
        </span>
      </Button>
    )
  }
  async function run(id: string) {
    setMenu(false)
    const format = formats.find((f) => f === id)
    if (!format || busy) return
    setBusy(true)
    failed(false)
    try {
      await download(d, format, zh)
    } catch {
      failed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={s.inline}>
      {historyButton(false)}
      {historyButton(true)}
      <Menu
        open={menu}
        onClose={() => setMenu(false)}
        align="end"
        compact
        portal
        items={formats.map((id) => ({ id, label: id }))}
        onSelect={run}
        anchor={
          <Button
            variant="primary"
            disabled={busy}
            aria-haspopup="menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {busy ? t('导出中…', 'Exporting…') : t('导出', 'Export')}
            <IconChevronDownOutlineRegular size={16} />
          </Button>
        }
      />
      {error && (
        <small className={s.danger} role="alert">
          {t('导出失败，请重试', 'Export failed. Try again.')}
        </small>
      )}
    </div>
  )
}
