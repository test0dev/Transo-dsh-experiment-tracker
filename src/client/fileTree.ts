import type { Entry } from '../data/local.ts'

export const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))

export function ancestors(path: string) {
  const parents = []
  for (let p = parentOf(path); p; p = parentOf(p)) parents.push(p)
  return parents
}

// Keep project-relative keys for opening and editing. Only the visible tree is scoped.
export function fileTree(entries: Entry[], scope: string, links: string[] | undefined, query: string, zh: boolean) {
  const tree = new Map<string, Entry[]>()
  const prefix = scope && scope + '/'
  const linked = !scope && links && new Set(links.flatMap(path => [path, ...ancestors(path)]))
  const references = scope ? (links ?? []).filter(path => !path.startsWith(prefix) && path.toLowerCase().includes(query)) : []
  const included = new Set<string>()
  if (query) for (const { path } of entries) {
    if (!path.startsWith(prefix) || !path.slice(prefix.length).toLowerCase().includes(query)) continue
    included.add(path)
    for (const p of ancestors(path)) included.add(p)
  }
  for (const entry of entries) {
    if (!entry.path.startsWith(prefix) || (linked && !linked.has(entry.path))) continue
    if (query && !included.has(entry.path)) continue
    const parent = parentOf(entry.path)
    const list = tree.get(parent) ?? []
    list.push(entry)
    tree.set(parent, list)
  }
  const collator = new Intl.Collator(zh ? 'zh' : 'en', { numeric: true })
  for (const list of tree.values())
    list.sort((a, b) => Number(b.folder) - Number(a.folder) || collator.compare(a.path, b.path))
  return { tree, references }
}
