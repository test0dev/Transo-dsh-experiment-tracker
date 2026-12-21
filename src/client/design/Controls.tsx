import { useEffect, useState, type ReactNode, useId, type ComponentPropsWithoutRef } from 'react'
import page from '../page.module.css'
import { key } from './model.ts'
import { Modal, Input as TextField, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import s from './design.module.css'
export { Button } from '@deepseek-ai/dsh-client-ui-primitives'

export function Input(props: ComponentPropsWithoutRef<'input'>) {
  if (props.type !== 'checkbox' && props.type !== 'color') return <TextField {...props} />
  return (
    <input
      {...props}
      className={s.compact}
      ref={(el) => {
        if (el && props.type === 'checkbox') el.indeterminate = props['aria-checked'] === 'mixed'
      }}
    />
  )
}

export function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string
  value: T
  options: { label: string; value: T }[]
  onChange: (value: T) => void
  className?: string
}) {
  const id = useId()
  return (
    <SegmentedControl
      id={id}
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      className={className}
    />
  )
}

export function Dialog({
  zh,
  close,
  title,
  children,
}: {
  zh: boolean
  close: () => void
  title: string
  children: ReactNode
}) {
  return (
    <Modal open onClose={close} title={title} closeLabel={zh ? '关闭' : 'Close'} className={s.modal}>
      <div className={[page.dialogForm, s.root, s.dialog].join(' ')}>{children}</div>
    </Modal>
  )
}

type PreviewSize = 'small' | 'medium' | 'large'
export function usePreviewSize(zh: boolean, gallery: 'designs' | 'templates') {
  const previewSizeKey = key + (gallery === 'templates' ? '.templates' : '') + '.preview-size'
  function readSize(): PreviewSize {
    try {
      const stored = localStorage.getItem(previewSizeKey)
      if (stored === 'small' || stored === 'large') return stored
    } catch {
      /* Storage is optional. */
    }
    return 'medium'
  }
  const [previewSize, setPreviewSize] = useState<PreviewSize>(readSize)
  useEffect(() => {
    const refresh = () => setPreviewSize(readSize())
    window.addEventListener(previewSizeKey, refresh)
    return () => window.removeEventListener(previewSizeKey, refresh)
  }, [previewSizeKey])
  function resizePreviews(next: PreviewSize) {
    setPreviewSize(next)
    try {
      localStorage.setItem(previewSizeKey, next)
      window.dispatchEvent(new Event(previewSizeKey))
    } catch {
      // Keep the preference for this session only.
    }
  }
  const t = (cn: string, en: string) => (zh ? cn : en)
  const sizePicker = (
    <Segments
      label={t('预览尺寸', 'Preview size')}
      value={previewSize}
      options={[
        { value: 'small', label: t('小', 'S') },
        { value: 'medium', label: t('中', 'M') },
        { value: 'large', label: t('大', 'L') },
      ]}
      onChange={resizePreviews}
    />
  )
  return { previewSize, sizePicker }
}
