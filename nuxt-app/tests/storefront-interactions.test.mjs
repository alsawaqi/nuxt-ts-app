import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'

function setup(path, api = {}) {
  const filename = new URL('../' + path, import.meta.url)
  const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename: filename.pathname })
  const { content } = compileScript(descriptor, { id: 'store-test' })
  const { outputText } = ts.transpileModule(content, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  runInNewContext(outputText, {
    exports,
    require(name) {
      assert.equal(name, 'vue')
      return vue
    },
    definePageMeta() {},
    useNuxtApp: () => ({ $axios: api }),
    useStorefrontLocale: () => ({ t: key => key, locale: vue.ref('en') }),
  })
  return exports.default.setup(vue.reactive({ orders: [], loading: false }), { emit() {}, expose() {} })
}

test('tracking shows the actual step, handles cancellation separately and closes the dialog', () => {
  const orders = setup('components/account/AccountOrders.vue')
  let open = false
  orders.trackingDialog.value = { showModal() { open = true }, close() { open = false } }
  for (const delivery of ['Pickup', 'Shipping']) {
    for (const status of ['Processing', 'Dispatched', 'Delivered', 'Cancelled']) {
      orders.openTracking({ id: 1, Status: status, Delivery_Type: delivery })
      assert.ok(open)
      assert.equal(orders.trackingPickup.value, delivery === 'Pickup')
      const steps = orders.currentTrackSteps.value
      assert.equal(steps[orders.activeStepIndex.value], status.toLowerCase())
      if (status === 'Cancelled') assert.equal(steps.length, 1)
      else assert.equal(steps.includes('ready_for_collection'), delivery === 'Pickup')
      orders.closeTracking()
      assert.equal(open, false)
    }
  }
})

test('registration sends one request and reports validation failures for both fields', async () => {
  let count = 0
  const page = setup('pages/register.vue', {
    async post() {
      count++
      throw { response: { status: 422, data: { errors: { name: ['Name error'], password: ['Password error'] } } } }
    },
  })
  Object.assign(page.form.value, {
    name: 'Example', username: 'example', email: 'test@example.invalid',
    password: 'test-only', password_confirmation: 'test-only',
  })
  await vue.nextTick()
  await Promise.all([page.submitForm(), page.submitForm()])
  assert.equal(count, 1)
  assert.equal(page.isSubmitting.value, false)
  assert.equal(page.errors.name, 'Name error')
  assert.equal(page.errors.password, 'Password error')
  assert.equal(page.isFormValid.value, false)
})

test('the latest seller response initializes a newly selected product exactly once', async () => {
  const file = new URL('../pages/product/[slug].vue', import.meta.url)
  const source = readFileSync(file, 'utf8')
  const start = source.indexOf('watch([slug, () => route.query.vendor_offer_id]')
  assert.ok(start > 0)
  const code = ts.transpileModule(source.slice(start, source.indexOf('</script>', start)), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText

  const product = vue.ref('A')
  const pending = []
  const loaded = []
  let change
  runInNewContext(code, {
    watch: (_, handler) => { change = handler },
    slug: vue.ref('A'), product, productRequest: 0, activeIndex: vue.ref(0),
    backInStockMessage: vue.ref(''), quantity: vue.ref(1), offerLoading: vue.ref(false),
    resetProductPage: () => { product.value = null },
    loadProductPage: () => new Promise(resolve => pending.push(resolve)),
    applyProductPage: page => { product.value = page },
    loadClientDetails: () => loaded.push(product.value),
    showError: error => { throw error },
  })
  const first = change(['B', 2], ['A', 1])
  const second = change(['B', 1], ['B', 2])
  pending[1]('B1')
  await second
  pending[0]('B2')
  await first
  assert.equal(product.value, 'B1')
  const third = change(['B', 3], ['B', 1])
  pending[2]('B3')
  await third
  assert.equal(product.value, 'B3')
  assert.deepEqual(loaded, ['B1'])
})

test('suggestions survive denied storage and ignore a late result from a previous visit', async () => {
  const source = readFileSync(new URL('../pages/product/[slug].vue', import.meta.url), 'utf8')
  const part = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)))
  const code = ts.transpileModule([
    part('const loadLocalFav =', 'const toggleFavorite ='),
    part('async function loadClientDetails()', 'onMounted(loadClientDetails)'),
    'loadClientDetails',
  ].join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const pending = []
  const state = {
    productVisit: 0, product: vue.ref({ id: 1 }), relatedProducts: vue.ref(null),
    isFavorited: vue.ref(true),
    localStorage: { getItem() { throw new Error('Storage denied') } },
    fetchRelatedProducts: () => new Promise(resolve => pending.push(resolve)),
    getProductFeatures() {}, fetchProductEngagement() {}, rememberRecentlyViewedProduct() {},
  }
  const load = runInNewContext(code, state)
  await load()
  assert.equal(state.isFavorited.value, false)
  state.productVisit += 2
  await load()
  pending[1](['current'])
  await vue.nextTick()
  pending[0](['old'])
  await vue.nextTick()
  assert.equal(state.relatedProducts.value[0], 'current')
})
