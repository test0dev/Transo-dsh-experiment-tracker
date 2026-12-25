// Older designs use plain-text headings and middle dots. Only format the displayed copy.
export function notesText(text: string) {
  if (/^ {0,3}(?:```|~~~|#{1,6} |\*\*)/m.test(text)) return text
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      if (/^【[^】]+】$/.test(line)) return '**' + line.slice(1, -1) + '**\n'
      if (/^\s*[·•]\s+/.test(line)) return line.replace(/^(\s*)[·•]\s+/, '$1- ')
      const pair = /^(\p{L}[\p{L}\d]{0,17})(?:：\s*|:\s+)(.+)$/u.exec(line)
      if (pair && !line.includes('://')) return '\n**' + pair[1] + '**　' + pair[2] + '\n'
      return line
    })
    .join('\n')
}
