// Lab's holder changes on transfer. Keep the assignment on the sample itself.
import { responsibleKey, type CustomFieldsConfig } from '../data/lab.ts'
export { responsibleKey } from '../data/lab.ts'
type Config = { sampleTypes: Record<string, Pick<CustomFieldsConfig['sampleTypes'][string], 'fields'>> }

export function withResponsible(config: Config, type: string, label: string) {
  const sample = config.sampleTypes[type]
  if (!sample || !Array.isArray(sample.fields)) return null
  const current = sample.fields.find((f) => f.key === responsibleKey)
  if (current) return current.type === 'text' ? config : null
  const fields = [...sample.fields, { key: responsibleKey, label, type: 'text' as const }]
  return { ...config, sampleTypes: { ...config.sampleTypes, [type]: { ...sample, fields } } }
}
