import { readdir, lstat, readFile, realpath } from 'node:fs/promises'
import { join } from 'node:path'

const visible = (name) => name && !name.startsWith('.') && name !== 'node_modules' && !/[\\/:\0]/.test(name)

// Only enumerate metadata. The selected file is opened separately, within the registered root.
export async function directoryIndex(root, documents = new Map()) {
  const entries = []
  async function visit(parent) {
    const dir = join(root, parent)
    if (parent && (await realpath(dir)) !== dir) return
    for (const e of await readdir(dir, { withFileTypes: true })) {
      if (!visible(e.name) || (!e.isDirectory() && !e.isFile())) continue
      const path = parent ? parent + '/' + e.name : e.name
      try {
        const info = await lstat(join(root, path))
        if (!info.isDirectory() && !info.isFile()) continue
        entries.push({
          path,
          folder: info.isDirectory(),
          size: info.size,
          modified: info.mtimeMs,
          ...documents.get(path),
        })
        if (info.isDirectory()) await visit(path)
      } catch (error) {
        if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code)) throw error
      }
    }
  }
  await visit('')
  return { root, entries }
}

export async function directoryFile(root, path) {
  if (typeof path !== 'string' || !path.split('/').every(visible)) throw Error('invalid')
  const full = join(root, path)
  if ((await realpath(full)) !== full) throw Error('invalid')
  const stat = await lstat(full)
  if (!stat.isFile() || stat.size > 16 * 1024 * 1024) throw Error('invalid')
  return new Response(await readFile(full), {
    headers: { 'cache-control': 'no-store', 'content-type': 'application/octet-stream' },
  })
}
