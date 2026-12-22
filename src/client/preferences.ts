import { stores } from '../data/storage.ts'
export { preferencesKey } from '../data/keys.ts'
import type { Preferences } from '../data/local.ts'
export type { Preferences } from '../data/local.ts'

export const defaults: Preferences = {
  home: 'projects',
  view: 'timeGridWeek',
  firstDay: 1,
  holidays: true,
  minutes: 5,
  sound: true,
}
export function parsePreferences(value: unknown): Preferences {
  const p = (value ?? {}) as Partial<Preferences>
  return {
    home:
      p.home && ['projects', 'today', 'calendar', 'resources', 'care', 'designs', 'tools'].includes(p.home)
        ? p.home
        : defaults.home,
    view: p.view === 'dayGridMonth' || p.view === 'timeGridDay' ? p.view : defaults.view,
    firstDay: p.firstDay === 0 ? 0 : 1,
    holidays: p.holidays !== false,
    minutes:
      typeof p.minutes === 'number' && Number.isInteger(p.minutes) && p.minutes > 0 && p.minutes < 6000
        ? p.minutes
        : defaults.minutes,
    sound: p.sound !== false,
  }
}
export function preferences() {
  try {
    return parsePreferences(JSON.parse(stores.preferences.raw() ?? '{}'))
  } catch {
    return defaults
  }
}
