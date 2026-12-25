import css from './page.module.css'
import { useEffect, useState } from 'react'
import { readPeople } from './labReferences.ts'
import { projectLabel, type Project } from '../data/projects.ts'
import { Input } from './design/Controls.tsx'

export function ResponsibleField({
  zh,
  value = '',
  onChange,
  self = false,
  memberNames,
}: {
  zh: boolean
  value?: string
  onChange?: (name: string) => void
  self?: boolean
  memberNames?: string[]
}) {
  const [people, setPeople] = useState<string[] | null>()
  useEffect(() => {
    const controller = new AbortController()
    readPeople(AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])).then(
      (data) => {
        if (!controller.signal.aborted) setPeople(data)
      },
      () => {
        if (!controller.signal.aborted) setPeople(null)
      },
    )
    return () => controller.abort()
  }, [])
  const fallback = self ? (zh ? '我' : 'Me') : zh ? '未指定' : 'Unassigned'
  const candidates = [...new Set([...(people ?? []), ...(memberNames ?? [])])]
  return (
    <>
      <label>
        {zh ? '负责人' : 'Responsible'}
        {!self && people !== undefined && !people?.length ? (
          <Input value={value} onChange={(e) => onChange?.(e.target.value)} />
        ) : (
          <select
            name="responsible"
            value={onChange ? value : undefined}
            defaultValue={onChange ? undefined : value}
            onChange={(e) => onChange?.(e.target.value)}
          >
            <option value="">{fallback}</option>
            {value && !people?.includes(value) && <option value={value}>{value}</option>}
            {people?.map((name) => <option key={name}>{name}</option>)}
          </select>
        )}
        {people === null ? (
          <small role="status">{zh ? '无法读取人员名单' : 'People unavailable'}</small>
        ) : (
          people?.length === 0 && (
            <small>
              {zh ? '可在「设置 → 人员与项目」添加人员。' : 'Add people in Settings → People & projects.'}
            </small>
          )
        )}
      </label>
      {memberNames && (
        <fieldset className={css.picks + ' ' + css.memberList}>
          <legend>{zh ? '项目成员（可多选）' : 'Project members (optional)'}</legend>
          {candidates.length ? (
            candidates.map((name) => (
              <label key={name}>
                <input
                  type="checkbox"
                  name="memberNames"
                  value={name}
                  defaultChecked={memberNames.includes(name)}
                />
                {name}
              </label>
            ))
          ) : (
            <small>
              {people === undefined
                ? zh
                  ? '正在读取人员…'
                  : 'Loading people…'
                : zh
                  ? '暂无可选成员'
                  : 'No members available'}
            </small>
          )}
        </fieldset>
      )}
    </>
  )
}

export function ProjectField({
  zh,
  projects,
  value = '',
  onChange,
}: {
  zh: boolean
  projects: Project[]
  value?: string
  onChange: (id: string) => void
}) {
  return (
    <label>
      {zh ? '关联项目' : 'Project'}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{zh ? '未指定' : 'Unassigned'}</option>
        {value && !projects.some((p) => p.id === value) && <option value={value}>{value}</option>}
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {projectLabel(p)}
          </option>
        ))}
      </select>
    </label>
  )
}
