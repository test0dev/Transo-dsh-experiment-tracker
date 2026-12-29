import { resourceLink } from '../data/resourceLink.ts'
import { outputLimit } from './experimentFiles.js'
import { designLocation, designKind as kind, designProperties } from './designTools.js'
function writeResult(result) {
  if (result.indexed === false) return JSON.stringify(result)
  return JSON.stringify({ ...result, link: resourceLink(result) })
}

// Native DSH ToolDefinition objects. Register directly on the owning Cordis scope.
const readable = [
  'project',
  'experiment',
  'todo',
  'appointment',
  'timer',
  'design',
  'marker',
  'care',
  'rack',
  'protocol',
  'sample',
  'equipment',
  'material',
  'batch',
]
const writable = ['project', 'experiment', 'todo', 'design', 'protocol']
const string = { type: 'string' }
const entity = { type: 'string', enum: readable }
const time = { type: 'string', description: 'Local YYYY-MM-DDTHH:mm, required for a new experiment.' }
const design = {
  type: 'object',
  description:
    'Design fields only. Get a standard example via experiment_context(kind). Omit unchanged fields for updates. Never pass file paths, IDs or codes.',
  properties: designProperties,
  additionalProperties: false,
}
const planFields = ['goal', 'plan', 'deliverable']
const fields = {
  goal: { type: 'string', description: 'Experiment objective.' },
  plan: {
    type: 'string',
    description: 'Experiment plan body. Describe the requested design and verification in Markdown.',
  },
  deliverable: { type: 'string', description: 'Expected outputs, not measured results.' },
  protocolId: { type: 'string', description: 'Pin the current SOP revision by template ID or code. Read-only on completed or stopped experiments.' },
  design,
  start: time,
  end: time,
  entity: { type: 'string', enum: writable },
  title: string,
  text: string,
  date: string,
}
const descriptions = {
  context: [
    '实验管理 / Lab management. Start here to identify the session workspace, project, experiments, designs and available tools. Pass kind for a ready-to-use example (plate defaults to 96 wells). No filesystem search or Shell needed.',
    { kind },
    [],
  ],
  search: ['Search local tracker records by title, code or content.', { query: string, entity }, ['query']],
  list: ['List local tracker records, optionally filtered by entity.', { entity }, []],
  get: [
    'Read one tracker record by entity and id. Project, experiment, SOP and design codes or IDs are accepted for reads, updates and links. Stop on error. A verified design write already returns the checked path, linkage and number of cells with structured readings.',
    {
      entity,
      id: string,
      file: {
        type: 'string',
        description:
          'For an experiment, optionally read one of its linked raw/analysis text files using the returned relative path.',
      },
    },
    ['entity', 'id'],
  ],
  create: [
    'For entity=protocol the current project workspace saves protocols/CODE.md and returns file.path. Optional projectId must match that workspace. Outside projects this creates a personal template only. Provide title and text (SOP Markdown steps), optional goal and deliverable (quality checks). Use returned id as protocolId on experiments. Create one record. Always provide top-level entity and title. For entity="experiment" include projectId, goal, plan, deliverable, start and end (local YYYY-MM-DDTHH:mm). Ask for missing times. text is only a summary. For a linked file make a separate call {"entity":"design","title":"…","experimentId":"returned experiment id","design":{"kind":"plate",…}}. For standalone designs omit experimentId. Use experiment_context(kind) for the layout. The tool saves and verifies the file in the workspace. No Shell or elevation. Project creates a workspace, todo needs date YYYY-MM-DD.',
    {
      ...fields,
      projectId: string,
      experimentId: string,
      code: {
        type: 'string',
        description: 'Optional four-letter project code. Automatically assigned if omitted.',
      },
    },
    ['entity', 'title'],
  ],
  update: [
    'For project and personal SOPs use entity=protocol, id, current revision from experiment_get and changed fields only (title, goal, text for full steps, deliverable). Existing experiment snapshots stay pinned. Stop on error, never create a replacement. Update experiment status, progress, report, protocolId, append shared files or save one raw/analysis output. Patch a current project design by id with title or design fields. Change title, project intro or experiment summary (text), experiment goal, plan, deliverable, both start and end times, or todo date YYYY-MM-DD. Project, experiment, SOP and design codes or IDs are accepted. Other fields are preserved.',
    {
      ...fields,
      id: string,
      revision: { type: 'integer', minimum: 1, description: 'Required only for SOP updates.' },
      projectId: {type:'string',description:'Only for an explicit request to move an existing personal SOP into its current project as Markdown. Keep id and revision.'},
      status: {
        type: 'integer',
        minimum: 0,
        maximum: 4,
        description: '0 planned, 1 in progress, 2 reporting, 3 complete (requires existing or supplied report, sets progress to 100), 4 stopped.',
      },
      progress: { type: 'integer', minimum: 0, maximum: 100 },
      report: { type: 'string', description: 'Experiment report in Markdown, at most 50000 UTF-16 code units. A separate .md output does not set report.' },
      files: {
        type: 'array',
        items: string,
        description: 'Append existing output or design paths from experiments in the same project.',
      },
      output: {
        type: 'object',
        required: ['folder', 'name', 'text'],
        additionalProperties: false,
        properties: { folder: { type: 'string', enum: ['raw', 'analysis'] }, name: string, text: string },
        description:
          `Write and link a nonempty .csv/.tsv/.json/.txt/.md file, plain filename, max ${outputLimit} UTF-8 bytes. Same path and content is safe to repeat. Different content is rejected without overwriting. On resume read linked files first.`,
      },
    },
    ['entity', 'id'],
  ],
  append_log: [
    'Append one experiment log by ID or code. Read logs before resuming. Reuse requestId only for the same logical entry. Different entries may have identical text.',
    { id: string, text: string, requestId: { type: 'string', description: 'Stable key per experiment and log entry. Replaying it with identical text adds nothing. Changed text conflicts.' } },
    ['id', 'text'],
  ],
}
function validArgument(properties, key, value) {
  if (!Object.hasOwn(properties, key)) return false
  if (key === 'revision') return Number.isSafeInteger(value) && value > 0
  if (key === 'status' || key === 'progress')
    return Number.isInteger(value) && value >= 0 && value <= properties[key].maximum
  if (key === 'files')
    return Array.isArray(value) && value.length > 0 && value.every((x) => typeof x === 'string')
  if (key === 'output')
    return (
      value &&
      typeof value === 'object' &&
      typeof value.text === 'string' &&
      typeof value.name === 'string' &&
      ['raw', 'analysis'].includes(value.folder)
    )
  if (key === 'design')
    return (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length &&
      JSON.stringify(value).length <= 500000
    )
  return (
    typeof value === 'string' &&
    value.trim() &&
    value.length <= (key === 'text' || key === 'report' || planFields.includes(key) ? 50000 : 512) &&
    (!properties[key].enum || properties[key].enum.includes(value))
  )
}

export function registerTools(tools, service) {
  for (const [action, [description, properties, required]] of Object.entries(descriptions)) {
    tools.register({
      name: 'experiment_' + action,
      description,
      parameters: {
        type: 'object',
        properties,
        required,
        additionalProperties: false,
        ...(action === 'create' && {
          if: { required: ['entity'], properties: { entity: { const: 'experiment' } } },
          then: { required: ['projectId', 'start', 'end', ...planFields] },
        }),
      },
      output: { schema: { type: 'string' }, render: (_, text) => [{ type: 'text', text }] },
      async execute(args, exec) {
        const session = exec?.agent?.session
        if (!args || typeof args !== 'object' || Array.isArray(args)) throw Error('Expected a JSON object')
        // A design payload with a supported kind unambiguously identifies a create request.
        if (action === 'create' && !Object.hasOwn(args, 'entity') && kind.enum.includes(args.design?.kind))
          args = { ...args, entity: 'design' }
        const missing = required.filter((k) => !Object.hasOwn(args, k))
        if (missing.length)
          throw Error(
            'Missing top-level fields: ' +
              missing.join(', ') +
              (args.design ? '. Use entity="design" and retain the full design.' : ''),
          )
        const invalid = Object.keys(args).filter((k) => !validArgument(properties, k, args[k]))
        if (invalid.length)
          throw Error(
            'Invalid or unsupported top-level fields: ' +
              invalid.join(', ') +
              '. Stop and report the invalid fields. Do not retry or remove readings.',
          )
        // Resolve business codes before dispatch, keeping native IDs and workspace checks intact.
        if (['create', 'update', 'append_log'].includes(action)) {
          const resolve = (entity, id) =>
            /^[a-z]{1,4}(?:-?[0-9]{4})?$/i.test(id.trim())
              ? (service.lookup('', entity, id)[0]?.summary.id ?? id)
              : id
          args = { ...args }
          if (args.projectId) args.projectId = resolve('project', args.projectId)
          if (args.experimentId) args.experimentId = resolve('experiment', args.experimentId)
          if (args.protocolId) args.protocolId = resolve('protocol', args.protocolId)
          if (args.id && args.entity !== 'todo') args.id = resolve(args.entity ?? 'experiment', args.id)
        }
        if (args.entity === 'protocol' && ['create', 'update'].includes(action)) {
          const fields = ['title', 'text', 'goal', 'deliverable']
          const updating = action === 'update'
          const allowed = updating ? ['entity', 'id', 'revision', 'projectId', ...fields] : ['entity', 'projectId', ...fields]
          if (Object.keys(args).some((k) => !allowed.includes(k)) ||
              (updating ? !args.revision || (!args.projectId && !fields.some((k) => args[k])) : !args.text))
            throw Error('Create SOP with title and text. Update with id, revision and changed SOP fields. Stop on error, never duplicate.')
          return writeResult(await service.saveProtocol(args, session))
        }
        if (args.revision !== undefined) throw Error('revision is for SOP updates only')
        const hasPlan = [...planFields, 'protocolId', 'status', 'progress', 'report', 'files', 'output'].some(
          (k) => Object.hasOwn(args, k),
        )
        if (hasPlan && args.entity !== 'experiment')
          throw Error('goal, plan and deliverable belong to entity="experiment" only.')
        if (action === 'create' && args.entity === 'experiment') {
          const absent = ['projectId', ...planFields].filter((k) => !args[k])
          if (absent.length)
            throw Error(
              'Missing experiment fields: ' +
                absent.join(', ') +
                '. Supply the objective, plan and expected output separately from text.',
            )
        }
        if (action === 'context') return JSON.stringify(service.context(session, args.kind))
        if (action === 'search' || action === 'list') {
          const rows = service.lookup(args.query, args.entity)
          return JSON.stringify({ total: rows.length, items: rows.slice(0, 100).map((row) => row.summary) })
        }
        if (action === 'get') {
          if (args.file && args.entity !== 'experiment') throw Error('Select an experiment')
          const hit = service.lookup('', args.entity, args.id)[0]
          if (!hit) throw Error('Record not found')
          if (args.file) return JSON.stringify(service.readOutput(hit.record, args.file, session))
          if (args.entity === 'design')
            return JSON.stringify({ ...hit.record, file: designLocation(hit.record) })
          return JSON.stringify(hit.record)
        }
        if (args.entity === 'design') {
          if (action === 'create' && !kind.enum.includes(args.design?.kind))
            throw Error('Use top-level entity="design", title and design.kind (plate, gel or flow).')
          if (args.code || args.date || args.start || args.end || args.text || (!args.title && !args.design))
            throw Error('Use title and design fields only.')
          return writeResult(service.saveDesign(action, args, session))
        }
        if (
          args.design ||
          args.experimentId ||
          (args.code && args.entity !== 'project') ||
          ((args.start || args.end) && args.entity !== 'experiment') ||
          (args.date && args.entity !== 'todo') ||
          (args.text && args.entity === 'todo') ||
          (args.projectId && args.entity !== 'experiment') ||
          (action === 'update' &&
            !hasPlan &&
            !args.title &&
            !args.text &&
            !args.date &&
            !args.start &&
            !args.end)
        )
          throw Error(
            args.design || args.experimentId
              ? 'Save a linked design separately with top-level entity="design", title, experimentId and design.'
              : 'Invalid fields for ' + args.entity,
          )
        const input = action === 'append_log' ? { ...args, entity: 'experiment' } : { ...args }
        if (action === 'append_log' && !input.requestId && exec?.callId)
          input.requestId = JSON.stringify([session?.id, exec.callId])
        return writeResult(await service.mutate(action, input, session))
      },
    })
  }
}
