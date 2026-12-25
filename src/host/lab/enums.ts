/** Status enums shared by the core and the browser client; must stay free of Node imports. */
export const SAMPLE_STATUSES = [
  'registered',
  'in_stock',
  'dispensed',
  'in_transit',
  'returned',
  'discarded',
] as const
export const EQUIPMENT_STATUSES = ['available', 'in_use', 'maintenance', 'retired'] as const

/** Icon keys a sample type may carry. The browser draws each from the vendored Lucide science set. */
export const SAMPLE_TYPE_ICONS = [
  'vial',
  'droplet',
  'droplets',
  'microscope',
  'cell',
  'dna',
  'pipette',
  'molecule',
  'flask',
  'beaker',
  'rack',
  'syringe',
  'virus',
  'brain',
  'biohazard',
  'pill',
  'ring',
  'thermometer',
] as const
export type SampleTypeIcon = (typeof SAMPLE_TYPE_ICONS)[number]

/** Type-key fragment to icon, so a category keeps its own glyph even when no icon was saved. */
const ICON_BY_KEYWORD: readonly [string, SampleTypeIcon][] = [
  ['general', 'vial'],
  ['serum', 'droplet'],
  ['blood', 'droplet'],
  ['plasma', 'droplets'],
  ['tissue', 'microscope'],
  ['organ', 'brain'],
  ['cell', 'cell'],
  ['plasmid', 'ring'],
  ['dna', 'dna'],
  ['rna', 'pipette'],
  ['protein', 'molecule'],
  ['peptide', 'molecule'],
  ['antibody', 'syringe'],
  ['virus', 'virus'],
  ['reagent', 'flask'],
  ['chemical', 'flask'],
]

/** Icon for a sample type that has none, or whose saved icon is no longer in the set. */
export function defaultTypeIcon(key: string): SampleTypeIcon {
  const k = key.toLowerCase()
  const hit = ICON_BY_KEYWORD.find(([word]) => k.includes(word))
  if (hit !== undefined) return hit[1]
  let h = 0
  for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const pool = SAMPLE_TYPE_ICONS.filter((i) => i !== 'vial')
  return pool[h % pool.length] as SampleTypeIcon
}

export function isSampleTypeIcon(value: unknown): value is SampleTypeIcon {
  return typeof value === 'string' && (SAMPLE_TYPE_ICONS as readonly string[]).includes(value)
}
