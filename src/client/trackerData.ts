import { demoMode } from '../data/storage.ts'
import { persist, records } from '../data/database.ts'
import { experimentPrefix } from '../data/keys.ts'
import { restoreProjects, projectRow } from '../data/projectStore.ts'
import { demo, type Experiment, type Project, type Picture } from './demo.ts'

export function readTracker(previous?: typeof demo) {
  const enabled = demoMode.read() === 'enabled'
  const source = enabled && previous?.projects.some((p) => p.path.startsWith('examples/')) ? previous : demo
  const projects = restoreProjects(
    records(),
    enabled ? source.projects.filter((p) => p.path.startsWith('examples/')) : [],
  )
  const experiments = enabled ? source.experiments.filter((e) => demo.experiments.some((d) => d.id === e.id)) : []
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
