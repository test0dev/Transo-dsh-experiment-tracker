import { Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { Button } from './Controls.tsx'
import { download, saveCopy, type Format } from './download.ts'
import type { Design } from './model.ts'
import s from './design.module.css'

export function DesignActions({
  d,
  preview,
  togglePreview,
  zh,
  openFolder,
  menu,
  setMenu,
}: {
  d: Design
  preview: boolean
  togglePreview: () => void
  zh: boolean
  openFolder?: () => Promise<boolean>
  menu: boolean
  setMenu: (v: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, failed] = useState('')
  const formats: Format[] = d.kind === 'doc' ? ['TXT', 'JSON'] : ['SVG', 'PNG', 'PDF', 'JSON']
  if (d.kind !== 'doc') formats.push('CSV')
  const t = (cn: string, en: string) => (zh ? cn : en)
  async function run(id: string) {
    setMenu(false)
    const format = formats.find((f) => f === id)
    if (!format || busy) return
    setBusy(true)
    failed('')
    try {
      await download(d, format, zh)
    } catch {
      failed(t('导出失败，请重试', 'Export failed. Try again.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={s.designToolbar} role="group" aria-label={t('设计操作', 'Design actions')}>
      {d.kind !== 'doc' && (
        <>
          <Button variant="outline" onClick={togglePreview}>
            {preview ? t('编辑', 'Edit') : t('预览', 'Preview')}
          </Button>
          {openFolder && (
            <Button
              variant="outline"
              onClick={async () => {
                const ok = await openFolder().catch(() => false)
                failed(ok ? '' : t('无法打开文件夹', 'Cannot open folder'))
              }}
            >
              {t('打开文件夹', 'Open folder')}
            </Button>
          )}
          <Button variant="outline" onClick={() => saveCopy(d)}>
            {t('另存为', 'Save as')}
          </Button>
        </>
      )}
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
            variant="outline"
            disabled={busy}
            aria-haspopup="menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {busy ? t('导出中…', 'Exporting…') : t('导出', 'Export')}
          </Button>
        }
      />
      {error && (
        <small className={s.danger} role="alert">
          {error}
        </small>
      )}
    </div>
  )
}
