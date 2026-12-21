import snapshot from './holiday-cn.json' with { type: 'json' }
import { localDate, offsetDay } from './calendarModel.ts'

// https://github.com/NateScarlet/holiday-cn (MIT, see docs/holiday-cn-LICENSE.txt)
export type Holiday = { name: string; date: string; isOffDay: boolean }
type YearData = { year: number; papers: string[]; days: Holiday[] }
type Cache = { checked: string; data: YearData }
const key = (year: number) => 'transo.experiment-tracker.holidays.cn.' + year
const memory = new Map<number, Cache>()

export function validYear(value: unknown, year: number): value is YearData {
  const data = value as YearData
  return (
    data?.year === year &&
    Array.isArray(data.papers) &&
    data.papers.length > 0 &&
    data.papers.every((url) => typeof url === 'string' && /^https?:\/\/(www\.)?gov\.cn\//.test(url)) &&
    Array.isArray(data.days) &&
    data.days.length > 0 &&
    data.days.length <= 366 &&
    data.days.every(
      (d) =>
        d &&
        typeof d.name === 'string' &&
        d.name.trim() &&
        d.name.length <= 40 &&
        typeof d.isOffDay === 'boolean' &&
        typeof d.date === 'string' &&
        d.date >= year - 1 + '-12-01' &&
        d.date <= year + '-12-31' &&
        localDate(new Date(d.date + 'T12:00')) === d.date,
    ) &&
    new Set(data.days.map((d) => d.date)).size === data.days.length
  )
}

// A December adjustment can appear in the following year's notice.
export function noticeYears(start: string, exclusiveEnd: string) {
  const last = offsetDay(exclusiveEnd, -1)
  const firstYear = Number(start.slice(0, 4))
  const lastYear = Number(last.slice(0, 4)) + Number(last.slice(5, 7) === '12')
  return Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i)
}

function cached(year: number) {
  try {
    const entry = JSON.parse(localStorage.getItem(key(year)) ?? 'null')
    if (validYear(entry?.data, year)) return entry as Cache
  } catch {
    /* Storage may be unavailable. */
  }
  return memory.get(year)
}

export function holidayIndex(years: number[]) {
  const days = new Map<string, Holiday>()
  for (const year of years) {
    const source = memory.get(year)?.data ?? cached(year)?.data ?? snapshot.find((d) => d.year === year)
    for (const item of source?.days ?? []) days.set(item.date, item)
  }
  return days
}

export async function refreshYear(year: number, today: string, signal: AbortSignal) {
  if (memory.get(year)?.checked === today || cached(year)?.checked === today) return true
  for (const base of [
    'https://raw.githubusercontent.com/NateScarlet/holiday-cn/master',
    'https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master',
  ]) {
    if (signal.aborted) return false
    try {
      const response = await fetch(base + '/' + year + '.json', {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-cache',
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      })
      if (!response.ok) continue
      const data: unknown = await response.json()
      if (!validYear(data, year) || signal.aborted) continue
      const entry = { checked: today, data }
      memory.set(year, entry)
      try {
        localStorage.setItem(key(year), JSON.stringify(entry))
      } catch {
        /* Keep the session copy. */
      }
      return true
    } catch {
      /* Retry via the mirror, then retain the last good copy. */
    }
  }
  return false
}
