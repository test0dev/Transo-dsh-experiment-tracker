import { outputPath, writeOutput } from './experimentFiles.js'
import { bindWorkspace } from './projectWorkspace.js'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { designKey, projectPrefix, experimentPrefix } from '../data/keys.ts'

// The local archive never travels with the plugin. Only the host chooses its path.
export function exampleRows(dir, fallback, repository) {
  const file = join(dir, 'backups', 'mock-data.json')
  const { projects, experiments, designs } = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : { projects: [], experiments: [], designs: fallback }
  return mergeRows(repository, projects, experiments, designs)
}

function mergeRows(repository, projects, experiments, designs) {
  experiments.sort((a, b) => a.code.localeCompare(b.code))
  const rows = {}
  for (const [prefix, items] of [
    [projectPrefix(), projects],
    [experimentPrefix, experiments],
  ]) {
    for (const item of items) {
      const key = prefix + item.id
      const current = repository.read(key)
      if (current === null) rows[key] = JSON.stringify(item)
      else if (JSON.parse(current).code !== item.code) throw Error('conflict')
    }
  }
  rows[designKey] = JSON.stringify(designs)
  return rows
}

// One portable demo. IDs are stable across imports; directory and workspace IDs are local.
export async function importDemo(
  repository,
  workspaces,
  data = JSON.parse(
    readFileSync(
      new URL(
        import.meta.url.endsWith('/src/host/examples.js')
          ? '../../examples/whey.json'
          : '../examples/whey.json',
        import.meta.url,
      ),
      'utf8',
    ),
  ),
) {
  const { project, experiments, designs, outputs } = data
  if (
    !/^[a-f0-9-]{36}$/.test(project.id) ||
    experiments.some((e) => e.project !== project.id) ||
    designs.some((d) => d.file?.projectId !== project.id)
  )
    throw Error('invalid')
  const key = projectPrefix() + project.id
  const registry = workspaces?.registry()
  const current = JSON.parse(repository.read(key) ?? 'null')
  const bound = current ?? (await bindWorkspace({ ...project, path: '' }, registry, workspaces?.base))
  if (bound.code !== project.code || !registry?.get(bound.workspaceId)) throw Error('workspace')
  const rows = mergeRows(repository, [bound], experiments, designs)
  const undo = []
  try {
    for (const { path, text } of outputs) {
      const [, code, folder, name] = path.split('/')
      if (
        !experiments.some((e) => e.code === code && e.files.includes(path)) ||
        path !== outputPath(code, folder, name)
      )
        throw Error('invalid')
      writeOutput(bound, registry, code, { folder, name, text }, undo, true)
    }
    repository.write(rows, false, undefined, true)
  } catch (error) {
    for (const restore of undo.reverse()) restore()
    throw error
  }
  return bound
}
