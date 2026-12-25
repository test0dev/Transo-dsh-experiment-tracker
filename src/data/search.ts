import type { Experiment, Project } from './projects.ts'
import MiniSearch from 'minisearch'

export type SearchRow = { id: string; title: string; code?: string; text: string }

// Chinese bigrams work without a dictionary. Keep single characters for short queries.
function tokenize(value: string) {
  const words =
    value
      .normalize('NFKC')
      .toLowerCase()
      .match(/\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu) ?? []
  return words.flatMap((word) => {
    if (!/^\p{Script=Han}/u.test(word)) return [word]
    const chars = Array.from(word)
    return [...chars, ...chars.slice(1).map((c, i) => chars[i] + c)]
  })
}

// Preserve exact lookups by the earlier compact experiment codes.
export function normalizeExperimentCode(value: string) {
  return value.replace(/^([a-z]{4})([0-9]{4})$/i, '$1-$2')
}

export function buildSearch<T extends SearchRow>(rows: T[]) {
  const index = new MiniSearch({ fields: ['title', 'code', 'text'], tokenize })
  const byId = new Map(rows.map((row) => [row.id, row]))
  index.addAll([...byId.values()])
  return (query: string) => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    const normalized = normalizeExperimentCode(q)
    const hits = index.search(q, {
      combineWith: 'AND',
      boost: { code: 5, title: 3 },
      prefix: true,
      fuzzy: (word) => (word.length >= 4 && /^[a-z]+$/i.test(word) ? 0.2 : false),
    })
    // Preserve substring searches, including partial identifiers and punctuation.
    const matches = new Set(hits.map((h) => byId.get(String(h.id))!))
    const exact: T[] = []
    for (const row of rows) {
      const code = row.code?.toLowerCase()
      if (code === q || code === normalized || row.id.toLowerCase() === q) exact.push(row)
      if ([row.title, row.code, row.text].some((v) => v?.toLowerCase().includes(q))) matches.add(row)
    }
    return [...new Set([...exact, ...matches])]
  }
}

export function projectText(p: Project) {
  return [
    p.intro,
    p.responsible,
    ...(p.memberNames ?? []),
    ...p.history.flatMap((h) => [h.conclusion, ...h.files]),
  ].join(' ')
}
export function experimentText(e: Experiment) {
  return [
    e.summary,
    e.plan,
    e.report,
    e.goal,
    e.deliverable,
    ...e.files,
    ...e.materials.flatMap((m) => [m.name, m.code, m.locationText]),
    ...e.logs.map((l) => l.text),
  ].join(' ')
}
