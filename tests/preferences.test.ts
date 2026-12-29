import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, parsePreferences } from '../src/client/preferences.ts'

test('Today is the default home unless a valid preference is stored', () => {
  assert.equal(defaults.home, 'today')
  assert.equal(parsePreferences({ home: 'projects' }).home, 'projects')
  for (const value of [
    null,
    {},
    { home: 'settings', view: 'year', firstDay: 4, minutes: 6000, sound: 'false' },
  ])
    assert.deepEqual(parsePreferences(value), defaults)
})

test('resource home, Sunday, day calendar and silent timers survive storage', () => {
  const custom = {
    home: 'resources',
    firstDay: 0,
    view: 'timeGridDay',
    holidays: false,
    sound: false,
    minutes: 90,
  }
  assert.deepEqual(parsePreferences(JSON.parse(JSON.stringify(custom))), custom)
})
