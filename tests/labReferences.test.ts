import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readPeople } from '../src/client/labReferences.ts'

test('reads only Lab people on demand, preserving order', async (t) => {
  const signal = new AbortController().signal
  const data = { people: ['王明', '', '王明', '陈一'], projects: ['P-1'] }
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, '/api/transo-experiment-tracker/lab/cmd')
    assert.equal(init.signal, signal)
    assert.deepEqual(JSON.parse(String(init.body)), { command: 'config.get', params: { name: 'people' } })
    return Response.json({ ok: true, data })
  })
  assert.deepEqual(await readPeople(signal), ['王明', '陈一'])
  data.people = []
  data.projects = ['P-2']
  assert.deepEqual(await readPeople(signal), [])
})

test('unavailable Lab settings are distinguished from empty lists', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: false }))
  await assert.rejects(readPeople(new AbortController().signal))
})
