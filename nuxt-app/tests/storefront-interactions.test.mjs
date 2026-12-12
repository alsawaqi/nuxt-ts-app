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
