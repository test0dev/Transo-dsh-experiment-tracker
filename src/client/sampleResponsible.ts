// Lab's holder changes on transfer. Keep the assignment on the sample itself.
export const responsibleKey = 'trackerResponsible'
type Definition = { key: string; type: string; label: string }
type Config = { sampleTypes: Record<string, { fields: Definition[] }> }

export function withResponsible(config: Config, type: string, label: string) {
  const sample = config.sampleTypes[type]
  if (!sample || !Array.isArray(sample.fields)) return null
  const current = sample.fields.find((f) => f.key === responsibleKey)
  if (current) return current.type === 'text' ? config : null
  const fields = [...sample.fields, { key: responsibleKey, label, type: 'text' }]
  return { ...config, sampleTypes: { ...config.sampleTypes, [type]: { ...sample, fields } } }
}
