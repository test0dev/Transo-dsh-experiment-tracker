import { initialized, readRaw, persist } from './database.ts'
import * as keys from './keys.ts'
import type { Entities } from './catalog.ts'
import type { Registry } from './care.ts'

// V1 stores whole lists. Decoding stays untrusted until the domain validator has run.
// Read storage lazily so importing shared models works in Node and without DOM access.
function jsonStore<T>(key: string) {
  return {
    key,
    raw: () => (keys.collections.includes(key) ? readRaw(key) : localStorage.getItem(key)),
    async save(value: T, expected?: string | null) {
      if (!keys.collections.includes(key)) throw Error('Invalid SQLite key')
      await persist({ [key]: JSON.stringify(value) }, expected)
    },
    write(value: T, expected?: string | null) {
      // Keep the V1 adapter for offline import fixtures. A mounted UI must never write two sources.
      if (keys.collections.includes(key) && initialized()) throw Error('Use save for SQLite data')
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
export const demoMode = textStore<'enabled' | 'disabled'>(keys.demoKey)
export const careMode = textStore<'examples' | 'local'>(keys.modeKey)
export const previewSize = (gallery: 'designs' | 'templates') =>
  textStore<'small' | 'medium' | 'large'>(keys.previewKey(gallery))
