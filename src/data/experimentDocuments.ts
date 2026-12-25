import type { Experiment, Project } from './projects.ts'
import { markdownPreview, sectionNames } from './protocol/preview.ts'

export const projectPath = 'project.md'

export function projectMarkdown(p: Project) {
  const members = p.memberNames?.join('、')
  return [
    '# ' + [p.code, p.name].filter(Boolean).join(' · '),
    p.responsible && '**负责人**　' + p.responsible,
    members && '**项目成员**　' + members,
    '## 项目简介',
    p.intro?.trim() || '暂无项目简介。',
  ].filter(Boolean).join('\n\n') + '\n'
}

export const planPath = '/plan.md'
export const sopPath = '/sop.md'

export function documentPath(code: string | undefined, path: string) {
  return code ? 'experiments/' + code + path : path
}

export function documentPaths(e: Experiment) {
  return (e.sop ? [planPath, sopPath] : [planPath]).map(path => documentPath(e.code, path))
}

export function experimentDocuments(e: Experiment, zh: boolean) {
  const code = e.code ? e.code + ' · ' : ''
  const section = (title: string, text: string) => text?.trim() ? '## ' + title + '\n\n' + text : ''
  const plan = [
    '# ' + code + e.name,
    section(zh ? '实验目标' : 'Objective', e.goal),
    section(zh ? '实验方案' : 'Protocol', e.plan),
    section(zh ? '预期产出' : 'Expected output', e.deliverable),
  ].filter(Boolean).join('\n\n')
  const docs = [{ path: planPath, name: code + (zh ? '实验方案' : 'Protocol'), text: plan }]
  if (e.sop) {
    const { body, revision } = e.sop
    const name = [body.code || 'SOP', body.title, 'v' + revision].join(' · ')
    const parts = markdownPreview(body, sectionNames(zh), zh).filter((_, i) =>
      body.sections[i]?.trim() || body.blocks.some(b => b.section === i) || (i === 13 && body.refs.length))
    const meta = [body.domain, body.project, body.method].filter(Boolean).join(' · ')
    const ref = body.designRef
    const figures = ref ? [ref.snapshot?.name || ref.designId] : (body.designs ?? []).map(d => d.label)
    const designs = figures.length ? section(zh ? '设计附件' : 'Design attachments', figures.join(' · ')) : ''
    docs.push({ path: sopPath, name, text: ['# ' + name, meta, ...parts, designs].filter(Boolean).join('\n\n') })
  }
  return docs
}
