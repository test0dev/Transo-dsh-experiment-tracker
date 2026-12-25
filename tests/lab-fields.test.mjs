import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_CUSTOM_FIELDS,
  PRESET_CUSTOM_FIELDS,
  mergePresets,
  validateCustomFieldsConfig,
} from '../src/host/lab/fields.ts'
import { SAMPLE_TYPE_ICONS, defaultTypeIcon } from '../src/host/lab/enums.ts'

test('presets are valid, optional-only and every sample type has a known icon', () => {
  const checked = validateCustomFieldsConfig(PRESET_CUSTOM_FIELDS)
  assert.deepEqual(checked, PRESET_CUSTOM_FIELDS)
  assert.equal(DEFAULT_CUSTOM_FIELDS, PRESET_CUSTOM_FIELDS)
  const all = [
    ...Object.values(checked.sampleTypes).flatMap((t) => t.fields),
    ...checked.material,
    ...checked.batch,
    ...checked.document,
    ...checked.equipment,
  ]
  assert.ok(
    all.every((f) => f.required !== true),
    'preset fields must not block quick registration',
  )
  for (const t of Object.values(checked.sampleTypes))
    assert.ok(t.icon !== undefined && SAMPLE_TYPE_ICONS.includes(t.icon))
})

test('types saved without an icon get one by name, so each category looks different', () => {
  const v = validateCustomFieldsConfig({
    sampleTypes: {
      general: { label: '通用', icon: 'archive' },
      cell_line: { label: '细胞株', icon: 'globe' },
      plasmid: { label: '质粒', icon: 'shield' },
      dna: { label: 'DNA', icon: 'branch' },
      serum: { label: '血清/血浆', icon: 'inspect' },
      tissue: { label: '组织', icon: 'tree' },
      odd: { label: 'Odd', icon: 'rocket' },
    },
  })
  const icons = ['general', 'cell_line', 'plasmid', 'dna', 'serum', 'tissue'].map(
    (k) => v.sampleTypes[k]?.icon,
  )
  assert.equal(new Set(icons).size, icons.length, icons.join(','))
  assert.ok(
    SAMPLE_TYPE_ICONS.includes(v.sampleTypes.odd?.icon),
    'an unknown icon key falls back to a valid one',
  )
  assert.equal(v.sampleTypes.odd?.icon, defaultTypeIcon('odd'))
})

test('mergePresets adds what is missing and never overwrites', () => {
  const mine = validateCustomFieldsConfig({
    sampleTypes: {
      serum: { label: '我的血清', fields: [{ key: 'volume', label: '容量', type: 'text' }] },
      custom: { label: '自建', fields: [] },
    },
    material: [{ key: 'casNo', label: '自定义CAS', type: 'text' }],
  })
  const merged = mergePresets(mine)
  const serum = merged.sampleTypes.serum
  assert.equal(serum?.label, '我的血清')
  assert.equal(serum?.fields.find((f) => f.key === 'volume')?.label, '容量')
  assert.equal(serum?.fields.find((f) => f.key === 'volume')?.type, 'text')
  assert.ok(serum?.fields.some((f) => f.key === 'hemolysis'))
  assert.equal(serum?.icon, 'droplet')
  assert.ok(merged.sampleTypes.custom !== undefined && merged.sampleTypes.dna !== undefined)
  assert.equal(merged.material.find((f) => f.key === 'casNo')?.label, '自定义CAS')
  assert.ok(merged.material.some((f) => f.key === 'hazardClass'))
  assert.deepEqual(mergePresets(merged), merged)
})
