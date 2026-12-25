import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'

// Design, wet lab, reporting, complete, stopped.
const tones = ['neutral', 'info', 'warning', 'success', 'danger'] as const

export const experimentTone = (status: number) => tones[status] ?? 'neutral'

export function ExperimentStatus({status, labels}: {status: number, labels: string[]}) {
  return <Tag tone={experimentTone(status)}>{labels[status]}</Tag>
}

export const experimentLabels=(zh:boolean)=>zh
  ? ['方案设计','湿实验','报告整理','已完成','已终止']
  : ['Design','In progress','Reporting','Completed','Stopped']
