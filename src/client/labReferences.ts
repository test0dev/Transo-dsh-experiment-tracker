import type { PeopleConfig } from '../data/lab.ts'
import { labRoutes } from '../data/labRoutes.ts'

export async function labCommand<T>(
  command: string,
  params: Record<string, unknown> = {},
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(labRoutes.command, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ command, params }),
    signal,
  })
  if (!response.ok) throw Error('HTTP ' + response.status)
  const result = await response.json()
  if (!result?.ok) throw Error(result?.error?.message || 'Lab unavailable')
  return result.data
}

export async function readPeople(signal: AbortSignal): Promise<PeopleConfig['people']> {
  const { people } = await labCommand<PeopleConfig>('config.get', { name: 'people' }, signal)
  if (!Array.isArray(people)) throw Error('Lab people unavailable')
  return [...new Set(people.filter((v): v is string => typeof v === 'string' && !!v.trim()))]
}
