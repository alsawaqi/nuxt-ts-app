import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import * as axios from 'axios'
import ts from 'typescript'
import * as vue from 'vue'
import * as gate from '../utils/latestRequestGate.js'

const file = new URL('../composables/useShippingAddress.ts', import.meta.url)
const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})
const bindings = { vue, axios, '../utils/latestRequestGate.js': gate }
const exports = {}
runInNewContext(outputText, { exports, require: id => bindings[id] })
const { useShippingAddress } = exports

test('a late region response or error cannot overwrite a new country or a cleared form', async () => {
  const requests = []
  const state = useShippingAddress({
    get: path => new Promise((resolve, reject) => requests.push({ path, resolve, reject })),
  })
  state.form.Country_Id = 1
  const first = state.loadChildren('country')
  state.form.Country_Id = 2
  const second = state.loadChildren('country')
  requests[0].reject(new Error('late'))
  await first
  assert.equal(state.lookupFailed.value, false)
  assert.equal(state.loadingOptions.value, true)
  assert.equal(requests[1].path, '/api/regions/by-country/2')
  state.form.Country_Id = ''
  await state.loadChildren('country')
  requests[1].resolve({ data: [{ id: 8 }] })
  await second
  assert.equal(state.loadingOptions.value, false)
  assert.equal(state.regions.value.length, 0)
})

test('lookup failure blocks incomplete saves and retries the level that failed', async () => {
  const paths = []
  let posts = 0
  const state = useShippingAddress({
    async get(path) {
      paths.push(path)
      if (paths.length === 1) throw new Error('unavailable')
      return { data: [{ id: 8 }] }
    },
    post() { posts++ },
  })
  Object.assign(state.form, { Country_Id: 1, Region_Id: 3, District_Id: 6, City_Id: 4 })
  await state.loadChildren('region')
  assert.equal(state.lookupFailed.value, true)
  assert.equal(state.form.District_Id, '')
  assert.equal(state.form.City_Id, '')
  await state.saveAddress()
  assert.equal(posts, 0)
  await state.retryLookup()
  assert.equal(state.lookupFailed.value, false)
  assert.deepEqual(paths, ['/api/districts/by-region/3', '/api/districts/by-region/3'])
  assert.equal(state.districts.value[0].id, 8)
})

test('initial country and title options recover together after a malformed response', async () => {
  let failed = true
  const state = useShippingAddress({
    async get(path) {
      return { data: failed && path === '/api/titles' ? null : [{ id: 1 }] }
    },
  })
  await state.loadAddressOptions()
  assert.equal(state.lookupFailed.value, true)
  failed = false
  await state.retryLookup()
  assert.equal(state.countries.value.length, 1)
  assert.equal(state.titles.value.length, 1)
  assert.equal(state.lookupFailed.value, false)
})

test('save keeps the draft on failure, masks server details and accepts a single retry', async () => {
  const posts = []
  const state = useShippingAddress({
    async post(path, body) {
      posts.push({ path, body })
      if (posts.length === 1) throw new Error('internal database detail')
      if (posts.length === 2) {
        throw { isAxiosError: true, response: { status: 422, data: { errors: { Telephone: ['private'] } } } }
      }
      return { data: { data: { id: 7 } } }
    },
  })
  Object.assign(state.form, { Telephone: '9000 1234', Contact_Person_Name: 'Example', Country_Id: 1 })
  await state.saveAddress()
  assert.equal(state.addressError.value, 'addresses.saveError')
  await state.saveAddress()
  assert.equal(state.addressError.value, 'addresses.phoneError')
  assert.equal(state.form.Contact_Person_Name, 'Example')
  assert.equal(state.form.Country_Id, 1)
  const [result, duplicate] = await Promise.all([state.saveAddress(), state.saveAddress()])
  assert.equal(result.id, 7)
  assert.equal(duplicate, undefined)
  assert.equal(posts.length, 3)
  assert.equal(posts[2].path, '/api/contacts')
  assert.equal(posts[2].body.Type, 'shipping')
  assert.equal(posts[2].body.Telephone, '90001234')
  assert.equal(posts[2].body.Title_Id, null)
  assert.equal(state.addressError.value, '')
  assert.equal(state.form.Contact_Person_Name, '')
  assert.equal(state.submitting.value, false)
})
