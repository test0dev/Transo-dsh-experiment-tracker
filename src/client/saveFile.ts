export function save(blob: Blob, name: string, ext: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name.replace(/[\\/:*?"<>|]/g, '-') + '.' + ext
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
