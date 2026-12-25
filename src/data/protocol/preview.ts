import { sections, refLabel, urlOK, type Body, type Hit } from './model.ts'

export function sectionNames(zh: boolean) {
  return zh
    ? sections
    : [
        'Document information',
        'Objective',
        'Scope',
        'Principle',
        'Safety',
        'Materials',
        'Equipment',
        'Preparation',
        'Design',
        'Procedure',
        'Quality control',
        'Data and analysis',
        'Notes and exceptions',
        'References',
        'Revision history',
      ]
}

const cell = (value: string) => value.replaceAll('|', '\\|').replace(/\r?\n/g, ' ')

// Only add reading aids to the preview. Never fill empty sections in the saved template.
export function markdownPreview(b: Body, names: string[], zh: boolean, hit?: Hit) {
  return names.map((name, i) => {
    const md: string[] = []
    md.push('', '## `' + String(i).padStart(2, '0') + '` ' + name, '')
    const text = b.sections[i]?.trim()
    const blocks = b.blocks.filter((k) => k.section === i)
    if (i === 0 && hit) {
      md.push(
        '**' +
          (zh ? '模板编号' : 'Template ID') +
          '**　' +
          hit.project.id +
          '　 · 　**' +
          (zh ? '方法编号' : 'Method ID') +
          '**　' +
          hit.method.id,
        '',
        '**' + (zh ? '方法名称' : 'Method') + '**　' + hit.method.en,
        '',
        ...(hit.source
          ? [
              '**' +
                (zh ? '所选来源' : 'Selected source') +
                '**　' +
                [hit.source.title, refLabel(hit.source)].filter(Boolean).join(' · '),
              '',
            ]
          : []),
        '> ' +
          (zh
            ? '本模板用于整理实验记录。请依据所选产品和本单位审核文件补全内容，归档前核对资料版本、编写人和修订日期。'
            : 'Complete this record using the selected product documentation and reviewed local documents. Check source versions, authorship and the revision date before archiving.'),
      )
    } else if (text) md.push(text)
    else if (!blocks.length && i !== 8 && !(i === 13 && b.refs.length))
      md.push(zh ? '*本节待填写。*' : '*No content yet.*')
    if (i === 0 && !text)
      md.push(
        '',
        zh
          ? '- 编写人　待填写\n- 复核人　待填写\n- 修订日期　待填写'
          : '- Author · Pending\n- Reviewer · Pending\n- Revision date · Pending',
      )
    for (const k of blocks) {
      if (k.caption) md.push('', '### ' + k.caption)
      md.push('')
      if (k.kind === 'table' && k.table)
        k.table.forEach((row, j) => {
          md.push('| ' + row.map(cell).join(' | ') + ' |')
          if (!j) md.push('|' + row.map(() => '---|').join(''))
        })
      else md.push(k.kind === 'text' ? k.data : '![图片](' + k.data + ')')
    }
    if (i === 13 && b.refs.length) {
      md.push('')
      b.refs.forEach((r, index) => {
        const title = r.title.replace(/([\\[\]])/g, '\\$1')
        const link = r.url && urlOK(r.url) ? '[' + title + '](<' + r.url + '>)' : title
        md.push(index + 1 + '. ' + [link, refLabel(r)].filter(Boolean).join(' · '))
      })
    }
    return md.join('\n')
  })
}

// Keep the serialized document intact while making each section a navigation target.
export function jsonPreview(b: Body, version: string) {
  const text = JSON.stringify({ format: 'reasona-protocols/1', version, body: b }, null, 2)
  const key = '\n    "sections": [\n'
  const start = text.indexOf(key) + key.length
  const end = text.indexOf('\n    ]', start) + 1
  const lines = text.slice(start, end).split(/(?<=\n)/)
  return { before: text.slice(0, start), lines, after: text.slice(end) }
}
