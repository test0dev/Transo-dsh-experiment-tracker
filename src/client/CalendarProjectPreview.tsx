import { recordSummary } from './RecordMarkdown.tsx'
import { useLayoutEffect, useRef } from 'react'
import { Button } from './design/Controls.tsx'
import { currentResult, type Project, type Experiment } from './projectModel.ts'
import { StageTag, resultLabel } from './ProjectLifecycle.tsx'
import { ExperimentStatus, experimentLabels } from './ExperimentStatus.tsx'
import {
  projectCompletedOn,
  experimentPeriod,
  experimentProgress,
  projectPeriod,
  localDate,
} from './calendarModel.ts'
import { memberLabel } from './members.ts'
import s from './calendar.module.css'

export type ProjectPreview = {
  project: Project
  experiment?: Experiment
  x: number
  top: number
  bottom: number
}

export function CalendarProjectPreview({
  preview,
  experiments,
  zh,
  open,
  close,
}: {
  preview: ProjectPreview
  experiments: Experiment[]
  zh: boolean
  open: (id: string, experiment?: Experiment) => void
  close: () => void
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const panel = useRef<HTMLDivElement>(null)
  const { project, experiment } = preview
  const item = experiment ?? project
  const labels = experimentLabels(zh)
  const result = currentResult(project)
  const rows = experiments.filter((row) => row.project === project.id)
  const { total, completed, stopped, percent: average } = experimentProgress(rows)
  const percent = experiment?.progress ?? average
  const progressLabel = experiment
    ? t('实验进度', 'Experiment progress')
    : t('实验平均进度', 'Average experiment progress')
  const period = experiment
    ? experimentPeriod(experiment, projectCompletedOn(project))
    : projectPeriod(project, rows)
  const summary = recordSummary(experiment
    ? (experiment.status === 3 && experiment.report) || experiment.summary
    : result.conclusion || project.intro)
  useLayoutEffect(() => {
    const card = panel.current!
    card.showPopover()
    function position() {
      // Leave the adjacent row clickable, including taller rows in the overflow list.
      const gap = preview.bottom - preview.top + 8
      const below = window.innerHeight - 12 - preview.bottom - gap
      const above = preview.top - gap - 12
      card.style.maxHeight = ''
      const down = card.offsetHeight <= below || below >= above
      card.style.maxHeight = Math.max(0, down ? below : above) + 'px'
      const { width, height } = card.getBoundingClientRect()
      card.style.left = Math.max(12, Math.min(preview.x - width / 2, window.innerWidth - width - 12)) + 'px'
      card.style.top = (down ? preview.bottom + gap : preview.top - height - gap) + 'px'
    }
    position()
    card.focus({ preventScroll: true })
    const dismiss = (event: Event) => {
      if (event.target !== card) card.hidePopover()
    }
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', position)
    return () => {
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', position)
    }
  }, [preview])
  return (
    <div
      ref={panel}
      className={s.preview}
      popover="auto"
      tabIndex={-1}
      role="dialog"
      aria-label={item.name}
      onToggle={(e) => {
        if (e.newState === 'closed') close()
      }}
    >
      <div className={s.previewRow}>
        {experiment ? (
          <ExperimentStatus status={experiment.status} labels={labels} />
        ) : (
          <StageTag stage={result.stage} zh={zh} />
        )}
        <Button size="sm" aria-label={t('关闭', 'Close')} onClick={() => panel.current?.hidePopover()}>
          ×
        </Button>
      </div>
      <h2>
        {item.code && item.code + ' · '}
        {item.name}
      </h2>
      {experiment && <small>{project.name}</small>}
      <small>
        {t('负责人', 'Owner')} {(!experiment && project.responsible) || memberLabel(item.ownerId, zh)} ·{' '}
        {period
          ? experiment?.start.includes('T')
            ? experiment.start.replace('T', ' ') + ' – ' + experiment.end.replace('T', ' ')
            : period.start + ' – ' + period.end
          : t('立项', 'Opened') + ' ' + localDate(new Date(project.history[0]!.time))}
      </small>
      {summary && (
        <p title={summary}>
          {!experiment && result.conclusion && resultLabel(result, zh) + ' · '}
          {summary}
        </p>
      )}
      <div className={s.previewRow}>
        <span>{progressLabel}</span>
        <strong>{percent === null ? '—' : percent + '%'}</strong>
      </div>
      {percent !== null && <progress max={100} value={percent} aria-label={progressLabel} />}
      <div className={s.previewRow}>
        {experiment ? (
          <Button size="sm" onClick={() => open(project.id)}>
            {t('查看项目', 'View project')}
          </Button>
        ) : (
          <small>
            {total
              ? t(`已完成 ${completed} / ${total}`, `${completed} of ${total} complete`)
              : stopped
                ? t('无有效实验', 'No active data')
                : t('暂无实验', 'No experiments')}
            {stopped > 0 && t(` · 已终止 ${stopped}`, ` · ${stopped} stopped`)}
          </small>
        )}
        <Button variant="primary" size="sm" onClick={() => open(project.id, experiment)}>
          {experiment ? t('查看实验', 'View experiment') : t('查看项目', 'View project')}
        </Button>
      </div>
    </div>
  )
}
