import * as keys from './keys.ts'
import type { Entities } from './catalog.ts'
import type { Registry } from './care.ts'

// V1 stores whole lists. Decoding stays untrusted until the domain validator has run.
// Read storage lazily so importing shared models works in Node and without DOM access.
function jsonStore<T>(key: string) {
  return {
    key,
    raw: () => localStorage.getItem(key),
    write(value: T, expected?: string | null) {
      if (expected !== undefined && localStorage.getItem(key) !== expected) throw Error('conflict')
      const raw = JSON.stringify(value)
      localStorage.setItem(key, raw)
      return raw
    },
  }
}
export const stores = {
  appointments: jsonStore<Entities['appointments'][]>(keys.calendarKey),
  todos: jsonStore<Entities['todos'][]>(keys.todoKey),
  timers: jsonStore<Entities['timers'][]>(keys.timerKey),
  designs: jsonStore<Entities['designs'][]>(keys.designKey),
  templates: jsonStore<Entities['templates'][]>(keys.templateKey),
  preferences: jsonStore<Entities['preferences']>(keys.preferencesKey),
  care: jsonStore<Registry>(keys.careKey),
  examples: jsonStore<Registry>(keys.exampleKey),
  holidays: (year: number) => jsonStore<Entities['holidays']>(keys.holidayKey(year)),
}

function textStore<T extends string>(key: string) {
  return {
    key,
    read: () => localStorage.getItem(key),
    write: (value: T) => localStorage.setItem(key, value),
  }
}
export const careMode = textStore<'examples' | 'local'>(keys.modeKey)
export const previewSize = (gallery: 'designs' | 'templates') =>
  textStore<'small' | 'medium' | 'large'>(keys.previewKey(gallery))
