import { localOwner } from './identity.ts'

export const databaseName = 'exp_tracker.db'

// Existing V1 key strings are part of the on-disk contract.
const root = 'transo.experiment-tracker.'
export const calendarKey = root + 'calendar.v1'
export const todoKey = root + 'todos.v1'
export const timerKey = root + 'timers.v1'
export const demoKey = root + 'demo.v1'
export const preferencesKey = root + 'preferences.v1'
export const designKey = root + 'design.v1'
export const templateKey = designKey + '.gel-templates'
export const previewKey = (library: 'designs' | 'templates') =>
  designKey + (library === 'templates' ? '.templates' : '') + '.preview-size'
export const holidayKey = (year: number) => root + 'holidays.cn.' + year
export const projectPrefix = (id = localOwner.id) => root + 'project.v1.' + id + '.'
export const careKey = root + 'care.v1.' + localOwner.id
export const exampleKey = careKey + '.examples.v1'
export const modeKey = careKey + '.mode'

export const experimentPrefix = root + 'experiment.v1.' + localOwner.id + '.'
export const collections = [calendarKey, todoKey, timerKey, designKey, templateKey, careKey]
export const isLegacyKey = (key: string) => collections.includes(key) || key.startsWith(projectPrefix())
