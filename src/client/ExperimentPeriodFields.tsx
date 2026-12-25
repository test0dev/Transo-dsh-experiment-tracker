import { Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Experiment } from '../data/projects.ts'
import { validRange } from '../data/planning.ts'

export function readPeriod(form: FormData, current?: Experiment) {
  const start = String(form.get('start') ?? '')
  const end = String(form.get('end') ?? '')
  if (!start && !end && current && !current.start.includes('T'))
    return { start: current.start, end: current.end }
  return validRange({ start, end, allDay: false }) ? { start, end } : null
}

export function ExperimentPeriodFields({ zh, current }: { zh: boolean; current?: Experiment }) {
  const timed = !current || current.start.includes('T')
  return (
    <>
      {current?.start && !timed && (
        <small>
          {zh ? '原计划' : 'Current plan'} · {current.start} – {current.end}
          {zh ? '（留空保留原日期）' : ' (leave blank to keep dates)'}
        </small>
      )}
      <label>
        {zh ? '计划开始时间' : 'Planned start'}
        {timed && ' *'}
        <Input
          name="start"
          type="datetime-local"
          required={timed}
          defaultValue={timed ? current?.start : ''}
        />
      </label>
      <label>
        {zh ? '计划结束时间' : 'Planned end'}
        {timed && ' *'}
        <Input name="end" type="datetime-local" required={timed} defaultValue={timed ? current?.end : ''} />
      </label>
    </>
  )
}
