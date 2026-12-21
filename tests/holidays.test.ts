import test from 'node:test'
import assert from 'node:assert/strict'
import snapshot from '../src/client/holiday-cn.json' with { type: 'json' }
import { holidayIndex, noticeYears, refreshYear, validYear } from '../src/client/holidays.ts'

test('bundled notices distinguish holiday and weekend makeup days', () => {
  for (const notice of snapshot) assert.ok(validYear(notice, notice.year))
  const days = holidayIndex([2026, 2027])
  assert.equal(days.get('2026-01-04')?.isOffDay, false)
  assert.equal(days.get('2027-02-13')?.isOffDay, true)
  assert.equal(days.get('2027-02-14')?.isOffDay, false)
  assert.equal(days.has('2027-02-21'), false)
})
test('a December view includes the next notice even when January is outside the grid', () => {
  assert.deepEqual(noticeYears('2026-12-01', '2027-01-01'), [2026, 2027])
  assert.deepEqual(noticeYears('2026-12-28', '2027-01-04'), [2026, 2027])
  assert.deepEqual(noticeYears('2026-11-01', '2026-12-01'), [2026])
})
test('daily refresh uses a mirror, skips repeat fetches, and keeps good data during outages', async (t) => {
  const year = 2040
  const data = {
    year,
    papers: ['https://www.gov.cn/example'],
    days: [{ name: '测试', date: '2039-12-31', isOffDay: false }],
  }
  const request = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.credentials, 'omit')
    if (url.includes('raw.githubusercontent.com')) throw new Error('offline')
    return Response.json(data)
  })
  const sync = (date: string) => refreshYear(year, date, new AbortController().signal)
  assert.ok(await sync('2040-01-01'))
  assert.ok(await sync('2040-01-01'))
  assert.equal(request.mock.callCount(), 2)
  request.mock.mockImplementation(async () => Response.json({ ...data, days: [] }))
  assert.equal(await sync('2040-01-02'), false)
  assert.equal(request.mock.callCount(), 4)
  assert.deepEqual(holidayIndex([year]).get('2039-12-31'), data.days[0])
  assert.equal(validYear(data, 2041), false)
  assert.equal(validYear({ ...data, days: [{ ...data.days[0], date: '2040-02-31' }] }, year), false)
})
