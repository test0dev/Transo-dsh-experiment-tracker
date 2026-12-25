import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync, existsSync } from 'node:fs'
import { entries, template, type Library } from '../src/client/templates/library.ts'
import { markdownPreview, jsonPreview } from '../src/data/protocol/preview.ts'
import { findHits, sections, emptyBody } from '../src/data/protocol/model.ts'
import { safeBody } from '../src/data/protocol/validate.ts'
import { initial } from '../src/client/design/model.ts'
import { referenceDesign, resolveDesigns } from '../src/client/templates/designLink.ts'
import { parsePreferences } from '../src/client/preferences.ts'

const root = new URL('../resources/protocols/', import.meta.url)
const library: Library = {
  catalog: JSON.parse(readFileSync(new URL('catalog.json', root), 'utf8')),
  favorites: [],
  docs: [],
}
const filters = { query: '', origin: '', domain: '', starred: false }
test('protocol catalog covers all methods, assets, records and JSON round trips', () => {
  const rows = entries(library, filters, true)
  assert.equal(rows.length, 40)
  const hits = rows.flatMap((r) => r.hits!)
  assert.equal(hits.length, 69)
  assert.equal(new Set(hits.map((h) => h.method.id)).size, 69)
  for (const hit of hits) {
    const b = template(hit)
    for (const name of [hit.project.id, b.art])
      assert.ok(existsSync(new URL('illustrations/' + name + '.svg', root)))
    assert.equal(b.sections.length, 15)
    assert.ok(b.blocks.some((block) => block.kind === 'table' && block.section === 11))
    assert.deepEqual(safeBody(JSON.parse(JSON.stringify(b))), b)
  }
})
test('protocol search retains the selected product, domain and favorite filters', () => {
  const hits = library.catalog.flatMap((p) => findHits(p, '23225'))
  const hit = hits.find((h) => h.source?.sku?.includes('23225'))!
  assert.ok(hit)
  assert.equal(template(hit).refs[0], hit.source)
  const saved = { ...library, favorites: [hit.project.id] }
  assert.equal(
    entries(saved, { ...filters, starred: true, domain: hit.project.domain }, false).length,
    1,
  )
  assert.equal(entries(saved, { ...filters, origin: 'personal' }, false).length, 0)
  assert.equal(parsePreferences({ home: 'templates' }).home, 'templates')
})
test('invalid imports cannot supply external images, invalid links or incomplete sections', () => {
  const b = template(findHits(library.catalog[0]!, '')[0]!)
  assert.throws(() => safeBody({ ...b, cover: 'https://example.com/image' }))
  assert.throws(() => safeBody({ ...b, sections: [] }))
  assert.throws(() => safeBody({ ...b, refs: [{ ...b.refs[0]!, url: 'file:///private' }] }))
})

test('Markdown preview keeps selected sources and leaves saved fields unchanged', () => {
  const hit = library.catalog
    .flatMap((p) => findHits(p, '23225'))
    .find((h) => h.source?.sku?.includes('23225'))!
  const b = template(hit)
  const before = structuredClone(b)
  const md = markdownPreview(b, sections, true, hit).join('\n')
  assert.ok(md.includes(hit.method.id))
  assert.ok(md.includes(hit.source!.sku!))
  assert.equal(md.match(/^## /gm)?.length, 15)
  assert.deepEqual(b, before)
  const blank = emptyBody('Draft')
  assert.match(markdownPreview(blank, sections, true).join('\n'), /编写人/)
  assert.equal(blank.sections[0], '')
})

test('JSON navigation anchors preserve the complete preview including empty and multiline sections', () => {
  const b = emptyBody('Document')
  b.sections[2] = 'line one\nline two'
  const { before, lines, after } = jsonPreview(b, 'draft')
  assert.equal(lines.length, 15)
  assert.equal(
    before + lines.join('') + after,
    JSON.stringify({ format: 'reasona-protocols/1', version: 'draft', body: b }, null, 2),
  )
})

test('protocol links use exact IDs, keep snapshots and never substitute unrelated designs', () => {
  const presets = initial(true)
  assert.deepEqual(
    presets.map((d) => d.id),
    initial(false).map((d) => d.id),
  )
  const hit = library.catalog.flatMap((p) => findHits(p, '23225'))[0]!
  const first = { ...presets[0]!, id: 'old-local-uuid', name: 'Same name' }
  const second = { ...first, id: 'other-uuid' }
  const explicit = { ...hit, method: { ...hit.method, designId: first.id } }
  const b = template(explicit, [second, first])
  assert.equal(b.designRef?.designId, first.id)
  assert.equal(resolveDesigns(b, [second, first], true).figures[0]?.model?.id, first.id)
  first.name = 'Renamed'
  first.updated++
  const changed = resolveDesigns(b, [first], true)
  assert.equal(changed.status, 'changed')
  assert.equal(changed.figures[0]?.label, 'Same name')
  assert.equal(resolveDesigns(b, [second], true).status, 'missing')
  assert.equal(resolveDesigns(b, [], true).figures[0]?.label, 'Same name')
  assert.equal(resolveDesigns(template(explicit, [second]), [second], true).figures.length, 0)
  b.designRef = referenceDesign(first.id, [first], b.designRef)
  assert.equal(b.designRef.revision, 2)
  assert.equal(resolveDesigns(b, [first], true).figures[0]?.label, 'Renamed')
  assert.deepEqual(safeBody(JSON.parse(JSON.stringify(b))), b)
  assert.throws(() => safeBody({ ...b, designRef: { ...b.designRef!, designId: second.id } }))
})

test('unlinked templates use their own example or an isolated default', () => {
  const b = emptyBody('New')
  const items = initial(true)
  items[0]!.name = 'Private design'
  const fallback = resolveDesigns(b, items, true)
  assert.equal(fallback.status, 'default')
  assert.notEqual(fallback.figures[0]?.label, items[0]!.name)
  const hit = library.catalog.flatMap((p) => findHits(p, '23225'))[0]!
  const builtin = template(hit, items)
  assert.equal(builtin.designRef, undefined)
  assert.equal(resolveDesigns(builtin, items, true).status, 'embedded')
  for (const item of items) safeBody({ ...b, designRef: referenceDesign(item.id, items) })
})

test('protocol catalog and personal templates use searchable display codes', () => {
  const results = entries(library, { ...filters, query: 'bc-p02' }, true)
  assert.equal(results[0]?.code, 'BC-P02')
  assert.equal(template(results[0]!.hits![0]!).code, 'BC-P02')
  const body = { ...emptyBody('Demo'), code: 'QA0123' }
  const docs = [{ id: 'private-id', body, updated: 0, revision: 1, archived: false }]
  for (const query of ['qa0123', 'A012', 'Demo · QA0123']) {
    assert.equal(
      entries({ ...library, docs }, { ...filters, query, origin: 'personal' }, false)[0]?.code,
      body.code,
    )
  }
})
