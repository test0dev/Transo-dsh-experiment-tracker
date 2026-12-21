import { useEffect, useMemo, useState } from 'react'
import { localDate } from './calendarModel.ts'
import { holidayIndex, noticeYears, refreshYear } from './holidays.ts'

export function useHolidays(start: string, end: string, enabled = true) {
  const years = useMemo(() => (enabled ? noticeYears(start, end) : []), [start, end, enabled])
  const [revision, update] = useState(0)
  const days = useMemo(() => holidayIndex(years), [years, revision])
  useEffect(() => {
    if (!years.length) return
    const controller = new AbortController()
    let timer: number
    let busy = false
    async function refresh() {
      if (busy || controller.signal.aborted) return
      busy = true
      window.clearTimeout(timer)
      const today = localDate(new Date())
      const results = await Promise.all(years.map((year) => refreshYear(year, today, controller.signal)))
      if (controller.signal.aborted) return
      busy = false
      update((n) => n + 1)
      const midnight = new Date()
      midnight.setHours(24, 0, 1, 0)
      const delay = midnight.getTime() - Date.now()
      timer = window.setTimeout(refresh, results.every(Boolean) ? delay : Math.min(delay, 3600000))
    }
    function resume() {
      if (!document.hidden) void refresh()
    }
    void refresh()
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      window.removeEventListener('online', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [years])
  return days
}
