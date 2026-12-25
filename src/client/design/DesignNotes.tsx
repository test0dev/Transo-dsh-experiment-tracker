import { useState } from 'react'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import { Button } from './Controls.tsx'
import { notesText } from './notes.ts'
import s from './design.module.css'

export function DesignNotes({
  value,
  zh,
  change,
}: {
  value: string
  zh: boolean
  change?: (text: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const t = (cn: string, en: string) => (zh ? cn : en)
  const title = t('设计说明', 'Design notes')
  if (!value && !change) return null
  return (
    <section className={s.panel + ' ' + s.notes} aria-label={title}>
      <div className={s.row}>
        <strong>{title}</strong>
        {change && (
          <Button variant={editing ? 'primary' : 'outline'} size="sm" onClick={() => setEditing(!editing)}>
            {editing ? t('完成', 'Done') : value ? t('编辑说明', 'Edit notes') : t('添加说明', 'Add notes')}
          </Button>
        )}
      </div>
      {editing && change ? (
        <textarea
          autoFocus
          data-design-text=""
          rows={8}
          aria-label={title}
          value={value}
          placeholder={t('记录设计目的、分组和注意事项…', 'Add the purpose, groups and notes…')}
          onChange={(e) => change(e.target.value)}
        />
      ) : (
        value && (
          <div className={s.notesBody}>
            {value.includes('![') || value.length >= 200000 ? (
              <div style={{ whiteSpace: 'pre-wrap' }}>{value}</div>
            ) : (
              <MarkdownText
                text={notesText(value)}
                labels={{
                  code: { copyLabel: t('复制', 'Copy'), copiedLabel: t('已复制', 'Copied') },
                  footnotes: t('脚注', 'Footnotes'),
                }}
              />
            )}
          </div>
        )
      )}
    </section>
  )
}
