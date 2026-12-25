import { isClosed, type Experiment, type Project } from '../data/projects.ts'

export { isClosed }
export const active = (e: Experiment) => e.status < 3
export const openProject = (p: Project) => !isClosed(p.history.at(-1)!.stage)
