import type { PeopleConfig } from '../data/lab.ts'
// Project choices come directly from Tracker. Only people are maintained in Lab.
export async function readPeople(signal: AbortSignal): Promise<PeopleConfig['people']> {
  const response = await fetch('/api/transo-lab-materials/cmd', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ command: 'config.get', params: { name: 'people' } }),
    signal,
  })
  if (!response.ok) throw Error('Lab unavailable')
  const result = await response.json()
  const people: unknown = result?.data?.people
  if (!result?.ok || !Array.isArray(people)) throw Error('Lab people unavailable')
  return [...new Set(people.filter((v): v is string => typeof v === 'string' && !!v.trim()))]
}
