import { useEffect, useRef, useState } from 'react'
import { Button, Input } from './Controls.tsx'
import { colors, colorInk } from './model.ts'
import s from './design.module.css'

type Props = { value: string; zh: boolean; onChange: (color: string) => void }

export function ConditionPalette({ value, zh, onChange }: Props) {
  const custom = zh ? '自定义颜色' : 'Custom color'
  const [hex, setHex] = useState(value)
  const native = useRef<HTMLInputElement>(null)
  useEffect(() => setHex(value), [value])
  // Native change fires when the picker commits, not on every drag in its preview.
  useEffect(() => {
    const input = native.current!
    const commit = () => onChange(input.value)
    input.addEventListener('change', commit)
    return () => input.removeEventListener('change', commit)
  }, [onChange, value])
  return (
    <div className={s.palette}>
      <div className={s.inline}>
        {colors.map((color) => (
          <Button
            key={color}
            size="sm"
            className={s.swatch}
            aria-label={color}
            aria-pressed={color === value}
            style={{ background: color, color: colorInk(color) }}
            onClick={() => onChange(color)}
          >
            {color === value ? '✓' : ''}
          </Button>
        ))}
      </div>
      <div className={s.customColor}>
        <label>
          <input
            ref={native}
            className={s.compact}
            type="color"
            aria-label={custom}
            defaultValue={value}
            key={value}
          />
          {custom}
        </label>
        <Input
          aria-label={zh ? '十六进制颜色' : 'Hex color'}
          value={hex}
          maxLength={7}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const text = e.target.value
            setHex(text)
            if (/^#?[0-9a-f]{6}$/i.test(text)) onChange('#' + text.slice(-6).toLowerCase())
          }}
          onBlur={() => setHex(value)}
        />
      </div>
    </div>
  )
}

export function ConditionColor({ label, letter, ...props }: Props & { label: string; letter: string }) {
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
    }
  }, [open])
  return (
    <div
      className={s.colorAnchor}
      ref={root}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          setOpen(false)
          root.current?.querySelector('button')?.focus()
        }
      }}
    >
      <Button
        size="sm"
        className={s.colorKey}
        style={{ background: props.value, color: colorInk(props.value) }}
        title={label}
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          const bounds = e.currentTarget.getBoundingClientRect()
          const viewport = root.current?.closest('[role=dialog],section')?.getBoundingClientRect()
          if (viewport) {
            const width = Math.min(328, window.innerWidth - 144)
            root.current?.style.setProperty(
              '--palette-left',
              Math.min(0, viewport.right - bounds.left - width - 28) + 'px',
            )
            root.current?.toggleAttribute(
              'data-above',
              viewport.bottom - bounds.bottom < 135 && bounds.top - viewport.top > 150,
            )
          }
          setOpen(!open)
        }}
      >
        {letter}
      </Button>
      {open && (
        <ConditionPalette
          {...props}
          onChange={(color) => {
            props.onChange(color)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}
