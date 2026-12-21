import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Entry } from './careModel.ts'
import page from './page.module.css'
import s from './care.module.css'

type Gesture = { id: number; record: Entry; x: number; y: number; moving: boolean; frame: HTMLElement | null }
function hit(g: Gesture) {
  const el = document.elementFromPoint(g.x, g.y)
  const slot = el?.closest<HTMLElement>('[data-rack][data-slot]')
  const valid =
    slot && g.frame?.contains(slot) && slot.dataset.kind === g.record.kind && slot.dataset.used === 'false'
  return { el, destination: valid ? slot.dataset : null }
}
export function useRackDrag() {
  const gesture = useRef<Gesture | null>(null)
  const suppressClick = useRef(false)
  const [dragging, drag] = useState<Entry>()
  const [target, highlight] = useState('')
  function endDrag() {
    gesture.current = null
    drag(undefined)
    highlight('')
  }
  useEffect(() => {
    if (!dragging) return
    function cancel(e: KeyboardEvent) {
      if (e.key === 'Escape') endDrag()
    }
    function tick() {
      const g = gesture.current
      if (!g?.moving) return
      const { el, destination } = hit(g)
      highlight(destination ? destination.rack + '/' + destination.slot : '')
      const frame = g.frame
      if (frame) {
        const rect = frame.getBoundingClientRect()
        const delta = (pos: number, min: number, max: number) =>
          pos < min + 45 ? -10 : pos > max - 45 ? 10 : 0
        frame.scrollTop += delta(g.y, rect.top, rect.bottom)
        const scroll = el?.closest<HTMLElement>('.' + s.scroll)
        if (scroll) {
          const box = scroll.getBoundingClientRect()
          scroll.scrollLeft += delta(g.x, box.left, box.right)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    let raf = requestAnimationFrame(tick)
    window.addEventListener('blur', endDrag)
    window.addEventListener('keydown', cancel)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('blur', endDrag)
      window.removeEventListener('keydown', cancel)
    }
  }, [dragging])
  function start(e: PointerEvent<HTMLButtonElement>, record?: Entry) {
    if (!e.isPrimary || e.button !== 0) return
    suppressClick.current = false
    if (!record) return
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current = {
      id: e.pointerId,
      record,
      x: e.clientX,
      y: e.clientY,
      moving: false,
      frame: e.currentTarget.closest('.' + page.frame),
    }
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    if (!g.moving) {
      if (Math.hypot(g.x - e.clientX, g.y - e.clientY) < 5) return
      g.moving = true
      suppressClick.current = true
      drag(g.record)
    }
    g.x = e.clientX
    g.y = e.clientY
  }
  function drop(e: PointerEvent<HTMLButtonElement>, save: (item: Entry, rack: string, slot: string) => void) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    move(e)
    endDrag()
    if (!g.moving) return
    const { destination } = hit(g)
    if (destination?.rack && destination.slot) save(g.record, destination.rack, destination.slot)
  }
  return { dragging, target, start, move, drop, endDrag, suppressClick }
}
