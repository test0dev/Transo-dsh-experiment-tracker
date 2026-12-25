// Reuse SVG nodes across hover and selection updates. Each grid cell owns a group
// with a hit area on screen and a stable ID in the exported document.
const ns = 'http://www.w3.org/2000/svg'
export function svgSurface() {
  return document.createElementNS(ns, 'svg')
}

function attributes(node: SVGElement, values: Record<string, string | number>) {
  for (const [name, value] of Object.entries(values)) {
    const next = String(value)
    if (node.getAttribute(name) !== next) node.setAttribute(name, next)
  }
}

function layer(svg: SVGElement, index: number) {
  let group = svg.children[index]
  if (!group) group = svg.appendChild(document.createElementNS(ns, 'g'))
  const root = group
  let offset = 0
  return {
    node(
      tag: 'path' | 'rect' | 'circle' | 'text' | 'g' | 'title',
      values: Record<string, string | number>,
    ) {
      const old = root.children[offset++]
      let node: SVGElement
      if (old instanceof SVGElement && old.localName === tag) node = old
      else {
        node = document.createElementNS(ns, tag)
        if (old) old.replaceWith(node)
        else root.appendChild(node)
      }
      attributes(node, values)
      return node
    },
    finish() {
      while (root.childElementCount > offset) root.lastElementChild!.remove()
    },
  }
}

export function svgPainter(
  svg: SVGSVGElement,
  w: number,
  height: number,
  exporting: boolean,
  ink: string,
) {
  attributes(svg, {
    viewBox: '0 0 ' + w + ' ' + height,
    'font-family': 'system-ui, sans-serif',
    'font-weight': 500,
    'text-anchor': 'middle',
  })
  if (exporting) attributes(svg, { width: w, height })
  const background = layer(svg, 0),
    objects = layer(svg, 1)
  let base = background
  let yOffset = 0
  return {
    cell(
      index: number,
      description: string,
      x: number,
      y: number,
      width: number,
      height: number,
      radius?: number,
    ) {
      if (exporting) {
        base.finish()
        const object = objects.node('g', { id: 'cell-' + index, 'aria-label': description })
        base = layer(object, 0)
        return
      }
      base.finish()
      const group = objects.node('g', {
        'data-cell': index,
        role: 'gridcell',
        'aria-label': description,
      })
      base = layer(group, 0)
      const title = base.node('title', {})
      if (title.textContent !== description) title.textContent = description
      if (radius !== undefined)
        base.node('circle', {
          cx: x + width / 2,
          cy: y + height / 2,
          r: radius + Math.min(3, radius * 0.21),
          fill: 'transparent',
          'data-hit': '',
        })
      else base.node('rect', { x, y, width, height, fill: 'transparent', 'data-hit': '', rx: 4 })
    },
    sectors(x: number, y: number, r: number, colors: string[]) {
      const cy = y + yOffset
      // Two groups read left to right. Larger sets start at twelve o'clock.
      const start = colors.length === 2 ? Math.PI / 2 : -Math.PI / 2
      const points = colors.map((_, i) => {
        const angle = start + (2 * Math.PI * i) / colors.length
        return [x + r * Math.cos(angle), cy + r * Math.sin(angle)].join(' ')
      })
      colors.forEach((fill, i) =>
        base.node('path', {
          d: `M ${x} ${cy} L ${points[i]} A ${r} ${r} 0 0 1 ${points[(i + 1) % points.length]} Z`,
          fill,
          stroke: '#fff',
          'stroke-opacity': 0.5,
          'stroke-width': Math.min(0.65, r * 0.05),
        }),
      )
    },
    box(
      x: number,
      y: number,
      width: number,
      height: number,
      r: number,
      fill: string,
      stroke?: string,
      blur = 0,
      opacity = 1,
    ) {
      const target = base
      const common = {
        fill,
        stroke: stroke ?? 'none',
        'stroke-width': 1.8,
        opacity,
        style: blur ? 'filter:drop-shadow(0 0 ' + blur / 2 + 'px ' + fill + ')' : '',
      }
      y += yOffset
      if (width === height && r >= width / 2)
        target.node('circle', { cx: x + width / 2, cy: y + height / 2, r: width / 2, ...common })
      else
        target.node('rect', { x, y, width, height, rx: Math.min(r, width / 2, height / 2), ...common })
    },
    label(
      text: string,
      x: number,
      y: number,
      max: number,
      size = 12,
      color = ink,
      halo = false,
      weight = 500,
    ) {
      const node = base.node('text', {
        x,
        y: y + yOffset,
        fill: color,
        'dominant-baseline': 'central',
        'font-size': size,
        'font-weight': weight,
        stroke: halo ? '#142638' : 'none',
        'stroke-width': halo ? size * 0.17 : 0,
        'stroke-opacity': 0.62,
        'paint-order': 'stroke',
      })
      if (node.textContent !== text) node.textContent = text
      const estimate =
        Array.from(text).reduce((sum, ch) => sum + (ch.charCodeAt(0) > 255 ? 1 : 0.61), 0) * size
      if (estimate > max) attributes(node, { textLength: max, lengthAdjust: 'spacingAndGlyphs' })
      else if (node.hasAttribute('textLength')) node.removeAttribute('textLength')
    },
    tooltip(text: string, x: number, y: number, width: number, height: number) {
      const node = base.node('g', {})
      const content = layer(node, 0)
      content.node('title', {}).textContent = text
      content.node('rect', { x, y: y + yOffset, width, height, fill: 'transparent' })
      content.finish()
    },
    translate(y: number) {
      yOffset = y
    },
    finish() {
      base.finish()
      objects.finish()
    },
  }
}
