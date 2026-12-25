import { ExperimentPeriodFields, readPeriod } from './ExperimentPeriodFields.tsx'
import { useState, type FormEvent } from 'react'
import { Button, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { newExperiment, type Experiment, type Project } from '../data/projects.ts'
import { commitExperiment } from './trackerData.ts'
import css from './page.module.css'

export function CreateExperiment({
  project,
  zh,
  onCreated,
}: {
  project: Project
  zh: boolean
  onCreated: (experiment: Experiment) => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [open, show] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const close = () => {
    if (!busy) show(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    if (!name) return warn(t('请填写实验名称', 'Enter an experiment name'))
    const period = readPeriod(form)
    if (!period)
      return warn(t('请填写起止时间，结束时间须晚于开始时间。', 'Enter a start and a later end time.'))
    const experiment = {
      ...newExperiment(project.id, name, String(form.get('summary') ?? '').trim()),
      ...period,
    }
    setBusy(true)
    try {
      await commitExperiment(experiment, null)
      onCreated(experiment)
    } catch (error) {
      if (error instanceof Error && error.message === 'sequence-full') {
        setBusy(false)
        return warn(t('此项目的四位实验编号已用完。', 'All experiment codes for this project are in use.'))
      }
      warn(t('实验创建失败，请重试。', 'Could not create the experiment. Please retry.'))
      setBusy(false)
    }
  }

  return (
    <>
      <Button
        variant="primary"
        onClick={() => {
          warn('')
          show(true)
        }}
      >
        {t('＋ 新建实验', '＋ Experiment')}
      </Button>
      {open && (
        <Modal
          open
          title={t('新建实验', 'New experiment')}
          onClose={close}
          closeLabel={t('关闭', 'Close')}
          className={css.editDialog}
        >
          <form className={css.dialogForm} onSubmit={submit}>
            <small>
              {t('所属项目', 'Project')} · {project.code} {project.name}
            </small>
            <label>
              {t('实验名称', 'Experiment name')} *
              <Input name="name" autoFocus required maxLength={120} onChange={() => warn('')} />
            </label>
            <div className={css.fields}>
              <ExperimentPeriodFields zh={zh} />
            </div>
            <label>
              {t('实验摘要', 'Summary')}
              <textarea name="summary" rows={3} placeholder={t('选填', 'Optional')} />
            </label>
            {error && <small role="alert">{error}</small>}
            <div className={css.dialogButtons}>
              <Button type="button" disabled={busy} onClick={close}>
                {t('取消', 'Cancel')}
              </Button>
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? t('创建中…', 'Creating…') : t('创建', 'Create')}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
