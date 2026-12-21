import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'

// Design, wet lab, reporting, complete, stopped.
const tones = ['neutral', 'info', 'warning', 'success', 'danger'] as const

export const experimentTone = (status: number) => tones[status] ?? 'neutral'

export function ExperimentStatus({status, labels}: {status: number, labels: string[]}) {
  return <Tag tone={experimentTone(status)}>{labels[status]}</Tag>
}
