// Public category names and image paths only. Never speculate on listing or product data.
export function canWarmBranches(connection) {
  return !connection?.saveData && !['slow-2g', '2g', '3g'].includes(connection?.effectiveType)
}

export function observeMobileBranches(grid, warmed, load) {
  if (!window.matchMedia('(pointer: coarse)').matches || !window.IntersectionObserver ||
      !canWarmBranches(navigator.connection) || warmed.size >= 4) return

  const visible = new Set()
  let timer
  let disposed = false
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.4) visible.add(entry.target)
      else visible.delete(entry.target)
    }
    schedule()
  }, { threshold: 0.4 })

  function stop() {
    disposed = true
    clearTimeout(timer)
    observer.disconnect()
    window.removeEventListener('scroll', schedule)
  }

  function schedule() {
    clearTimeout(timer)
    if (disposed || !visible.size) return
    timer = setTimeout(() => {
      if (document.hidden || !canWarmBranches(navigator.connection)) return
      let started = 0
      for (const card of visible) {
        const id = Number(card.dataset.branchId)
        if (!Number.isSafeInteger(id) || id < 1 || warmed.has(id)) continue
        warmed.add(id)
        void load(id).catch(() => { /* The next tap can retry the failed request. */ })
        if (warmed.size >= 4) return stop()
        if (++started === 2) break
      }
    }, 220)
  }

  // Wait until scrolling settles. Limit each level even when the user filters or switches views.
  for (const card of grid.querySelectorAll('[data-branch-id]')) observer.observe(card)
  window.addEventListener('scroll', schedule, { passive: true })
  return stop
}
