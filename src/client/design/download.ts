import { save } from '../saveFile.ts'
import { reservedCodes } from '../../data/database.ts'
import { designCsv } from './designCsv.ts'
import { encodeDesign } from '../../data/designFile.ts'
import { load } from './model.ts'
import { designTitle, nextCode } from '../../data/designCode.ts'
import { PDFDocument } from 'pdf-lib'
import { exportSvg } from './Board.tsx'
import type { Design } from './model.ts'

export type Format = 'CSV' | 'SVG' | 'PNG' | 'PDF' | 'TXT' | 'JSON'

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
  if (format === 'CSV') return new Blob([designCsv(d, zh)], { type: 'text/csv;charset=utf-8' })
  if (format === 'JSON') {
    const { file, ...exported } = d
    return new Blob([JSON.stringify({ schemaVersion: 1, ...exported }, null, 2) + '\n'], {
      type: 'application/json;charset=utf-8',
    })
  }
  if (format === 'TXT')
    return new Blob([designTitle(d) + '\n\n' + d.notes], { type: 'text/plain;charset=utf-8' })
  const vector = exportSvg(d, zh)
  if (format === 'SVG') return vector
  const png = await rasterize(vector)
  if (format === 'PNG') return png
  const doc = await PDFDocument.create()
  doc.setTitle(designTitle(d))
  const img = await doc.embedPng(await png.arrayBuffer())
  const page = doc.addPage([720, (720 * img.height) / img.width])
  page.drawImage(img, { x: 0, y: 0, ...page.getSize() })
  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' })
}

export async function download(d: Design, format: Format, zh: boolean) {
  const blob = await encode(d, format, zh)
  save(blob, designTitle(d), format.toLowerCase())
}

export function saveCopy(d: Design) {
  const now = Date.now()
  const text = encodeDesign({
    ...d,
    code: nextCode(d.kind, [...load(true).items, ...reservedCodes.designs], d.code),
    id: crypto.randomUUID(),
    created: now,
    updated: now,
  })
  save(new Blob([text], { type: 'application/json' }), d.name, d.kind)
}
