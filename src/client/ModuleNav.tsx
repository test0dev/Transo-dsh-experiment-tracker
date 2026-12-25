import { useLayoutEffect, useRef } from 'react'
import css from './page.module.css'

export const modules = [
  {
    id: 'projects',
    zh: '实验项目',
    en: 'Projects',
    path: 'M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18',
  },
  {
    id: 'today',
    zh: '今日',
    en: 'Today',
    path: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  },
  {
    id: 'calendar',
    zh: '个人日历',
    en: 'Calendar',
    path: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m-7 3h2',
  },
  { id: 'designs', zh: '设计库', en: 'Designs', path: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' },
  {
    id: 'templates', zh: '模板库', en: 'Templates',
    path: 'M4 3h11l5 5v13H4zM14 3v6h6M8 13h8M8 17h5',
  },
  {
    id: 'resources',
    zh: '实验室资源',
    en: 'Lab resources',
    path: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  },
  {
    id: 'care',
    zh: '饲养与培养',
    en: 'Animal & cell care',
    path: 'M12 21v-7M12 17C5 17 3 13 3 8c6 0 9 3 9 9Zm0-4C12 6 16 3 21 3c0 6-3 10-9 10Z',
  },
  {
    id: 'tools',
    zh: '工具箱',
    en: 'Tools',
    path: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM3 12h18M8 11v3m8-3v3',
  },
  {
    id: 'settings',
    zh: '设置',
    en: 'Settings',
    path: 'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m-6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  },
] as const

export type ModuleId = (typeof modules)[number]['id']

export function ModuleNav({
  zh,
  active,
  select,
}: {
  zh: boolean
  active: ModuleId
  select: (id: ModuleId) => void
}) {
  const current = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])
  return (
    <nav aria-label={zh ? '实验管理' : 'Experiments'} className={css.moduleNav}>
      {modules.map((entry) => (
        <button
          key={entry.id}
          ref={active === entry.id ? current : undefined}
          type="button"
          aria-current={active === entry.id ? 'page' : undefined}
          onClick={() => select(entry.id)}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={entry.path} />
          </svg>
          {zh ? entry.zh : entry.en}
        </button>
      ))}
    </nav>
  )
}
