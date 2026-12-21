import { useEffect, useState } from 'react'
import { localDate } from './calendarModel.ts'

export function useLocalDay() {
  const [day, setDay] = useState(() => localDate(new Date()))
  useEffect(() => {
    let timer: number
    function refresh() {
      window.clearTimeout(timer)
      const now = new Date()
      setDay(localDate(now))
      const midnight = new Date(now)
      midnight.setHours(24, 0, 0, 100)
      timer = window.setTimeout(refresh, midnight.getTime() - now.getTime())
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return day
}
