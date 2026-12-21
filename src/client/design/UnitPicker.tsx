import { useId, useState, useEffect } from 'react'
import { Button, Input } from './Controls.tsx'
import s from './design.module.css'

const units = [
  'M',
  'mM',
  'μM',
  'nM',
  'pM',
  'fM',
  'g/L',
  'mg/L',
  'μg/L',
  'ng/L',
  'mg/mL',
  'μg/mL',
  'ng/mL',
  'pg/mL',
  'U/mL',
  '%',
]
const normalize = (text: string) => text.trim().replace(/^[µu]/, 'μ').toLowerCase()
export function UnitPicker({
  value,
  onChange,
  name,
  zh,
}: {
  value: string
  onChange: (value: string) => void
  name: string
  zh: boolean
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [search, query] = useState('')
  const [active, highlight] = useState(0)
  const list = units.filter((u) => normalize(u).includes(normalize(search)))
  if (search.trim() && !units.some((u) => normalize(u) === normalize(search))) list.push(search.trim())
  useEffect(() => {
    if (open) document.getElementById(id + '-' + active)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, id, search])
  function choose(unit: string) {
    onChange(unit)
    setOpen(false)
  }
  return (
    <div className={s.picker}>
      <Input
        role="combobox"
        autoComplete="off"
        aria-label={name}
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open ? id + '-' + active : undefined}
        placeholder={open ? (zh ? '搜索浓度单位' : 'Search units') : zh ? '选择单位' : 'Unit'}
        value={open ? search : value}
        maxLength={30}
        onFocus={() => {
          query('')
          highlight(0)
          setOpen(true)
        }}
        onClick={() => {
          if (!open) {
            query('')
            highlight(0)
            setOpen(true)
          }
        }}
        onChange={(e) => {
          query(e.target.value)
          highlight(0)
          setOpen(true)
        }}
        onBlur={() => {
          if (open && search.trim())
            choose(list.find((u) => normalize(u) === normalize(search)) ?? search.trim())
          else setOpen(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.preventDefault()
            e.stopPropagation()
            setOpen(false)
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
            highlight((active + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length)
          }
          if (e.key === 'Enter' && open) {
            e.preventDefault()
            choose(list[active]!)
          }
        }}
      />
      {open && (
        <div id={id} role="listbox" className={s.unitList}>
          {list.map((unit, i) => (
            <Button
              size="sm"
              key={unit}
              id={id + '-' + i}
              role="option"
              tabIndex={-1}
              aria-selected={unit === value}
              data-active={i === active}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(unit)}
            >
              {unit}
              {unit === value ? ' ✓' : ''}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
