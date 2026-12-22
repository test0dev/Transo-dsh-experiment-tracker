import { test } from 'node:test'
import assert from 'node:assert/strict'
import { responsibleKey, withResponsible } from '../src/client/sampleResponsible.ts'

test('adding a sample responsible field keeps other Lab settings and is idempotent', () => {
  const existing = { key: 'source', label: 'Source', type: 'text' as const }
  const config = {
    sampleTypes: { general: { fields: [existing] }, other: { fields: [] } },
    equipment: [existing],
  }
  const result = withResponsible(config, 'general', '负责人')
  assert.ok(result)
  assert.deepEqual(result, {
    ...config,
    sampleTypes: {
      ...config.sampleTypes,
      general: { fields: [existing, { key: responsibleKey, label: '负责人', type: 'text' as const }] },
    },
  })
  assert.equal(config.sampleTypes.general.fields.length, 1)
  assert.equal(withResponsible(result, 'general', 'Owner'), result)
  assert.equal(withResponsible(config, 'missing', 'Owner'), null)
  assert.equal(
    withResponsible(
      { sampleTypes: { general: { fields: [{ ...existing, key: responsibleKey, type: 'number' }] } } },
      'general',
      'Owner',
    ),
    null,
  )
})
