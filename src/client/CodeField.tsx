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
}: {
  label: string
  zh: boolean
  code: string
  change: (value: string) => void
  error: ReturnType<typeof codeError>
  generate: () => void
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
          placeholder="ABC0001"
          onChange={(e) => change(normalizeCode(e.target.value))}
        />
        <Button type="button" variant="outline" onClick={generate}>
          {t('自动生成', 'Generate')}
        </Button>
      </div>
      <small id={id + '-hint'} className={error ? s.danger : undefined}>
        {error === 'duplicate'
          ? t('该编号已被占用，请更换。', 'This code is already in use.')
          : t('1–3 个英文字母 + 4 位数字，例如 AB0012', '1–3 letters and 4 digits, e.g. AB0012')}
      </small>
    </div>
  )
}
