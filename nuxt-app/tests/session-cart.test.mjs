import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { setImmediate } from 'node:timers/promises'
import ts from 'typescript'
import { effectScope, reactive, watch } from 'vue'

const file = new URL('../plugins/init-session.client.ts', import.meta.url)
const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})

function session(t, pathname, authenticated) {
  const calls = []
  const user = reactive({ isAuthenticated: authenticated })
  const imports = {
    vue: { watch },
    '~/stores/user': { useUserStore: () => user },
    '~/stores/cart': { useCartStore: () => ({ loadCart: async () => calls.push('cart') }) },
    '~/stores/loyalty': {
      useLoyaltyStore: () => ({
        refresh: async () => calls.push('loyalty'),
        clear: () => calls.push('clear'),
      }),
    },
  }
  let ready
  const exports = {}
  runInNewContext(outputText, {
    exports, require: name => imports[name], window: { location: { pathname } },
    defineNuxtPlugin: plugin => plugin,
    onNuxtReady: callback => { ready = callback },
  })
  const scope = effectScope()
  t.after(() => scope.stop())
  scope.run(() => exports.default())
  assert.deepEqual(calls, [], 'the header must keep its SSR values during hydration')
  scope.run(() => ready())
  return { user, calls }
}

test('the cart page owns its first load and auth changes still refresh cart and loyalty', async t => {
  for (const path of ['/cart', '/cart/']) {
    const { user, calls } = session(t, path, true)
    await setImmediate()
    assert.deepEqual(calls, ['loyalty'])
    user.isAuthenticated = false
    await setImmediate()
    user.isAuthenticated = true
    await setImmediate()
    assert.deepEqual(calls, ['loyalty', 'cart', 'clear', 'cart', 'loyalty'])
  }
})

test('the checkout and other pages still initialize their guest and customer carts', async t => {
  const guest = session(t, '/cart', false)
  const checkout = session(t, '/cart/checkout', true)
  const homepage = session(t, '/', false)
  await setImmediate()
  assert.deepEqual(guest.calls, ['clear'])
  assert.deepEqual(checkout.calls, ['cart', 'loyalty'])
  assert.deepEqual(homepage.calls, ['cart', 'clear'])
})
