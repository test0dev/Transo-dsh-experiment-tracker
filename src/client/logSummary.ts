// Hide bracketed metadata in compact views only. A note's time may differ from its creation time.
const timestamp = /^[\[【](?:\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?|\d{1,2}:\d{2})(?:[ \t]+([^\]】\n]+))?[\]】](?!\()\s*/u

export function logSummary(text: string, code?: string) {
  const note = text.trim()
  const prefix = timestamp.exec(note)
  const body = note.slice(prefix?.[0].length ?? 0)
  const content = code && body.startsWith(code + ' ') ? body.slice(code.length).trimStart() : body
  return [prefix?.[1]?.trim(), content].filter(Boolean).join(' · ')
}
