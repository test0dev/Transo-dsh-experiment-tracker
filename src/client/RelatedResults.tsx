import { useEffect, useState } from 'react'
import { searchLocal, type SearchHit } from '../data/database.ts'
import type { ModuleId } from './ModuleNav.tsx'
import css from './page.module.css'

export const targets: Record<string, [ModuleId, string, string]> = {
  experiment: ['projects', '实验', 'Experiment'],
  sample: ['resources', '样本', 'Sample'],
  equipment: ['resources', '设备', 'Equipment'],
  material: ['resources', '库存', 'Inventory'],
  batch: ['resources', '批次', 'Batch'],
  project: ['projects', '项目', 'Project'],
  todo: ['today', '待办', 'To-do'],
  appointment: ['calendar', '日程', 'Calendar'],
  timer: ['tools', '计时器', 'Timer'],
  design: ['designs', '设计', 'Design'],
  marker: ['templates', '标准品', 'Marker'],
  protocol: ['templates', '方案模板', 'Protocol'],
  care: ['care', '档案', 'Record'],
  rack: ['care', '架位', 'Rack'],
}

export type OpenResult = (module: ModuleId, hit: SearchHit) => void

export function RelatedResults({
  query,
  zh,
  empty,
  local,
  open,
}: {
  query: string
  zh: boolean
  empty: boolean
  open: OpenResult
  local?: SearchHit[]
}) {
  const [rows, set] = useState<SearchHit[] | null>()
  const includeExperiments = !!local
  useEffect(() => {
    set(undefined)
    if (!query.trim()) return
    let active = true
    const timer = setTimeout(() => {
      searchLocal(query)
        .then((hits) => {
          if (active)
            set(
              hits.filter(
                (hit) =>
                  Object.hasOwn(targets, hit.entity) && (includeExperiments || hit.entity !== 'experiment'),
              ),
            )
        })
        .catch(() => {
          if (active) set(null)
        })
    }, 120)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query, includeExperiments])
  const hits = local
    ? [
        ...(rows ?? []),
        ...local.filter((item) => !rows?.some((row) => row.entity === item.entity && row.id === item.id)),
      ]
    : rows
  if (rows === null && !hits?.length)
    return <small role="alert">{zh ? '其他模块检索失败' : 'Other modules unavailable'}</small>
  if (!hits?.length)
    return empty && (rows || !query.trim()) ? <p>{zh ? '暂无匹配记录' : 'No matching records'}</p> : null
  return (
    <>
      {hits.map((hit) => {
        const [module, cn, en] = targets[hit.entity]!
        return (
          <button key={hit.entity + ':' + hit.id} className={css.result} onClick={() => open(module, hit)}>
            <span>
              <strong>{hit.title}</strong>{' '}
              <small>
                {hit.code === hit.title
                  ? ''
                  : hit.code === hit.id &&
                      !['sample', 'equipment', 'batch', 'material', 'experiment'].includes(hit.entity)
                    ? ''
                    : hit.code}
              </small>
            </span>
            <span>{zh ? cn : en} ›</span>
          </button>
        )
      })}
    </>
  )
}

export function TodaySearch({
  zh,
  local,
  open,
}: {
  zh: boolean
  local: (query: string) => SearchHit[]
  open: OpenResult
}) {
  const [query, change] = useState('')
  const term = query.trim()
  return (
    <div
      className={css.quickSearch}
      role="search"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        const input = event.currentTarget.querySelector('input')
        const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
        if (event.key === 'Escape') {
          change('')
          input?.focus()
        } else if (event.key === 'Enter' && event.target === input) {
          event.preventDefault()
          buttons[0]?.click()
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          const index = buttons.indexOf(event.target as HTMLButtonElement)
          const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? buttons.length - 1 : index - 1
          ;(buttons[next] ?? input)?.focus()
        }
      }}
    >
      <input
        type="search"
        aria-label={zh ? '全局检索' : 'Global search'}
        value={query}
        placeholder={
          zh
            ? '全局检索项目、实验、样本、设备、模板等'
            : 'Search projects, experiments, samples, equipment, templates…'
        }
        onChange={(event) => change(event.target.value)}
      />
      {term && (
        <div className={css.quickHits} aria-live="polite">
          <RelatedResults
            key={term}
            zh={zh}
            query={term}
            local={local(term)}
            empty
            open={(target, hit) => {
              change('')
              open(target, hit)
            }}
          />
        </div>
      )}
    </div>
  )
}
