// Generated implementation from @transo/transo-lab-materials 0.1.7, lib/embedded.js.
import type { ComponentType } from 'react'
import type { RenderLab } from '../LabWorkspace.tsx'
export const LabPage: ComponentType<Parameters<RenderLab>[1]>
export function followLabLanguage(locale: {
  getSnapshot(): { active: string }
  subscribe(cb: () => void): () => void
}): () => void

export const TrackerProjects: import('react').Context<import('../demo.ts').Project[]>
