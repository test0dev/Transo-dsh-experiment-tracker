import type { Experiment, Project, Stage } from './demo.ts'

export const isClosed = (stage: Stage) => stage === 'completed' || stage === 'stopped'
export const active = (e: Experiment) => e.status < 3
export const openProject = (p: Project) => !isClosed(p.history.at(-1)!.stage)
