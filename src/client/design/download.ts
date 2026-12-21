import { PDFDocument } from 'pdf-lib'
import { exportSvg } from './Board.tsx'
import type { Design } from './model.ts'

export type Format = 'SVG' | 'PNG' | 'PDF' | 'TXT' | 'JSON'

// The only raster step: decode the same standalone SVG at print resolution.
async function rasterize(source: Blob) {
  const url = URL.createObjectURL(source)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const buffer = document.createElement('canvas')
    buffer.width = image.naturalWidth * 3
    buffer.height = image.naturalHeight * 3
    const context = buffer.getContext('2d')
    if (!context) throw Error('Raster export unavailable')
    context.drawImage(image, 0, 0, buffer.width, buffer.height)
    return await new Promise<Blob>((resolve, reject) =>
      buffer.toBlob((blob) => (blob ? resolve(blob) : reject(Error('PNG encoding failed'))), 'image/png'),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
async function encode(d: Design, format: Format, zh: boolean) {
  if (format === 'JSON')
    return new Blob([JSON.stringify({ schemaVersion: 1, ...d }, null, 2) + '\n'], {
      type: 'application/json;charset=utf-8',
    })
  if (format === 'TXT') return new Blob([d.name + '\n\n' + d.notes], { type: 'text/plain;charset=utf-8' })
  const vector = exportSvg(d, zh)
  if (format === 'SVG') return vector
  const png = await rasterize(vector)
  if (format === 'PNG') return png
  const doc = await PDFDocument.create()
  doc.setTitle(d.name)
  const img = await doc.embedPng(await png.arrayBuffer())
  const page = doc.addPage([720, (720 * img.height) / img.width])
  page.drawImage(img, { x: 0, y: 0, ...page.getSize() })
  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' })
}

export async function download(d: Design, format: Format, zh: boolean) {
  const blob = await encode(d, format, zh)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = d.name.replace(/[\\/:*?"<>|]/g, '-') + '.' + format.toLowerCase()
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
