// Distribute the remainder across the first groups, avoiding a tiny last group.
export function dialWindow(total, page) {
  const pages = Math.max(1, Math.ceil(total / 8))
  const current = Math.max(0, Math.min(page, pages - 1))
  const size = Math.floor(total / pages)
  const extra = total % pages
  const start = current * size + Math.min(current, extra)
  return { pages, start, end: start + size + Number(current < extra) }
}

// Resolve the remembered ID against the current filtered ordering.
export function dialSelection(items, id) {
  const index = items.findIndex(item => item.id === id)
  if (index < 0) return { page: 0, selected: 0 }
  for (let page = 0; ; page++) {
    const { start, end } = dialWindow(items.length, page)
    if (index < end) return { page, selected: index - start }
  }
}

// The dial is centred at the origin. Start at twelve o'clock in either language.
function point(radius, degrees) {
  const radians = degrees * Math.PI / 180
  return [radius * Math.sin(radians), -radius * Math.cos(radians)]
}

export function dialSegment(index, count, rtl) {
  const angle = 360 / count
  const centre = (rtl ? -1 : 1) * index * angle
  const [x, y] = point(147, centre)
  // Two semicircles keep a single filtered match a complete ring.
  const arc = count === 1
    ? 'M0 -183 A183 183 0 1 1 0 183 A183 183 0 1 1 0 -183 Z M0 -111 A111 111 0 1 0 0 111 A111 111 0 1 0 0 -111 Z'
    : [
        'M', ...point(183, centre - angle / 2), 'A183 183 0 0 1', ...point(183, centre + angle / 2),
        'L', ...point(111, centre + angle / 2), 'A111 111 0 0 0', ...point(111, centre - angle / 2), 'Z',
      ].join(' ')
  return { arc, x, y, centre }
}
