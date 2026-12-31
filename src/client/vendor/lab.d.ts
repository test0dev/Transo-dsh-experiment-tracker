import type { ComponentType } from 'react'
export const LabPage: ComponentType<{
  initialDetail?: string
  labTab: 'samples' | 'equipment' | 'materials' | 'settings'
  labCategory?: 'general' | 'reference' | 'fields'
  labActions?: HTMLElement | null
}>
export function followLabLanguage(locale: {
  getSnapshot(): { active: string }
  subscribe(cb: () => void): () => void
}): () => void

export const TrackerProjects: import('react').Context<import('../projectModel.ts').Project[]>
