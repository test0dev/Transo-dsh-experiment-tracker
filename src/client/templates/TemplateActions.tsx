import { useState } from 'react'
import { Button, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { Dialog } from '../design/Controls.tsx'
import s from './templates.module.css'

type Props = {
  zh: boolean
  title: string
  busy?: boolean
  archived?: boolean
  edit?: () => void
  copy: () => void
  archive?: () => void
  remove?: () => void
  reset?: boolean
}

export function TemplateActions({ zh, title, busy, archived, edit, copy, archive, remove, reset }: Props) {
  const t = (cn: string, en: string) => zh ? cn : en
  const [open, toggle] = useState(false)
  const [confirm, ask] = useState(false)
  const destructive = reset ? t('恢复默认', 'Reset to default') : t('删除', 'Delete')
  return (
    <>
      <div className={s.split}>
        {edit && <Button disabled={busy} onClick={edit}>
          {archived ? t('恢复', 'Restore') : t('编辑', 'Edit')}
        </Button>}
        <Menu
          listClassName={s.actionsMenu}
          compact portal align="end"
          open={open}
          onClose={() => toggle(false)}
          items={[
            { id: 'copy', label: t('复制为个人模板', 'Copy to personal') },
            ...(archive && !archived ? [{ id: 'archive', label: t('归档', 'Archive') }] : []),
            ...(remove ? [{ id: 'remove', label: destructive, danger: true }] : []),
          ]}
          onSelect={action => {
            toggle(false)
            if (action === 'copy') copy()
            if (action === 'archive') archive?.()
            if (action === 'remove') ask(true)
          }}
          anchor={
            <Button disabled={busy} aria-label={t('更多模板操作', 'More template actions')}
              aria-haspopup="menu" aria-expanded={open} onClick={() => toggle(!open)}>
              {!edit && t('更多', 'More')}
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6"
                  strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Button>
          }
        />
      </div>
      {confirm && remove && (
        <Dialog title={reset ? t('恢复内置模板？', 'Reset to original?') : t('删除个人模板？', 'Delete personal template?')}
          zh={zh} close={() => ask(false)}>
          <p>{reset
            ? t('将移除「' + title + '」的个人修改。', 'Discard local changes to “' + title + '”.')
            : t('将永久删除「' + title + '」，此操作无法撤销。', 'Permanently delete “' + title + '”? This cannot be undone.')}</p>
          <div className={s.bar}>
            <Button disabled={busy} onClick={() => ask(false)}>{t('取消', 'Cancel')}</Button>
            <Button disabled={busy} className={s.error} onClick={() => { ask(false); remove() }}>
              {reset ? destructive : t('确认删除', 'Confirm deletion')}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
