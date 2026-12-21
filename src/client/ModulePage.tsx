import { useLayoutEffect, useRef, type ReactNode } from 'react'
import css from './page.module.css'

// Keep module scrolling below the persistent navigation. Only nested pages
// that supply a position key restore their previous scroll offset.
export function ModulePage({
  children,
  hidden = false,
  className,
  positionKey,
}: {
  children: ReactNode
  hidden?: boolean
  className?: string
  positionKey?: string
}) {
  const frame = useRef<HTMLElement>(null)
  const positions = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    if (!hidden && frame.current && positionKey !== undefined) {
      frame.current.scrollTop = positions.current.get(positionKey) ?? 0
    }
  }, [positionKey, hidden])

  return (
    <section
      ref={frame}
      hidden={hidden}
      className={css.frame}
      onScroll={(event) => {
        if (!hidden && positionKey !== undefined)
          positions.current.set(positionKey, event.currentTarget.scrollTop)
      }}
    >
      <div className={[css.page, className].filter(Boolean).join(' ')}>{children}</div>
    </section>
  )
}
