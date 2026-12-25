import { reservedCodes } from '../data/database.ts'
import { suggestProjectCode } from '../data/projects.ts'
import { createProject } from '../data/database.ts'
import { useState, type FormEvent } from 'react'
import { Button, IconFolderCloseRegular, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { lifecycle, type Project } from './demo.ts'
import { remember } from './directory.ts'
import { ResponsibleField } from './LabReferenceFields.tsx'
import { localOwner } from './members.ts'
import type { FileActions } from './fileActions.ts'
import css from './page.module.css'

export function CreateProjectDialog({
  zh,
  projects,
  pickDirectory,
  close,
  save,
}: {
  zh: boolean
  projects: Project[]
  pickDirectory: FileActions['pickDirectory']
  close: () => void
  save: (project: Project) => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [directory, choose] = useState<string>()
  const [error, warn] = useState('')

  const [preset] = useState(() => suggestProjectCode((code) => reservedCodes.projects.includes(code) || projects.some((p) => p.code === code)))
  const [id] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)

  async function selectDirectory() {
    setPicking(true)
    try {
      const selected = await pickDirectory()
      if (selected !== null) {
        choose(selected)
        warn('')
      }
    } catch {
      warn(t('无法打开目录选择器，请重试。', 'Could not open the folder picker. Please retry.'))
    } finally {
      setPicking(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || picking) return
    const form = new FormData(event.currentTarget)
    const field = (key: string) => String(form.get(key) ?? '').trim()
    const name = field('name')
    if (!name) return warn(t('请填写项目名称', 'Enter a project name'))
    const code = field('code').toUpperCase()
    if (!/^[A-Z]{4}$/.test(code))
      return warn(t('项目编号须为四位英文字母', 'Use four letters for the project code'))
    if (reservedCodes.projects.includes(code) || projects.some((p) => p.code === code))
      return warn(t('项目编号已被使用', 'Project code already in use'))
    if (directory && projects.some((p) => p.path === directory))
      return warn(
        t('该目录已关联其他项目，请选择其他目录', 'This folder is already linked to another project.'),
      )

    const time = Date.now()
    setBusy(true)
    warn('')
    try {
      const project = await createProject({
        id,
        code,
        ownerId: localOwner.id,
        name,
        path: directory ?? '',
        memberNames: form.getAll('memberNames').map(String),
        responsible: field('responsible'),
        intro: field('intro'),
        history: [lifecycle('planning', time)],
        updated: time,
      })
      if (!directory) remember({ root: project.path, entries: [] })
      save(project)
    } catch (error) {
      const reason = error instanceof Error ? error.message : ''
      if (reason === 'duplicate-code') warn(t('项目编号已被使用，请更换。', 'Project code already in use.'))
      else if (reason === 'conflict')
        warn(t('该工作区已绑定项目，请选择其他目录。', 'Workspace already linked to a project.'))
      else if (reason === 'workspace')
        warn(
          t(
            '无法创建 DSH 工作区，请检查目录和权限后重试。',
            'Could not create DSH workspace. Check the folder and permissions.',
          ),
        )
      else if (reason === 'outdated-host')
        warn(
          t(
            '项目创建失败，当前后端不支持新建项目。请完全退出并重新启动 Transo 后重试。',
            'Project creation failed. Restart Transo to load the updated plugin and retry.',
          ),
        )
      else warn(t('项目创建失败，请重试。', 'Could not create the project. Please retry.'))
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={t('新建项目', 'New project')}
      closeLabel={t('关闭', 'Close')}
      onClose={() => {
        if (!busy && !picking) close()
      }}
      className={css.editDialog}
    >
      <form className={css.dialogForm} onSubmit={submit}>
        <label>
          {t('项目名称', 'Project name')} *
          <Input autoFocus name="name" required maxLength={80} onChange={() => warn('')} />
        </label>
        <label>
          {t('项目编号', 'Project code')} *
          <Input
            name="code"
            required
            defaultValue={preset}
            maxLength={4}
            pattern="[A-Za-z]{4}"
            onChange={(event) => {
              event.target.value = event.target.value.toUpperCase()
              warn('')
            }}
          />
          <small>{t('四位英文字母，创建后固定。', 'Four letters. Fixed after creation.')}</small>
        </label>
        <ResponsibleField zh={zh} self memberNames={[]} />
        <label>
          {t('项目简介', 'Description')}
          <textarea name="intro" rows={3} placeholder={t('选填', 'Optional')} />
        </label>
        <div className={css.projectFolder}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            icon={<IconFolderCloseRegular size={16} />}
            disabled={busy || picking}
            onClick={selectDirectory}
          >
            {t('选择目录', 'Choose folder')}
          </Button>
          <small>
            {directory ??
              t('默认在 ~/Transo/Projects 下新建目录', 'New folders default to ~/Transo/Projects')}
          </small>
        </div>
        {error && <small role="alert">{error}</small>}
        <div className={css.dialogButtons}>
          <Button type="button" disabled={busy || picking} onClick={close}>
            {t('取消', 'Cancel')}
          </Button>
          <Button variant="primary" type="submit" disabled={busy || picking}>
            {busy ? t('创建中…', 'Creating…') : t('创建', 'Create')}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
