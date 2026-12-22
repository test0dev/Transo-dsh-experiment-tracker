import type { Project } from './projects.ts'
import { canUseLocal } from './access.ts'
import { localOwner } from './identity.ts'
import { projectPrefix } from './keys.ts'
const prefix = projectPrefix()

// Demo timelines are relative to today. Only persist their assigned person.
export function saveProject(storage: Storage, project: Project) {
  if (!canUseLocal(project, localOwner.id, 'write')) throw Error('Forbidden')
  const value = project.path.startsWith('examples/') ? { responsible: project.responsible } : project
  storage.setItem(prefix + project.id, JSON.stringify(value))
}

export function loadProjects(storage: Storage, defaults: Project[]) {
  const projects = new Map(defaults.map((p) => [p.id, p]))
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (!key?.startsWith(prefix)) continue
    const id = key.slice(prefix.length)
    try {
      const p = JSON.parse(storage.getItem(key) ?? 'null')
      if (!p || (p.responsible !== undefined && typeof p.responsible !== 'string')) continue
      const existing = projects.get(id)
      if (existing) projects.set(id, { ...existing, responsible: p.responsible })
      else if (
        p.id === id &&
        p.ownerId === localOwner.id &&
        typeof p.name === 'string' &&
        typeof p.path === 'string' &&
        typeof p.intro === 'string' &&
        Array.isArray(p.history) &&
        p.history.length &&
        p.history.every(
          (r: Project['history'][number]) =>
            Number.isFinite(r.time) &&
            ['planning', 'running', 'review', 'completed', 'stopped'].includes(r.stage) &&
            typeof r.conclusion === 'string' &&
            Array.isArray(r.files) &&
            Array.isArray(r.evidence),
        )
      )
        projects.set(id, p)
    } catch {
      /* Ignore an unreadable record without hiding other projects. */
    }
  }
  return [...projects.values()]
}
