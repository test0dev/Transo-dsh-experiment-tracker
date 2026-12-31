import type { Project } from './projects.ts'
import { canUseLocal } from './access.ts'
import { localOwner } from './identity.ts'
import { projectPrefix } from './keys.ts'
const prefix = projectPrefix()

export function projectRow(project: Project) {
  if (!canUseLocal(project, localOwner.id, 'write')) throw Error('Forbidden')
  return { key: prefix + project.id, raw: JSON.stringify(project) }
}

// V1 adapter for compatibility with existing callers.
export function saveProject(storage: Storage, project: Project) {
  const { key, raw } = projectRow(project)
  storage.setItem(key, raw)
}

export function loadProjects(storage: Storage) {
  const rows = new Map<string, string>()
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (key?.startsWith(prefix)) rows.set(key, storage.getItem(key) ?? 'null')
  }
  return restoreProjects(rows)
}

export function restoreProjects(rows: Map<string, string>) {
  const projects: Project[] = []
  for (const [key, raw] of rows) {
    if (!key?.startsWith(prefix)) continue
    const id = key.slice(prefix.length)
    try {
      const p = JSON.parse(raw)
      if (!p || (p.responsible !== undefined && typeof p.responsible !== 'string')) continue
      if (
        p.id === id &&
        p.ownerId === localOwner.id &&
        typeof p.name === 'string' &&
        typeof p.path === 'string' &&
        (p.workspaceId === undefined || (typeof p.workspaceId === 'string' && !!p.workspaceId)) &&
        (p.memberNames === undefined ||
          (Array.isArray(p.memberNames) &&
            p.memberNames.every((name: unknown) => typeof name === 'string' && name.trim()))) &&
        typeof p.intro === 'string' &&
        Array.isArray(p.history) &&
        p.history.length &&
        p.history.every(
          (r: Project['history'][number]) =>
            Number.isFinite(r.time) &&
            Math.abs(r.time) < 8.64e15 &&
            ['planning', 'running', 'review', 'completed', 'stopped'].includes(r.stage) &&
            typeof r.conclusion === 'string' &&
            Array.isArray(r.files) &&
            r.files.every((s) => typeof s === 'string') &&
            Array.isArray(r.evidence) &&
            r.evidence.every((s) => typeof s === 'string'),
        )
      )
        projects.push({ ...p, updated: Number.isFinite(p.updated) ? p.updated : p.history.at(-1).time })
    } catch {
      /* Ignore an unreadable record without hiding other projects. */
    }
  }
  return projects
}
