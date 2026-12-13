import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canWarmBranches, observeMobileBranches } from '../utils/mobileBranches.js'

test('data saver and slow mobile connections skip speculative loads', () => {
  for (const effectiveType of ['slow-2g', '2g', '3g']) {
    assert.equal(canWarmBranches({ effectiveType }), false)
  }
  assert.equal(canWarmBranches({ saveData: true, effectiveType: '4g' }), false)
  assert.equal(canWarmBranches({ effectiveType: '4g' }), true)
  assert.equal(canWarmBranches(undefined), true)
})

test('only settled visible cards warm, two per stop and four per level', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let changed, scroll, disconnected = false
  class Observer {
    constructor(callback) { changed = callback }
    observe() {}
    disconnect() { disconnected = true }
  }
  const browser = {
    matchMedia: () => ({ matches: true }),
    IntersectionObserver: Observer,
    addEventListener: (_, fn) => { scroll = fn },
    removeEventListener: () => { scroll = null },
  }
  const globals = { window: browser, document: { hidden: false }, IntersectionObserver: Observer, navigator: {} }
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key])
  }
  const cards = [1, 2, 3, 4, 5, 6].map(branchId => ({ dataset: { branchId } }))
  const grid = { querySelectorAll: () => cards }
  const seen = []
  const warm = async id => seen.push(id)
  const warmed = new Set()
  const entries = cards.map(target => ({ target, isIntersecting: true, intersectionRatio: 1 }))
  const cancel = observeMobileBranches(grid, warmed, warm)
  changed(entries)
  cancel()
  t.mock.timers.tick(300)
  assert.deepEqual(seen, [])
  disconnected = false
  observeMobileBranches(grid, warmed, warm)
  changed(entries)
  t.mock.timers.tick(180)
  scroll()
  changed([{ ...entries[0], intersectionRatio: 0.1 }])
  t.mock.timers.tick(100)
  assert.deepEqual(seen, [])
  t.mock.timers.tick(150)
  assert.deepEqual(seen, [2, 3])
  scroll()
  t.mock.timers.tick(250)
  assert.deepEqual(seen, [2, 3, 4, 5])
  assert.equal(disconnected, true)
  assert.equal(scroll, null)
  assert.equal(observeMobileBranches(grid, warmed, warm), undefined)
})
