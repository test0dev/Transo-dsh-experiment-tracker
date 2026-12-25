import { useState, useMemo, useLayoutEffect } from 'react'
import { containingFolderAction } from '../fileActions.ts'
import type { DesignHistory } from './history.ts'
import { designExtensions, encodeDesign, readDesign } from '../../data/designFile.ts'
import { DesignBoard } from './DesignBoard.tsx'
import { DesignActions } from './DesignActions.tsx'
import { DesignFileIcon } from './DesignFileIcon.tsx'
import { DesignNotes } from './DesignNotes.tsx'
import { Button } from './Controls.tsx'
import { Editor } from './Designs.tsx'
import type { Design } from '../../data/design.ts'
import page from '../page.module.css'
import s from './design.module.css'

const id = 'transo-experiment-tracker/design'
export const previewDefinition = (title: () => string) => ({
  id,
  extensions: designExtensions,
  loading: 'bytes-complete',
  editText: true,
  title,
})

type TextEditor = {
  draft?: { text: string; status: string }
  edit(text: string, valid: boolean): void
  retry(): void
  discard(): void
}
export type DocumentProps = {
  resourceAddress: string
  content: { data: Uint8Array; editor?: TextEditor }
}

export type DesignTarget = {
  path: string
  data: Design
  editor?: TextEditor
  onStatus?: (status?: string) => void
}

export function DesignPreview({
  resourceAddress,
  content,
  zh,
  openFolder,
  openDesign,
}: DocumentProps & {
  openDesign?: (target: DesignTarget) => void
  zh: boolean
  openFolder?: (path: string) => Promise<boolean>
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [copy, setCopy] = useState<Design>()
  const [stack, setStack] = useState<DesignHistory>({ past: [], future: [] })
  const { editor } = content
  const status = editor?.draft?.status
  const [menu, setMenu] = useState(false)
  const [selection, select] = useState<number[]>([])
  const [target, setTarget] = useState<DesignTarget>()
  useLayoutEffect(() => {
    target?.onStatus?.(status)
  }, [status, target, editor?.draft?.text])
  const text = useMemo(
    () => editor?.draft?.text ?? new TextDecoder().decode(content.data),
    [editor?.draft?.text, content.data],
  )
  let path = resourceAddress
  try {
    path = decodeURIComponent(new URL(resourceAddress).pathname.replace(/^\/session\/[^/]+\//, ''))
  } catch {
    /* Use the original suffix for non-URL resources. */
  }
  const result = useMemo(() => {
    try {
      return { data: readDesign(text, path) }
    } catch (error) {
      return { error }
    }
  }, [text, path])
  const d = result.data
  if (!d) {
    const err = result.error
    return (
      <div className={s.preview}>
        <p role="alert">
          {err instanceof Error && err.message === 'version'
            ? t('暂不支持此设计版本', 'Unsupported design version')
            : t(
                '设计文件格式异常，请检查内容和扩展名。',
                'Invalid design file. Check the content and extension.',
              )}
        </p>
        <details>
          <summary>{t('查看原文', 'View source')}</summary>
          <pre>{text}</pre>
        </details>
      </div>
    )
  }
  if (openDesign) {
    return (
      <section className={[page.page, s.root, s.preview, s.designPreview].join(' ')}>
        <div className={s.row}>
          <div className={s.editorTitle}>
            <DesignFileIcon path={path} size={24} />
            <strong>{d.name}</strong>
            <small>{d.code}</small>
          </div>
          <DesignActions
            d={d}
            zh={zh}
            menu={menu}
            setMenu={setMenu}
            preview
            openFolder={containingFolderAction(path, openFolder)}
            togglePreview={() => {
              const request = { data: d, path, editor }
              setTarget(request)
              openDesign(request)
            }}
          />
        </div>
        <DesignBoard data={d} zh={zh} selection={selection} select={select} />
        <DesignNotes value={d.notes} zh={zh} />
      </section>
    )
  }
  const error = status === 'failed' || status === 'conflict'
  return (
    <section className={[page.page, s.root, s.preview].join(' ')}>
      {!editor && (
        <small role="status">
          {t('原文件不可写。可编辑副本，完成后请另存为。', 'Editing a copy. Use Save as to keep changes.')}
        </small>
      )}
      {editor && (
        <small role="status" className={s.saveStatus}>
          {status === 'saving' ? t('正在保存…', 'Saving…') : status === 'saved' ? t('已保存', 'Saved') : null}
        </small>
      )}
      {editor && error && (
        <p role="alert">
          {status === 'conflict'
            ? t('原文件已更改，请先另存副本。', 'File changed. Save a copy first.')
            : t('保存失败', 'Save failed')}
          {status === 'failed' && <Button onClick={() => editor.retry()}>{t('重试', 'Retry')}</Button>}
          <Button
            onClick={() => {
              setStack({ past: [], future: [] })
              editor.discard()
            }}
          >
            {t('放弃修改并重新读取', 'Discard and reload')}
          </Button>
        </p>
      )}
      <Editor
        key={d.id}
        data={editor ? d : (copy ?? d)}
        zh={zh}
        storageFailed={error}
        stack={stack}
        setStack={setStack}
        openFolder={containingFolderAction(path, openFolder)}
        update={(next) => {
          const value = { ...next, updated: Date.now() }
          if (editor) editor.edit(encodeDesign(value), true)
          else setCopy(value)
        }}
      />
    </section>
  )
}
