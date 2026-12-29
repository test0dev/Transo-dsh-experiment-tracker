import { useId } from 'react'
import { codeError, normalizeCode } from '../data/designCode.ts'
import { Button, Input } from './design/Controls.tsx'
import s from './design/design.module.css'

export function CodeField({
  label,
  zh,
  code,
  change,
  error,
  generate,
  project = false,
}: {
  label: string
  zh: boolean
  code: string
  change: (value: string) => void
  error: ReturnType<typeof codeError>
  generate: () => void
  project?: boolean
}) {
  const t = (cn: string, en: string) => (zh ? cn : en)
  const id = useId()
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className={s.inline}>
        <Input
          id={id}
          required
          aria-invalid={!!error}
          aria-describedby={id + '-hint'}
          value={code}
          placeholder={project ? 'ABCD' : 'ABC0001'}
          name={project ? 'code' : undefined}
          maxLength={project ? 4 : undefined}
          onFocus={project ? e => e.target.select() : undefined}
          onChange={(e) => change(normalizeCode(e.target.value))}
        />
        <Button type="button" variant="outline" onClick={generate}>
          {t('自动生成', 'Generate')}
        </Button>
      </div>
      <small role={error ? 'alert' : undefined} id={id + '-hint'} className={error ? s.danger : undefined}>
        {error === 'duplicate'
          ? t('该编号已被占用，请更换。', 'This code is already in use.')
          : project
            ? t('可自定义四位英文字母，创建后固定。', 'Choose four letters. Fixed after creation.')
            : t('1–3 个英文字母 + 4 位数字，例如 AB0012', '1–3 letters and 4 digits, e.g. AB0012')}
      </small>
    </div>
  )
}
