import test from 'node:test'
import assert from 'node:assert/strict'
import { dialWindow, dialSegment } from '../utils/categoryDial.js'

test('every category is reachable exactly once with balanced groups of at most eight', () => {
  for (let total = 0; total <= 500; total++) {
    const { pages } = dialWindow(total, 0)
    let cursor = 0
    for (let i = 0; i < pages; i++) {
      const { start, end } = dialWindow(total, i)
      assert.equal(start, cursor)
      assert.ok(end - start <= 8)
      if (total > 1) assert.ok(end - start > 1)
      cursor = end
    }
    assert.equal(cursor, total)
  }
  assert.deepEqual(dialWindow(36, 4), { pages: 5, start: 29, end: 36 })
  assert.deepEqual(dialWindow(1, 4), { pages: 1, start: 0, end: 1 })
})

test('the ring mirrors numbers in Arabic and remains complete for a single match', () => {
  assert.equal(dialSegment(0, 1, false).arc.match(/A183/g).length, 2)
  for (let n = 1; n <= 8; n++) {
    for (let i = 0; i < n; i++) {
      const en = dialSegment(i, n, false)
      const ar = dialSegment(i, n, true)
      assert.ok(Math.abs(en.x + ar.x) < 1e-8)
      assert.equal(en.y, ar.y)
      assert.ok(Math.abs(Math.hypot(en.x, en.y) - 147) < 1e-8)
      assert.doesNotMatch(ar.arc, /NaN|Infinity/)
    }
  }
})
