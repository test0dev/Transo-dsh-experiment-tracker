import { useState } from 'react'
import { Button } from './Controls.tsx'
import s from './design.module.css'

export function ConditionNote({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string
  value: string
  placeholder: string
  onChange: (value: string) => void
}) {
  const [editing, edit] = useState(false)
  return (
    <div className={s.noteCell}>
      {editing ? (
        <textarea
          aria-label={label}
          autoFocus
          rows={3}
          maxLength={1000}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => edit(false)}
        />
      ) : (
        <Button size="sm" aria-label={label} onClick={() => edit(true)}>
          <span>{value.trim() ? value : placeholder}</span>
        </Button>
      )}
    </div>
  )
}
