import { documentPaths } from '../data/experimentDocuments.ts'
import { load } from './design/model.ts'
import { useState } from 'react'
import { Button, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { deleteExperiment, type DeletionResult } from '../data/database.ts'
import type { Experiment } from '../data/projects.ts'
import css from './page.module.css'

export function DeleteExperiment({
  experiment,
  workspace,
  zh,
  onDeleted,
}: {
  workspace: boolean
  experiment: Experiment
  zh: boolean
  onDeleted: (result: DeletionResult) => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const [target, setTarget] = useState<Experiment>()
  const [designs, setDesigns] = useState<string[]>([])
  const files = [...new Set([...(target?.files ?? []), ...designs, ...(workspace && target ? documentPaths(target) : [])])]
  const [confirmation, setConfirmation] = useState('')
  const [removeOutputs, choose] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const code = confirmation.trim().toUpperCase()
  const images = new Set(
    [...(target?.logs ?? []), ...(target?.events ?? [])].flatMap(
      (entry) => entry.pictures?.map((pic) => pic.src) ?? [],
    ),
  ).size
  function close() {
    if (!busy) setTarget(undefined)
  }
  async function remove() {
    if (!target || !target.code || target.code !== code || busy) return
    setBusy(true)
    try {
      const result = await deleteExperiment(target, code, removeOutputs, designs)
      onDeleted(result)
    } catch (err) {
      const reason = err instanceof Error ? err.message : ''
      warn(
        reason === 'conflict'
          ? t('实验已变更，请关闭并重新确认。', 'The experiment changed. Close and confirm again.')
          : reason === 'outdated-host'
            ? t('请完全退出并重启 Transo 后重试。', 'Restart Transo and try again.')
            : t('删除失败，请检查文件权限后重试。', 'Deletion failed. Check file permissions and retry.'),
      )
      setBusy(false)
    }
  }
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className={css.deleteExperiment}
        onClick={() => {
          setConfirmation('')
          choose(false)
          warn('')
          setDesigns(
            load(zh).items.flatMap((d) => (d.file?.experimentId === experiment.id ? [d.file.path] : [])),
          )
          setTarget(experiment)
        }}
      >
        {t('删除实验', 'Delete experiment')}
      </Button>
      {target && (
        <Modal
          open
          title={t('确认删除实验', 'Confirm experiment deletion')}
          onClose={close}
          closeLabel={t('关闭', 'Close')}
          className={css.editDialog}
        >
          <div className={css.dialogForm}>
            <strong>
              {target.code} · {target.name}
            </strong>
            <div>
              {t(
                '实验记录、方案、日志和报告将永久删除。项目成果将解除关联，待办和计时器会保留。',
                'The record, protocol, logs and report will be permanently deleted. Project results, tasks and timers will be unlinked and kept.',
              )}
            </div>
            <fieldset className={css.picks}>
              <legend>{t('实验产物', 'Experiment files')}</legend>
              {files.length || images ? (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={removeOutputs}
                      disabled={busy}
                      onChange={(e) => choose(e.target.checked)}
                    />
                    {t(
                      '同时将独占文件和日志图片移入回收目录',
                      'Also move exclusive files and log images to recovery folders',
                    )}
                  </label>
                  <small>
                    {t(
                      '默认保留全部文件。关联文件可能包括原始数据，请先核对清单。其他实验或项目成果引用的文件会保留。',
                      'Files are kept by default. Check for raw data before moving files. Shared files are kept.',
                    )}
                  </small>
                  <details>
                    <summary>
                      {t('关联文件', 'Linked files')} {files.length} · {t('日志图片', 'Log images')} {images}
                    </summary>
                    {files.map((path) => (
                      <div key={path}>{path}</div>
                    ))}
                  </details>
                </>
              ) : (
                <small>{t('没有关联文件或日志图片。', 'No linked files or log images.')}</small>
              )}
            </fieldset>
            <label>
              {t('输入实验编号以确认删除', 'Enter the experiment code to confirm')} · {target.code}
              <Input
                autoComplete="off"
                value={confirmation}
                disabled={busy}
                onChange={(e) => setConfirmation(e.target.value)}
              />
            </label>
            {error && <small role="alert">{error}</small>}
            <div className={css.dialogButtons}>
              <Button type="button" onClick={close} disabled={busy}>
                {t('取消', 'Cancel')}
              </Button>
              <Button
                type="button"
                className={css.deleteExperiment}
                variant="outline"
                disabled={busy || code !== target.code}
                onClick={remove}
              >
                {busy ? t('删除中…', 'Deleting…') : t('确认删除', 'Confirm deletion')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
