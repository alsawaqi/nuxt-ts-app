import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { setImmediate } from 'node:timers/promises'
import ts from 'typescript'
import { directoryCache, isFreshDirectory, subcategories, subSubcategories } from '../utils/directoryCache.js'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import { categoryDisplayName, localizedField } from '../utils/storefrontI18n.js'

test('category labels fall back to the real name for a dot placeholder', () => {
  const row = { Product_Sub_Sub_Department_Name: 'Air Compressor Accessories', Product_Sub_Sub_Department_Name_Ar: ' . ' }
  assert.equal(categoryDisplayName(row, 'ar'), 'Air Compressor Accessories')
  assert.equal(categoryDisplayName(row, 'en'), 'Air Compressor Accessories')
  assert.equal(categoryDisplayName({ ...row, Product_Sub_Sub_Department_Name_Ar: 'ملحقات' }, 'ar'), 'ملحقات')
  assert.equal(categoryDisplayName({ name: '.' }, 'ar'), '')
})

async function catalogue(brands = [], language = 'en', fetchBranch) {
  const file = new URL('../pages/index.vue', import.meta.url)
  const { descriptor } = parse(readFileSync(file, 'utf8'), { filename: file.pathname })
  const { content } = compileScript(descriptor, { id: 'directory-test' })
  const { outputText } = ts.transpileModule(content, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const route = vue.reactive({ query: {} })
  const requests = []
  const exports = {}
  const data = {
    '/api/productdepartment': [{ id: 1, name: 'Motors' }, { id: 2, name: 'Electrical' }],
    '/api/productbrand': brands,
    '/api/categories/1/subcategories': [{ id: '3', name: 'Induction' }, { id: 4, name: 'Other' }],
    '/api/subcategories/3/subsubcategories': [{ id: 5, name: 'Three phase', Slug: 'three-phase' }],
  }
  runInNewContext(outputText, {
    exports,
    require: name => name === 'vue'
      ? { ...vue, onMounted() {}, withAsyncContext: fn => [fn(), () => {}] }
      : { directoryCache, isFreshDirectory, subcategories, subSubcategories },
    clearTimeout, onBeforeUnmount() {},
    definePageMeta() {},
    useRoute: () => route,
    useRouter: () => ({}),
    useHead() {},
    useRuntimeConfig: () => ({ public: {} }),
    useStorefrontLocale: () => ({
      categoryName: row => row?.name, localePath: x => x, t: key => key,
      locale: vue.ref(language), field: (row, fields) => localizedField(row, fields, language),
    }),
    useNuxtApp: () => ({
      $axios: { async get(url) {
        requests.push(url)
        if (fetchBranch && url.endsWith('categories')) return fetchBranch(url)
        return { data: data[url] }
      } },
    }),
    useAsyncData: async (_, fetcher, options) => {
      const data = vue.ref()
      const status = vue.ref('idle')
      const execute = async () => {
        status.value = 'pending'
        data.value = await fetcher()
        status.value = 'success'
      }
      if (options.immediate !== false) await execute()
      return { data, status, execute }
    },
  })
  const page = await exports.default.setup({}, { expose() {} })
  async function follow(location) {
    route.query = Object.fromEntries(Object.entries(location.query)
      .filter(([, value]) => value != null).map(([key, value]) => [key, String(value)]))
    await setImmediate()
  }
  if (brands.length) await follow({ query: { section: 'brand' } })
  return { page, follow, requests }
}

test('all views share a filter scoped to each category level without downloading other branches', async () => {
  const { page, follow, requests } = await catalogue()
  page.nameFilter.value = ' MOTor '
  assert.equal(page.categoryItems.value.length, 1)
  assert.equal(page.slices.value.length, 1)
  assert.equal(page.slices.value[0].number, '01')
  page.nameFilter.value = 'elect'
  assert.equal(page.slices.value[0].number, '02')
  assert.equal(page.slices.value[0].to.query.deptId, 2)
  page.lastDialChoice.set(page.levelPath.value, 2)
  page.nameFilter.value = 'no match'
  assert.equal(page.slices.value.length, 0)
  page.clearFilter()
  assert.equal(page.lastDialChoice.has(page.levelPath.value), false)
  page.nameFilter.value = ' MOTor '
  await follow(page.itemLocation(page.categoryItems.value[0]))
  assert.equal(page.nameFilter.value, '')
  assert.equal(page.categoryItems.value.length, 2)
  page.nameFilter.value = 'induction'
  await follow(page.itemLocation(page.categoryItems.value[0]))
  assert.equal(page.categoryItems.value.length, 1)
  const leaf = page.itemLocation(page.categoryItems.value[0])
  assert.equal(page.activePieTitle.value, 'Induction')
  assert.equal(leaf.path, '/departments/three-phase')
  assert.deepEqual({ ...leaf.query }, { deptId: 1, subId: 3, subSubId: 5 })
  assert.equal(page.crumbs.value[1].label, 'Motors')
  await follow(page.backLocation.value)
  assert.equal(page.nameFilter.value, 'induction')
  await follow(page.crumbs.value[0].to)
  assert.equal(page.nameFilter.value, ' MOTor ')
  page.nameFilter.value = 'none'
  assert.equal(page.categoryItems.value.length, 0)
  page.clearFilter()
  assert.equal(page.categoryItems.value.length, 2)
  assert.deepEqual(requests, [
    '/api/productdepartment', '/api/categories/1/subcategories',
    '/api/subcategories/3/subsubcategories',
  ])
})

test('brands display the API name with or without a logo and filter independently of categories', async () => {
  const { page, requests } = await catalogue([
    { id: 1, Products_Brands_Name: 'Wika', Brands_Image_Path: null },
    { id: 2, Products_Brands_Name: 'ABB', Brands_Image_Path: 'brands/example.jpg' },
    { id: 3, Brand_Name: 'Legacy' },
  ])
  assert.deepEqual(Array.from(page.matchingBrands.value, brand => brand.label), ['ABB', 'Legacy', 'Wika'])
  page.brandFilter.value = ' WIK '
  assert.equal(page.matchingBrands.value.length, 1)
  assert.equal(page.matchingBrands.value[0].label, 'Wika')
  assert.equal(page.nameFilter.value, '')
  assert.deepEqual(requests, ['/api/productdepartment', '/api/productbrand'])
})

test('Arabic brand names fall back to the original name and either name is searchable', async () => {
  const { page } = await catalogue([
    { id: 1, Products_Brands_Name: 'Air', Products_Brands_Name_Ar: 'هواء' },
    { id: 2, Products_Brands_Name: 'Power', Products_Brands_Name_Ar: '.' },
  ], 'ar')
  page.brandFilter.value = 'air'
  assert.equal(page.matchingBrands.value[0].label, 'هواء')
  page.brandFilter.value = 'هواء'
  assert.equal(page.matchingBrands.value[0].id, 1)
  page.brandFilter.value = 'Power'
  assert.equal(page.matchingBrands.value[0].label, 'Power')
})

test('translated legacy brands remain searchable by both older name fields', async () => {
  const { page } = await catalogue([
    { id: 1, Brand_Name: 'Air', Products_Brands_Name_Ar: 'هواء' },
    { id: 2, name: 'Tools', Products_Brands_Name_Ar: 'أدوات' },
  ], 'ar')
  page.brandFilter.value = 'AIR'
  assert.equal(page.matchingBrands.value[0]?.label, 'هواء')
  page.brandFilter.value = 'tools'
  assert.equal(page.matchingBrands.value[0]?.label, 'أدوات')
})

test('the brand directory loads on demand and is reused across section changes', async () => {
  const { follow, requests } = await catalogue()
  assert.deepEqual(requests, ['/api/productdepartment'])
  await follow({ query: { section: 'brand' } })
  await follow({ query: {} })
  await follow({ query: { section: 'brand' } })
  assert.deepEqual(requests, ['/api/productdepartment', '/api/productbrand'])
})

test('directory data expires, is scoped to the app and never overrides explicit refresh', () => {
  const entry = { loadedAt: Date.now(), items: [] }
  const app = { payload: { data: { brands: entry } }, isHydrating: false }
  const initial = { cause: 'initial' }
  assert.equal(directoryCache('brands', app, initial), entry)
  assert.equal(directoryCache('brands', { payload: { data: {} } }, initial), undefined)
  assert.equal(directoryCache('brands', app, { cause: 'refresh:manual' }), undefined)
  entry.loadedAt -= 61_000
  assert.equal(directoryCache('brands', app, initial), undefined)
  app.isHydrating = true
  assert.equal(directoryCache('brands', app, initial), entry)
})

test('direct links load both levels together and stale responses cannot overwrite a new branch', async () => {
  const pending = []
  const { page, follow, requests } = await catalogue([], 'en', () =>
    new Promise(resolve => pending.push(resolve)))
  await follow({ query: { deptId: 1, subId: 3 } })
  assert.deepEqual(requests.slice(1), ['/api/categories/1/subcategories', '/api/subcategories/3/subsubcategories'])
  await follow({ query: { deptId: 2 } })
  pending[2]({ data: [{ id: 4, name: 'Other' }] })
  await setImmediate()
  pending[0]({ data: [{ id: 3 }] })
  pending[1]({ data: [{ id: 5 }] })
  await setImmediate()
  assert.equal(page.categoryItems.value[0].id, 4)
  await follow({ query: { deptId: 1, subId: 3 } })
  assert.equal(page.categoryItems.value[0].id, 5)
  assert.equal(requests.length, 4)
})

test('prefetch and click share one request per level and per client, including empty results', async () => {
  let calls = 0
  const get = async () => { calls++; return { data: [] } }
  const client = { get }
  const first = subcategories(client, 1)
  assert.equal(subcategories(client, 1), first)
  await first
  await subcategories(client, 1)
  await subSubcategories(client, 1)
  await subcategories({ get }, 1)
  assert.equal(calls, 3)
})

test('failed and malformed branch responses are retried and old branches are evicted', async () => {
  let calls = 0
  const client = { async get() {
    calls++
    if (calls === 1) throw new Error('offline')
    return { data: calls === 2 ? {} : [] }
  } }
  await assert.rejects(subcategories(client, 1), /offline/)
  await assert.rejects(subcategories(client, 1), /Invalid category list/)
  for (let id = 1; id <= 33; id++) await subcategories(client, id)
  await subcategories(client, 1)
  assert.equal(calls, 36)
})
