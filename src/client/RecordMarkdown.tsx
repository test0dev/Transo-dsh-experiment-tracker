import { MarkdownText, extractMarkdownPlainText } from '@deepseek-ai/dsh-client-ui-primitives'

export function RecordMarkdown({ text, zh }: { text: string; zh: boolean }) {
  return <MarkdownText text={text} labels={{
    code: { copyLabel: zh ? '复制' : 'Copy', copiedLabel: zh ? '已复制' : 'Copied' },
    footnotes: zh ? '脚注' : 'Footnotes',
  }}/>
}

// Inline summaries are also rendered inside buttons, where a full document would nest controls.
export function recordSummary(text: string) {
  return extractMarkdownPlainText(text, { mode: 'first-paragraph' })
}
