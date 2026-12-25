import { mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

// DSH canonicalizes the path and returns the original workspace on retries.
export async function bindWorkspace(project, registry, base = join(homedir(), 'Transo', 'Projects')) {
  if (!registry?.create) throw Error('workspace')
  let root = project.path
  if (root && !isAbsolute(root)) throw Error('workspace')
  try {
    if (!root) {
      root = join(base, project.id)
      await mkdir(root, { recursive: true, mode: 0o700 })
    }
    const workspace = await registry.create(root, project.name)
    if (!workspace?.id || !workspace.path) throw Error()
    return {
      ...project,
      path: (project.path || workspace.path).replaceAll('\\', '/'),
      workspaceId: workspace.id,
    }
  } catch {
    throw Error('workspace')
  }
}
