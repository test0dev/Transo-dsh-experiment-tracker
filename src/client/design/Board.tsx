import { cellReading, readingColor, type ReadingSeries } from './readings.ts'
import { designTitle } from '../../data/designCode.ts'
import { Button, Segments } from './Controls.tsx'
import { useLayoutEffect, useRef, useState } from 'react'
import { templateTitle } from './gelTemplates.ts'
import { drawGel, gelGeometry } from './gelDrawing.ts'
import {
  readingText,
  colorInk,
  plateSummary,
  plateGrid,
  wellsInBox,
  rectangle,
  conditions,
  concentration,
  erase,
  hasMark,
  cellName,
  moveMarks,
  home,
  zoomAt,
  type Design,
} from './model.ts'
import { svgPainter, svgSurface } from './svg.ts'
import s from './design.module.css'

function geometry(d: Design, w: number, h: number, mini: boolean) {
  if (d.gel) return gelGeometry(d, w, h, mini)
  const left = mini ? 0 : d.kind === 'flow' ? Math.min(92, Math.max(54, w * 0.16)) : 36,
    top = mini ? 0 : d.kind === 'plate' ? 32 : 44
  const dx = (w - left) / d.cols,
    dy = (h - top) / d.rows
  return { left, top, dx, dy }
}
export function designSummary(d: Design, zh: boolean) {
  const lanes = Object.entries(d.gel?.references ?? {}).map(
    ([i, item]) => 'L' + (Number(i) + 1) + ' · ' + templateTitle(item),
  )
  return lanes.length
    ? lanes.join('    ')
    : d.gel?.template
      ? [d.gel.template.brand, d.gel.template.name, d.gel.template.version].filter(Boolean).join(' · ')
      : plateSummary(d, zh)
}

function draw(
  surface: SVGSVGElement,
  d: Design,
  mini: boolean,
  mode: 'interactive' | 'file' | 'preview' = 'interactive',
  zh = false,
  series?: ReadingSeries,
) {
  const exporting = mode !== 'interactive'
  const compact = mode === 'preview' && !d.gel
  const w = exporting ? (compact ? 720 : 1000) : surface.clientWidth,
    h = exporting ? (compact ? 468 : d.gel ? Math.max(650, 70 + 40 * d.rows) : 650) : surface.clientHeight
  if (!w || !h) return
  const style = exporting ? undefined : getComputedStyle(surface)
  const ink = d.gel?.dark ? '#e7f0fc' : exporting ? '#26343a' : style!.color
  const line = exporting ? '#e4e9eb' : style!.getPropertyValue('--grid'),
    accent = style?.getPropertyValue('--accent') || '#20897f'
  const height = mode === 'file' ? h + 180 : h
  const painter = svgPainter(surface, w, height, exporting, ink)
  const { box, label } = painter
  if (exporting) {
    box(0, 0, w, height, 0, d.gel?.dark ? '#101927' : '#fff')
  }
  if (mode === 'file') {
    const summary = designSummary(d, zh)
    label(designTitle(d), w / 2, summary ? 24 : 36, w - 60, 24)
    if (summary) label(summary, w / 2, 51, w - 60, 14)
    d.labels.forEach((group, i) => {
      const x = 30 + (i % 4) * 240,
        y = h + 98 + Math.floor(i / 4) * 40
      box(x, y, 25, 25, 6, group.color)
      label(String.fromCharCode(65 + i), x + 12, y + 12, 20, 14, colorInk(group.color))
      const details = concentration(group)
      label(group.name, x + 125, y + (details ? 5 : 12), 180, 15)
      if (details) label(details, x + 125, y + 22, 180, 11)
    })
    painter.translate(65)
  }
  const drawReading = series
    ? (i: number, description: string, x: number, y: number, dx: number, dy: number) => {
        // Keep a gutter around each reading, including its selection ring.
        const tileWidth = Math.min(dx - 6, dx * 0.82, 76)
        const tileHeight = Math.min(dy - 6, dy * 0.76, tileWidth, 56)

        const value = series.values.get(i)
        const fill =
          value === undefined
            ? d.gel?.dark
              ? '#273548'
              : d.gel
                ? '#dae4eb'
                : line
            : readingColor(series, value)
        const size = Math.min(14, Math.max(10, dx * 0.37), tileHeight * 0.55)
        const text = value === undefined ? '—' : cellReading(value, tileWidth + 4)
        const left = x - tileWidth / 2,
          top = y - tileHeight / 2
        painter.cell(i, description, left - 1.5, top - 1.5, tileWidth + 3, tileHeight + 3)
        box(left, top, tileWidth, tileHeight, 3, fill)
        label(
          text,
          x,
          y,
          tileWidth - 2,
          size,
          value === undefined ? (d.gel && !d.gel.dark ? '#354654' : ink) : colorInk(fill),
          false,
          600,
        )
      }
    : undefined
  if (d.gel) {
    drawGel(painter, d, w, h, mini, drawReading)
    painter.finish()
    return
  }
  if (d.kind === 'doc') {
    const lines = d.notes.split('\n').filter(Boolean)
    box(w * 0.16, 2, w * 0.68, h - 4, 6, style?.getPropertyValue('--paper') || '#fff', line)
    for (let i = 0; i < Math.min(7, lines.length); i++)
      box(
        w * 0.23,
        16 + i * 15,
        Math.min(w * 0.51, Math.max(22, lines[i]!.length * 6)),
        i ? 4 : 7,
        3,
        i ? line : accent,
      )
    painter.finish()
    return
  }
  const plate = d.kind === 'plate'
  const grid = plate && !mini ? plateGrid(d, w, h, !!series) : undefined
  const { left, top, dx, dy } = grid ?? geometry(d, w, h, mini)
  const pitch = Math.min(dx, dy)
  const coordSize = grid?.coordSize ?? 0,
    offset = grid?.offset ?? 0
  if (plate && !mini && !exporting)
    surface.style.setProperty('--well-ring', String(Math.min(2.4, pitch * 0.06)))
  if (!mini) {
    if (plate && mode !== 'preview') {
      box(0, top - 2, w, 1, 0, ink, undefined, 0, 0.18)
      box(left, 0, 1, h, 0, ink, undefined, 0, 0.18)
    }
    const axisLabel = (text: string, x: number, y: number, max: number) =>
      label(text, x, y, max, 12, ink, false, plate ? 700 : 500)
    d.colNames.forEach((name, i) =>
      axisLabel(plate ? String(i + 1) : name, left + dx * (i + 0.5), plate ? 16 : 19, dx - 4),
    )
    d.rowNames.forEach((name, i) =>
      axisLabel(
        plate ? String.fromCharCode(65 + i) : name,
        left / 2 - 4,
        top + dy * (i + 0.5) - offset,
        left - 10,
      ),
    )
  }
  d.marks.forEach((m, i) => {
    const x = left + ((i % d.cols) + 0.5) * dx,
      y = top + (Math.floor(i / d.cols) + 0.5) * dy - offset
    const cm = d.labels[m - 1]?.color
    const scale = Math.min(dx, dy),
      radius = plate && !mini ? scale * 0.28 : scale * 0.393
    const well = d.wells?.[i],
      ids = conditions(d, i)
    const info = ids.map((n) => {
      const l = d.labels[n - 1]!
      return [l.name, concentration(l)].filter(Boolean).join(' ')
    })
    const description = [
      cellName(d, i),
      well?.name,
      ...info,
      ...(well?.readings ?? d.readings?.[i] ?? []).map(readingText),
      well?.note,
      well?.sampled ? '✓' : '',
    ]
      .filter(Boolean)
      .join(' · ')
    if (drawReading) return drawReading(i, description, x, y, dx, dy)
    if (!mini) {
      const gap = plate ? 0 : 2
      painter.cell(
        i,
        description,
        x - dx / 2 + gap,
        y - dy / 2 + gap,
        dx - gap * 2,
        dy - gap * 2,
        plate ? radius : undefined,
      )
    }
    if (plate) {
      const named = well?.color || well?.name || well?.note || well?.sampled || well?.readings?.length
      const color = d.wellLabelMode ? well?.color || (named ? '#20897f' : line) : cm || line
      const split = !d.wellLabelMode && ids.length > 1
      if (split)
        painter.sectors(
          x,
          y,
          radius,
          ids.map((n) => d.labels[n - 1]!.color),
        )
      else box(x - radius, y - radius, 2 * radius, 2 * radius, radius, color)
      const text = d.wellLabelMode
        ? well?.name || (named ? cellName(d, i) : '')
        : ids.map((n) => String.fromCharCode(64 + n)).join('')
      if (!mini && text && scale >= 18) {
        const short = Array.from(text).length > 6 ? Array.from(text).slice(0, 5).join('') + '…' : text
        label(
          short,
          x,
          y,
          radius * 1.6,
          Math.min(14, radius * 0.86),
          split ? 'white' : colorInk(color),
          split,
        )
      }
      if (!mini) {
        label(
          cellName(d, i),
          x,
          y + radius + coordSize * 0.94,
          dx - 2,
          coordSize,
          exporting ? '#566571' : ink,
        )
      }
      if (well?.sampled) {
        const r = radius * 0.32
        box(x + radius * 0.68 - r, y + radius * 0.68 - r, 2 * r, 2 * r, r, '#106353', 'white')
        if (!mini) label('✓', x + radius * 0.68, y + radius * 0.68, r * 1.5, r * 1.45, 'white')
      }
    } else {
      const width = mini ? dx * 0.92 : dx - 8,
        height = mini ? dy * 0.86 : dy - 8
      box(x - width / 2, y - height / 2, width, height, mini ? 3 : 5, cm ? cm + '23' : line)
      if (cm) box(x - scale * 0.19, y - scale * 0.19, scale * 0.38, scale * 0.38, scale, cm)
    }
  })
  painter.finish()
}
export function exportSvg(d: Design, zh: boolean, mode: 'file' | 'preview' = 'file') {
  const svg = svgSurface()
  draw(svg, d, false, mode, zh)
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' })
}
type Mode = 'select' | 'move' | 'pan'
type Gesture = {
  click: boolean
  pointer: number
  mode: Mode | 'marquee'
  start: number
  x: number
  y: number
  before: number[]
  toggle: boolean
  last: number
}
const none: number[] = []
function cellAt(target: EventTarget | null) {
  const cell = target instanceof Element ? target.closest('[data-cell]') : null
  return cell ? Number(cell.getAttribute('data-cell')) : -1
}
export function Board({
  data: d,
  series,
  selection = none,
  select,
  zh,
  change,
  edit,
}: {
  data: Design
  series?: ReadingSeries
  selection?: number[]
  select?: (v: number[]) => void
  zh: boolean
  change?: (changes: Partial<Design>) => void
  edit?: (index: number) => void
}) {
  const ref = useRef<SVGSVGElement>(null)
  const marquee = useRef<HTMLDivElement>(null)
  const drag = useRef<Gesture | null>(null)
  const [mode, tool] = useState<Mode>('select')
  const [view, transform] = useState(home)
  const [focus, point] = useState(-1)
  const [preview, show] = useState<number[]>([])
  const [blocked, warn] = useState(false)
  const [wheelActive, activateWheel] = useState(false)
  const mini = !select
  const t = (cn: string, en: string) => (zh ? cn : en)
  useLayoutEffect(() => {
    const svg = ref.current!
    const paint = () => draw(svg, d, mini, 'interactive', zh, series)
    const sizes = new ResizeObserver(paint)
    const theme = new MutationObserver(paint)
    sizes.observe(svg)
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'style'],
    })
    paint()
    return () => {
      sizes.disconnect()
      theme.disconnect()
    }
  }, [d, mini, zh, series])
  useLayoutEffect(() => {
    const svg = ref.current!
    if (mini) return
    const chosen = new Set(selection),
      targets = new Set(preview)
    svg.querySelectorAll<SVGGElement>('[data-cell]').forEach((cell, i) => {
      cell.setAttribute('aria-selected', String(chosen.has(i)))
      cell.toggleAttribute('data-focus', focus === i)
      cell.toggleAttribute('data-target', targets.has(i))
    })
  }, [selection, preview, focus, d, mini, series])
  useLayoutEffect(() => {
    if (mini) return
    const svg = ref.current!
    for (const layer of svg.children)
      layer.setAttribute('transform', 'translate(' + view.x + ' ' + view.y + ') scale(' + view.scale + ')')
  }, [view, d, mini, series])
  useLayoutEffect(() => {
    if (mini || !wheelActive) return
    const svg = ref.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      if (drag.current) return
      const r = svg.getBoundingClientRect()
      transform((v) =>
        zoomAt(
          v,
          v.scale * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.035 : 0.002)),
          e.clientX - r.left,
          e.clientY - r.top,
        ),
      )
    }
    svg.addEventListener('wheel', wheel, { passive: false })
    return () => svg.removeEventListener('wheel', wheel)
  }, [mini, wheelActive])
  if (mini) return <svg ref={ref} className={s.mini} aria-hidden="true" />
  const zoom = (n: number) => {
    const svg = ref.current!
    transform((v) => zoomAt(v, v.scale * n, svg.clientWidth / 2, svg.clientHeight / 2))
  }
  function hit(x: number, y: number) {
    const el = document.elementFromPoint(x, y)
    return ref.current?.contains(el) ? cellAt(el) : -1
  }
  function choose(g: Gesture, indices: number[]) {
    const result = new Set(g.toggle ? g.before : [])
    for (const index of indices) {
      if (g.toggle && result.has(index)) result.delete(index)
      else result.add(index)
    }
    const next = [...result]
    if (next.length !== selection.length || next.some((id, i) => id !== selection[i])) select?.(next)
  }
  function dragBox(g: Gesture, x: number, y: number) {
    const svg = ref.current!,
      overlay = marquee.current!
    if (overlay.hidden && Math.hypot(x - g.x, y - g.y) < 3) return
    const bounds = svg.getBoundingClientRect()
    const endX = Math.max(bounds.left, Math.min(bounds.right, x)),
      endY = Math.max(bounds.top, Math.min(bounds.bottom, y))
    const box = {
      left: Math.min(g.x, endX) - bounds.left,
      top: Math.min(g.y, endY) - bounds.top,
      width: Math.abs(endX - g.x),
      height: Math.abs(endY - g.y),
    }
    overlay.hidden = false
    Object.assign(overlay.style, {
      left: box.left + 'px',
      top: box.top + 'px',
      width: box.width + 'px',
      height: box.height + 'px',
    })
    const grid =
      d.kind === 'plate'
        ? plateGrid(d, svg.clientWidth, svg.clientHeight, !!series)
        : { ...geometry(d, svg.clientWidth, svg.clientHeight, false), offset: 0 }
    choose(g, wellsInBox(d, grid, view, box))
  }
  function cancel() {
    if (marquee.current) marquee.current.hidden = true
    drag.current = null
    show([])
    warn(false)
  }
  const controls = { select: t('选择', 'Select'), move: t('移动', 'Move'), pan: t('平移', 'Pan') }
  const pos = focus < 0 || focus >= d.marks.length ? (selection[0] ?? 0) : focus
  return (
    <>
      <div className={s.toolsRow}>
        <Segments
          label={t('画布工具', 'Board tools')}
          value={mode}
          options={((change ? ['select', 'move', 'pan'] : ['select', 'pan']) as Mode[]).map((k) => ({
            value: k,
            label: controls[k],
          }))}
          onChange={(k) => {
            cancel()
            tool(k)
          }}
        />
        <small role="status" className={blocked ? s.toolHint + ' ' + s.danger : s.toolHint}>
          {blocked
            ? t('目标被占用或超出范围，无法移动', 'Occupied or outside the board')
            : mode === 'pan'
              ? t(
                  '拖动画面，单击后滚轮缩放，点击百分比复位',
                  'Drag to pan · Wheel to zoom · Click percentage to reset',
                )
              : !change
                ? t('点击查看属性', 'Select to inspect')
                : mode === 'move'
                  ? t(
                      '将标注拖到空位，多选后可一起移动',
                      'Drag marks to free cells, individually or together',
                    )
                  : d.gel
                    ? t(
                        '拖动框选 · 双击条带编辑 · Alt 拖动平移',
                        'Drag to select · Double-click a band to edit · Alt-drag to pan',
                      )
                    : d.kind === 'plate'
                      ? t(
                          '空白处拖动框选 · 双击孔编辑首个条件 · Alt 拖动平移',
                          'Drag to select · Double-click to edit the first condition · Alt-drag to pan',
                        )
                      : t(
                          '拖动框选 · 双击标注编辑分组 · Alt 拖动平移',
                          'Drag to select · Double-click to edit a group · Alt-drag to pan',
                        )}
        </small>
        <div className={s.inline}>
          <Button
            size="sm"
            aria-label={t('缩小', 'Zoom out')}
            disabled={view.scale <= 0.4}
            onClick={() => zoom(0.8)}
          >
            −
          </Button>
          <Button
            size="sm"
            title={t(
              '点击复位 · 单击画布后滚轮缩放，移出退出',
              'Reset · Click the board to zoom with the wheel, leave to stop',
            )}
            onClick={() => transform(home)}
          >
            {Math.round(view.scale * 100)}%
          </Button>
          <Button
            size="sm"
            aria-label={t('放大', 'Zoom in')}
            disabled={view.scale >= 6}
            onClick={() => zoom(1.25)}
          >
            ＋
          </Button>
          <Button size="sm" onClick={() => transform(home)}>
            {t('适应画布', 'Fit')}
          </Button>
        </div>
      </div>
      <div
        className={s.surface}
        data-readings={series ? true : undefined}
        style={
          d.gel
            ? { minHeight: 104 + 36 * d.rows }
            : d.kind === 'flow'
              ? { minHeight: 44 + 32 * d.rows }
              : undefined
        }
        data-scrollable={d.kind !== 'plate' || !!series ? true : undefined}
        data-plate={d.kind === 'plate' ? d.rows * d.cols : undefined}
      >
        <svg
          ref={ref}
          style={{
            minWidth: d.gel
              ? 58 + d.cols * 21
              : d.kind === 'flow'
                ? 64 + d.cols * 32
                : series
                  ? 36 + d.cols * 25
                  : undefined,
          }}
          tabIndex={0}
          className={s.vector}
          data-mode={mode}
          data-kind={d.kind}
          onBlur={() => {
            point(-1)
            activateWheel(false)
          }}
          onPointerLeave={() => activateWheel(false)}
          data-wheel-active={wheelActive || undefined}
          onFocus={(e) => {
            if (e.currentTarget.matches(':focus-visible')) point(pos)
          }}
          data-dark={!!d.gel?.dark}
          role="grid"
          aria-label={designTitle(d)}
          onPointerDown={(e) => {
            if ((e.button !== 0 && e.button !== 1) || drag.current) return
            const i = cellAt(e.target)
            const toggle = e.ctrlKey || e.metaKey
            const action =
              mode === 'pan' || e.button === 1 || e.altKey
                ? 'pan'
                : i < 0 && mode === 'select'
                  ? 'marquee'
                  : mode === 'move' && hasMark(d, i)
                    ? 'move'
                    : 'select'
            if (i < 0 && action !== 'pan' && action !== 'marquee') {
              e.preventDefault()
              e.currentTarget.blur()
              select([])
              point(-1)
              return
            }
            e.preventDefault()
            e.currentTarget.focus({ preventScroll: true })
            e.currentTarget.setPointerCapture(e.pointerId)
            point(-1)
            warn(false)
            const before = action === 'move' && !selection.includes(i) ? [i] : selection
            const g: Gesture = {
              click: e.button === 0,
              mode: action,
              pointer: e.pointerId,
              x: e.clientX,
              y: e.clientY,
              start: e.shiftKey && action === 'select' ? (selection[0] ?? i) : i,
              last: i,
              before,
              toggle,
            }
            drag.current = g
            if (action === 'select') choose(g, rectangle(d, g.start, i))
            if (action === 'move') select(before)
          }}
          onPointerMove={(e) => {
            const g = drag.current
            if (!g || g.pointer !== e.pointerId) return
            if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 2 || g.mode === 'pan') g.click = false
            if (g.mode === 'pan') {
              const dx = e.clientX - g.x,
                dy = e.clientY - g.y
              g.x = e.clientX
              g.y = e.clientY
              transform((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
              return
            }
            if (g.mode === 'marquee') return dragBox(g, e.clientX, e.clientY)
            const i = hit(e.clientX, e.clientY)
            if (g.last === i) return
            g.last = i
            if (g.mode === 'select') {
              if (i >= 0) choose(g, rectangle(d, g.start, i))
            } else {
              const next = moveMarks(d, g.before, g.start, i)
              show(next?.targets ?? [])
              warn(!next)
            }
          }}
          onPointerUp={(e) => {
            const g = drag.current
            if (!g || e.pointerId !== g.pointer) return
            if (g.mode === 'marquee') {
              dragBox(g, e.clientX, e.clientY)
              if (marquee.current?.hidden) {
                if (!g.click) e.currentTarget.blur()
                select([])
              }
            }
            if (g.mode === 'move') {
              const end = hit(e.clientX, e.clientY)
              const result = moveMarks(d, g.before, g.start, end)
              if (result && end !== g.start) {
                const { targets, ...patch } = result
                change?.(patch)
                select(targets)
              }
            }
            if (g.click) activateWheel(true)
            cancel()
          }}
          onPointerCancel={cancel}
          onLostPointerCapture={() => {
            if (drag.current) cancel()
          }}
          onDoubleClick={(e) => {
            const i = hit(e.clientX, e.clientY)
            if (mode !== 'pan' && i >= 0) {
              select([i])
              if (d.marks[i]) edit?.(d.marks[i]! - 1)
            }
          }}
          onKeyDown={(e) => {
            const step: Record<string, number> = {
              ArrowRight: 1,
              ArrowLeft: -1,
              ArrowUp: -d.cols,
              ArrowDown: d.cols,
            }
            if (e.key === 'Escape') {
              activateWheel(false)
              cancel()
              select([])
              point(-1)
            } else if (e.key === 'Enter' && d.marks[pos]) edit?.(d.marks[pos]! - 1)
            else if (e.key === ' ')
              select(selection.includes(pos) ? selection.filter((i) => i !== pos) : [...selection, pos])
            else if (step[e.key]) point(Math.min(d.marks.length - 1, Math.max(0, pos + step[e.key]!)))
            else if (e.key === 'Delete' || e.key === 'Backspace') {
              if (selection.length) change?.(erase(d, selection))
            } else return
            e.preventDefault()
          }}
        />
        <div aria-hidden="true" ref={marquee} hidden className={s.marquee} />
      </div>
    </>
  )
}
