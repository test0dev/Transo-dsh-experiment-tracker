// The chat URL is a lookup key only. It never carries a file path or a command.
export type LabLink = { entity: string; id: string }

export function resourceLink({ entity, id }: LabLink) {
  return 'transo-lab://' + entity + '/' + encodeURIComponent(id)
}

export function parseResourceLink(href: string): LabLink | undefined {
  const match = /^transo-lab:\/\/([a-z]+)\/([^/?#]+)$/.exec(href)
  if (!match) return
  try {
    const id = decodeURIComponent(match[2]!)
    if (id && !/[\x00-\x1f/\\]/.test(id)) return { entity: match[1]!, id }
  } catch { /* Ignore malformed links. */ }
}
