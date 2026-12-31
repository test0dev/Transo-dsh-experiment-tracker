import { persist, records } from '../data/database.ts'
import { experimentPrefix } from '../data/keys.ts'
import { restoreProjects, projectRow } from '../data/projectStore.ts'
import type { Experiment, Project, Picture } from './projectModel.ts'

export function readTracker(previous?: { recent: string[] }) {
  const projects = restoreProjects(records())
  const experiments: Experiment[] = []
  for (const [key, raw] of records()) if (key.startsWith(experimentPrefix)) experiments.push(JSON.parse(raw))
  return { projects, experiments, recent: (previous?.recent ?? []).filter(id=>projects.some(p=>p.id===id)||experiments.some(e=>e.id===id)) }
}

export function commitProject(p: Project) {
  const { key, raw } = projectRow(p)
  return persist({ [key]: raw })
}

export function commitExperiment(e: Experiment, expected?: string | null) {
  return persist({ [experimentPrefix + e.id]: JSON.stringify(e) }, expected)
}

export async function storePicture(pic: Picture): Promise<Picture> {
  if (!pic.src.startsWith('blob:')) return pic
  const blob = await (await fetch(pic.src)).blob()
  const response = await fetch('/api/transo-experiment-tracker/images', { method: 'POST', body: blob })
  if (!response.ok) throw Error('image')
  return { name: pic.name, src: (await response.json()).src }
}
