import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'

const file = new URL('../components/SearchAutocomplete.vue', import.meta.url)
const { descriptor } = parse(readFileSync(file, 'utf8'), { filename: file.pathname })
const component = compileScript(descriptor, { id: 'search-test' })
const { outputText } = ts.transpileModule(component.content, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})

// Run the real component setup with a controllable clock and API, including replies after abort.
function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const requests = []
  const selected = []
  const exports = {}
  const hooks = {
    ...vue,
    useTemplateRef: () => vue.shallowRef(null),
    useId: () => 'search',
    onMounted: () => {},
    onBeforeUnmount: callback => t.after(callback),
  }
  runInNewContext(outputText, {
    exports,
    require(name) {
      assert.equal(name, 'vue')
      return hooks
    },
    window: { setTimeout, clearTimeout },
    document: { removeEventListener() {}, getElementById() {} },
    AbortController,
    useStorefrontLocale: () => ({
      productName: row => row.Product_Name,
      categoryName: row => row.Category_Name,
    }),
    useNuxtApp: () => ({
      $axios: {
        get(url, { params, signal }) {
          assert.equal(url, '/api/search/products')
          return new Promise((resolve, reject) => {
            requests.push({ params, signal, reply: data => resolve({ data }), reject })
          })
        },
      },
    }),
  })
  const search = exports.default.setup({ minChars: 2, limit: 10 }, {
    expose() {},
    emit(event, item) {
      assert.equal(event, 'select')
      selected.push(item)
    },
  })
  const type = value => search.onInput({ target: { value } })
  const key = key => search.onKeydown({ key, preventDefault() {} })
  const tick = () => t.mock.timers.tick(180)
  return { search, type, key, tick, requests, selected }
}

const motor = { Product_Name: 'Motor', Vendor_Offer_Id: 77 }

test('clearing or shortening the query prevents late results from reopening search', async t => {
  const { search, type, tick, requests } = setup(t)
  for (const value of ['', 'P']) {
    type('Motor')
    tick()
    const request = requests.at(-1)
    type(value)
    assert.equal(request.signal.aborted, true)
    request.reply([motor])
    await setImmediate()
    assert.equal(search.open.value, false)
    assert.equal(search.results.value.length, 0)
  }
})

test('Escape cancels pending timers, late responses and late failures', async t => {
  const { search, type, key, tick, requests } = setup(t)
  type('Motor')
  key('Escape')
  tick()
  assert.equal(requests.length, 0)
  for (const value of ['Motor', 'Pump']) {
    type(value)
    tick()
    const request = requests.at(-1)
    key('Escape')
    if (value === 'Motor') request.reply([motor])
    else request.reject(new Error('network'))
    await setImmediate()
    assert.equal(search.open.value, false)
  }
})

test('Enter during debounce searches the new term and cannot select the old seller', async t => {
  const { search, type, key, tick, requests, selected } = setup(t)
  type('Motor')
  tick()
  requests[0].reply([motor])
  await setImmediate()
  type('Pump')
  key('Enter')
  tick()
  assert.equal(requests.length, 2)
  assert.equal(requests[1].params.q, 'Pump')
  assert.equal(selected.length, 0)
  assert.equal(search.results.value.length, 0)
  const pump = { Product_Name: 'Pump 2', Vendor_Offer_Id: 81 }
  requests[1].reply([pump])
  await setImmediate()
  key('Enter')
  tick()
  assert.deepEqual(selected, [pump])
  assert.equal(search.q.value, 'Pump 2')
  assert.equal(search.open.value, false)
  assert.equal(requests.length, 2)
})

test('no matches and failures stay visible, with safe navigation and retry', async t => {
  const { search, type, key, tick, requests, selected } = setup(t)
  type('Unknown')
  tick()
  requests[0].reply([])
  await setImmediate()
  assert.equal(search.open.value, true)
  assert.equal(search.state.value, 'ready')
  key('ArrowDown')
  key('ArrowUp')
  assert.equal(search.highlightedIndex.value, -1)
  type('Motors')
  tick()
  requests[1].reject(new Error('network'))
  await setImmediate()
  assert.equal(search.state.value, 'failed')
  assert.equal(search.open.value, true)
  key('Enter')
  const category = { Result_Type: 'category', Category_Name: 'Motors', Slug: 'motors' }
  requests[2].reply([motor, category])
  await setImmediate()
  key('ArrowDown')
  key('Enter')
  assert.deepEqual(selected, [category])
  assert.equal(search.q.value, 'Motors')
})

test('late requests cannot replace a newer result or interrupt its loading state', async t => {
  const { search, type, tick, requests } = setup(t)
  for (const term of ['Pump', 'Switch', 'Motor']) {
    type(term)
    tick()
  }
  requests[1].reject(new Error('old failure'))
  await setImmediate()
  assert.equal(search.state.value, 'loading')
  requests[2].reply([motor])
  requests[0].reply([])
  await setImmediate()
  assert.equal(search.state.value, 'ready')
  assert.deepEqual(search.results.value, [motor])
})
