import { createContext, useContext, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { resourceLink, type LabLink } from '../data/resourceLink.ts'

export type InsertQuote = (text: string, summary: { label: string; title: string; body: string }) => boolean
export const ChatQuote = createContext<InsertQuote | undefined>(undefined)

type Props = LabLink & {
  zh: boolean
  kind: string
  code?: string
  name: string
  revision?: number
  primary?: boolean
  compact?: boolean
}

export function QuoteResource({ zh, kind, entity, id, code, name, revision, primary, compact }: Props) {
  const insert = useContext(ChatQuote)
  const [failed, setFailed] = useState(false)
  if (!insert) return null
  const label = [kind, code, revision && 'v' + revision].filter(Boolean).join(' · ')
  const title = (zh ? '实验管理 · ' : 'Experiments · ') + label
  const quote = () => {
    const body = name.replace(/\s+/g, ' ').trim()
    const link = resourceLink({ entity, id })
    setFailed(!insert(title + ' — ' + body + ' [' + kind + '](' + link + ')', { label, title, body }))
  }
  return <>
    <Button size={primary ? 'md' : 'sm'} variant={primary ? 'primary' : 'outline'} onClick={quote}
      title={compact ? title + ' · ' + name : undefined}>
      {compact ? (zh ? '引用' : 'Quote') : (zh ? '引用到聊天' : 'Quote in chat')}
    </Button>
    {failed && <small role="alert">{zh ? '当前无法引用，请检查会话是否可输入。' : 'Chat input unavailable.'}</small>}
  </>
}
