import { useState, type FormEvent } from 'react'
import { Button, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { lifecycle, type Project } from './demo.ts'
import { remember, type Directory } from './directory.ts'
import { ResponsibleField } from './LabReferenceFields.tsx'
import { localOwner } from './members.ts'
import { FolderPicker } from './ProjectFiles.tsx'
import css from './page.module.css'

export function CreateProjectDialog({
  zh,
  projects,
  close,
  save,
}: {
  zh: boolean
  projects: Project[]
  close: () => void
  save: (project: Project) => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [directory, choose] = useState<Directory>()
  const [error, warn] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (key: string) => String(form.get(key) ?? '').trim()
    const name = field('name')
    if (!name) return warn(t('请填写项目名称', 'Enter a project name'))
    if (!directory?.root) return warn(t('请选择项目根目录', 'Select a project folder'))
    if (projects.some((p) => p.path === directory.root))
      return warn(
        t('该目录已关联其他项目，请选择其他目录', 'This folder is already linked to another project.'),
      )

    remember(directory)
    const time = Date.now()
    save({
      id: crypto.randomUUID(),
      ownerId: localOwner.id,
      name,
      path: directory.root,
      responsible: field('responsible'),
      intro: field('intro'),
      history: [lifecycle('planning', time)],
      updated: time,
    })
  }

  return (
    <Modal
      open
      title={t('新建项目', 'New project')}
      closeLabel={t('关闭', 'Close')}
      onClose={close}
      className={css.editDialog}
    >
      <form className={css.dialogForm} onSubmit={submit}>
        <label>
          {t('项目名称', 'Project name')} *
          <Input autoFocus name="name" required maxLength={80} onChange={() => warn('')} />
        </label>
        <ResponsibleField zh={zh} self />
        <label>
          {t('项目简介', 'Description')}
          <textarea name="intro" rows={3} placeholder={t('选填', 'Optional')} />
        </label>
        <div className={css.projectFolder}>
          <FolderPicker
            label={t('选择项目根目录', 'Select project folder')}
            select={(dir) => {
              choose(dir)
              warn('')
            }}
          />
          <small>
            {directory?.root ??
              t('仅在本机读取文件目录，不上传文件', 'Files are indexed locally, never uploaded.')}
          </small>
        </div>
        {error && <small role="alert">{error}</small>}
        <div className={css.dialogButtons}>
          <Button type="button" onClick={close}>
            {t('取消', 'Cancel')}
          </Button>
          <Button variant="primary" type="submit">
            {t('创建', 'Create')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
